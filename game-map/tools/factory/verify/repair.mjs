// 8.3의 고치는 표. 바꾸는 것은 건물 설정이고, 대조표의 채택값은 바꾸지 않는다(20절 1번).
// 같은 이유로 세 번 고쳐도 안 되면 engine이 가장 많은 확인을 통과한 설정을 두고 `뒤로 보냄`으로 끝낸다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { closed, nearestEdge } from './geom.mjs';
import { canonical, hash12 } from './io.mjs';
import { loadPartsModel } from './source.mjs';

const clone = value => JSON.parse(JSON.stringify(value ?? {}));
const set = (settings, path, value) => {
  const out = clone(settings); let at = out;
  const keys = path.split('.');
  for (const k of keys.slice(0, -1)) at = at[k] ??= {};
  if (value === undefined || value === null) delete at[keys.at(-1)]; else at[keys.at(-1)] = value;
  return out;
};
/** 고친 값이 공통 약속의 범위를 벗어나지 않게 다듬는다(축 0~179 정수, 높이 2.2~560에 소수 둘째 자리, 간판 높이는 벽 높이 안). */
function sanitize(settings) {
  const out = clone(settings);
  if (typeof out.roof?.axis === 'number') out.roof.axis = ((Math.round(out.roof.axis) % 180) + 180) % 180;
  if (typeof out.facts?.heightM === 'number') out.facts.heightM = +Math.min(560, Math.max(2.2, out.facts.heightM)).toFixed(2);
  const top = out.facts?.heightM;
  if (Array.isArray(out.signs) && typeof top === 'number') out.signs = out.signs.map(g => (typeof g.y === 'number' ? { ...g, y: +Math.min(g.y, top).toFixed(2) } : g));
  return out;
}
const done = (settings, note) => ({ settings: sanitize(settings), note });

function outlineCm(item, ring) {
  const [px, pz] = item.point;
  return closed(ring).map(([x, z]) => [Math.round((x - px) * 100), Math.round((z - pz) * 100)]);
}

/** 점에서 가장 가까운 변과 그 변 위의 자리(0.05~0.95). */
function wallAt(point, ring) {
  const near = nearestEdge(point, ring), r = closed(ring), a = r[near.i], b = r[near.i + 1];
  const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = len2 ? ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1])) / len2 : .5;
  return { wall: near.i, at: +Math.min(.95, Math.max(.05, t)).toFixed(3) };
}

/** 윤곽을 바꾸면 변 번호가 달라진다. 입구는 그대로 같은 자리에 두도록 새 윤곽의 가장 가까운 변과 자리로 다시 적는다. */
function remapEntrance(settings, oldRing, newRing) {
  const e = settings.entrance;
  if (!e || !Number.isInteger(e.wall)) return settings;
  const o = closed(oldRing), a = o[e.wall], b = o[e.wall + 1];
  if (!a || !b) return set(set(settings, 'entrance.wall', null), 'entrance.at', null);
  const at = e.at ?? .5, point = [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at];
  const near = nearestEdge(point, newRing), n = closed(newRing), p = n[near.i], q = n[near.i + 1];
  const len2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2, t = len2 ? Math.max(0, Math.min(1, ((point[0] - p[0]) * (q[0] - p[0]) + (point[1] - p[1]) * (q[1] - p[1])) / len2)) : .5;
  return set(set(settings, 'entrance.wall', near.i), 'entrance.at', +t.toFixed(3));
}

const steps = {
  // V1 높이: 1차 설정의 높이를 채택 높이로, 2차 지붕을 flat으로. 3차는 채택 높이를 바꾸지 않으므로 없다.
  V1: [
    (s, { expected }) => (expected.height.want == null ? null : done(set(set(s, 'facts.heightM', expected.height.want), 'facts.roofRiseM', null), 'facts.heightM ← 채택 높이')),
    s => done(set(set(s, 'roof.shape', 'flat'), 'facts.roofRiseM', null), 'roof.shape ← flat'),
    s => done(set(set(s, 'facade.base', null), 'roof.parapetM', null), 'facade.base·roof.parapetM ← 규칙'),
  ],
  // V2 층수: 1차 설정의 층수를 채택 층수로, 2차 창 줄을 규칙으로 되돌린다.
  V2: [
    (s, { expected }) => (expected.floors.want == null ? null : done(set(s, 'facts.floors', expected.floors.want), 'facts.floors ← 채택 층수')),
    s => done(set(set(set(s, 'facade.window', null), 'facade.bay', null), 'facade.rear', null), 'facade.window·bay·rear ← 규칙'),
    s => done(set(set(s, 'facade.preset', null), 'facade.levels', null), 'facade.preset·levels ← 규칙'),
  ],
  // V3 윤곽: 1차 채택한 원본 도형, 2차 조각의 윤곽.
  V3: [
    (s, { job, expected }) => (expected.rings.length === 1 && expected.rings[0].length - 1 >= 4 && expected.rings[0].length <= 401 && job.items[0]
      ? done(remapEntrance(set(s, 'facts.outline', outlineCm(job.items[0], expected.rings[0])), job.items[0].ring, expected.rings[0]), `facts.outline ← ${expected.ringFrom ?? 'v'} 원본 도형`) : null),
    (s, { job, expected }) => done(remapEntrance(set(s, 'facts.outline', null), expected.rings[0] ?? job.items[0].ring, job.items[0].ring), 'facts.outline ← 조각의 윤곽'),
  ],
  // V4 지붕: 1차 채택 지붕, 2차 축을 긴 변으로, 3차 flat.
  V4: [
    (s, { expected }) => (expected.roof.want ? done(set(s, 'roof.shape', ['dome'].includes(expected.roof.want) ? 'flat' : expected.roof.want), 'roof.shape ← 채택 지붕') : null),
    (s, { job }) => {
      const ring = job.items[0] && closed(job.items[0].ring); if (!ring) return null;
      let best = null; for (let i = 0; i + 1 < ring.length; i++) { const l = Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]); if (!best || l > best.l) best = { l, a: Math.atan2(ring[i + 1][1] - ring[i][1], ring[i + 1][0] - ring[i][0]) }; }
      return done(set(s, 'roof.axis', ((Math.round(best.a * 180 / Math.PI) % 180) + 180) % 180), 'roof.axis ← 긴 변의 방향');
    },
    s => done(set(s, 'roof.shape', s.roof?.shape === 'hip' ? 'gable' : s.roof?.shape === 'gable' ? 'hip' : 'flat'), 'roof.shape ← 같은 묶음의 다른 지붕'),
    s => done(set(s, 'roof.shape', 'flat'), 'roof.shape ← flat'),
  ],
  // V5 입구: 1차 문 종류를 규칙으로 하고 출입구 자료의 벽에, 2차 가장 긴 벽.
  V5: [
    (s, { expected, job }) => {
      if (expected.door) return null;   // 문 점은 하나로 정해져 materials에 넘어가므로 설정의 벽·자리를 바꿔도 문이 움직이지 않는다
      let out = set(s, 'entrance.type', 'auto');
      if (expected.entrance && job.items.length === 1) { const w = wallAt(expected.entrance.point, job.items[0].ring); out = set(set(out, 'entrance.wall', w.wall), 'entrance.at', w.at); }   // 출입구 점이 놓인 변과 그 변 위의 자리
      return done(out, 'entrance ← 출입구 자료의 벽');
    },
    (s, { job, expected }) => {
      if (expected.door || job.items.length !== 1) return null;
      const ring = closed(job.items[0].ring), lengths = ring.slice(1).map((p, i) => [Math.hypot(p[0] - ring[i][0], p[1] - ring[i][1]), i]).filter(([l]) => l >= 2).sort((a, b) => b[0] - a[0]);
      const wall = lengths[0]?.[1];
      if (wall === undefined) return null;
      const a = ring[wall], b = ring[wall + 1], p = expected.entrance?.point;   // 가장 긴 벽에서 출입구 점에 가장 가까운 자리
      const t = p ? Math.min(.95, Math.max(.05, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2))) : .5;
      return done(set(set(s, 'entrance.wall', wall), 'entrance.at', +t.toFixed(3)), 'entrance.wall ← 가장 긴 벽, at ← 출입구 점에 가까운 자리');
    },
    s => done(set(s, 'entrance.type', s.entrance?.type === 'glass' ? 'steel' : 'glass'), 'entrance.type ← 다른 문 종류(벽과 자리는 그대로)'),
  ],
  // V6 메시: 1차 장식을 규칙으로, 2차 장식을 뺀다, 3차 외벽 이름만.
  V6: [
    s => done(set(set(s, 'trims', null), 'roof.props', null), 'trims·roof.props ← 규칙'),
    s => done(set(set(set(s, 'trims', { balcony: false, columns: 0, cornice: false }), 'roof.props', []), 'signs', null), '장식을 뺌'),
    s => done({ ...(s.v ? { v: s.v } : {}), ...(s.facts ? { facts: s.facts } : {}), ...(s.facade?.preset ? { facade: { preset: s.facade.preset } } : {}) }, 'preset만 남김'),
  ],
  // T1 부위·T2 마감 수·T7 민무늬: 1차 덮어쓴 값을 규칙으로, 2차 기단과 1층 마감을 넣는다, 3차 외벽을 바꾼다.
  T1: [
    s => done(set(set(set(set(s, 'facade.window', null), 'facade.base', null), 'facade.levels', null), 'trims', null), 'facade·trims ← 규칙'),
    s => done(set(set(s, 'facade.base', { finish: 'stone-rough', heightM: .6, color: '#8f897d' }), 'facade.levels', [{ from: 1, to: 1, preset: 'granite-white' }]), 'facade.base·levels ← 5.3 규칙'),
    s => done(set(s, 'facade.preset', 'render-white'), 'facade.preset ← render-white'),
  ],
  // T3·T4·T5 무늬: 1차 창 격자 배율을 1로, 2차 0.8, 3차 미장.
  T3: [
    s => done(set(s, 'facade.bay', 1), 'facade.bay ← 1'),
    s => done(set(s, 'facade.bay', 0.8), 'facade.bay ← 0.8'),
    s => done(set(set(s, 'facade.finish', 'stucco'), 'facade.preset', null), 'facade.finish ← stucco'),
  ],
  // M1 재질: 설정의 마감을 지우고 외벽 이름의 마감으로.
  M1: [
    s => done(set(s, 'facade.finish', null), 'facade.finish ← 외벽 이름의 마감'),
  ],
  V8: [
    (s, { job }) => (job.registered ? done(set(s, 'model', { id: job.registered }), 'model ← 모형 등록표의 같은 건물') : null),
  ],
};
steps.T2 = steps.T1; steps.T7 = steps.T1; steps.T4 = steps.T3; steps.T5 = steps.T3;

// 부품 모형의 고치기: 모형 JSON의 값을 고쳐 새 해시로 저장하고 설정의 모형 번호를 바꾼다(에이전트의 모형 폴더는 건드리지 않는다).
function reModel(settings, job, change, note) {
  const loaded = loadPartsModel(settings.model?.id, job.modelsOut);
  if (!loaded) return null;
  const json = change(clone(loaded.json));
  if (!json) return null;
  const text = canonical(json), id = `parts:${hash12(Buffer.from(text, 'utf8'))}`;
  mkdirSync(job.modelsOut, { recursive: true });
  writeFileSync(join(job.modelsOut, `${id.slice(6)}.json`), text);
  return done(set(settings, 'model', { id }), note);
}
const eachOp = (json, fn) => { for (const op of json.ops ?? []) fn(op); return json; };
const modelSteps = {
  V1: [(s, c) => reModel(s, c.job, json => {
    const have = c.checks.V1?.value, want = c.expected.height.want;
    if (!(have > 0) || want == null) return null;
    const f = want / have;
    return eachOp(json, op => { for (const k of ['y0', 'y1', 'y']) if (typeof op[k] === 'number') op[k] = +(op[k] * f).toFixed(3); });
  }, '모형의 높이 ← 채택 높이')],
  V2: [(s, c) => reModel(s, c.job, json => (c.expected.floors.want == null ? null : { ...json, floors: c.expected.floors.want }), '모형의 층수 ← 채택 층수')],
  V3: [(s, c) => reModel(s, c.job, json => eachOp(json, op => { if (op.ring && op.ring.inset) op.ring = { ...op.ring, inset: 0 }; }), '모형의 윤곽 안쪽 줄임 ← 0')],
  V4: [(s, c) => reModel(s, c.job, json => {
    const want = c.expected.roof.want; if (!want || want === 'dome') return null;
    const roof = (json.ops ?? []).find(o => o.op === 'roof');
    if (roof) roof.shape = want; else json.ops.push({ op: 'roof', ring: { outline: 0 }, shape: want, y: json.heightM ?? 0 });
    return json;
  }, '모형의 지붕 ← 채택 지붕')],
  V5: [(s, c) => reModel(s, c.job, json => {
    const e = c.expected.entrance, ring = c.job.items[0]?.ring; if (!ring) return null;   // 모형의 벽 번호는 지도가 모형에 주는 윤곽(조각의 윤곽) 기준
    const near = e ? nearestEdge(e.point, ring) : { i: 0 };
    const door = (json.ops ?? []).find(o => o.op === 'entrance');
    if (door) { door.wall = near.i; door.at = door.at ?? .5; } else json.ops.push({ op: 'entrance', wall: near.i, at: .5, steps: 2, canopy: true });
    return json;
  }, '모형의 문 ← 출입구 자료의 벽')],
};
for (const id of ['V1', 'V2', 'V3', 'V4', 'V5', 'V6']) (modelSteps[id] ??= []).push(s => (s.model?.id?.startsWith('parts:') ? done(set(s, 'model', null), '모형을 빼고 일반 건물로') : null));

/** 이유마다 고치는 순서. 설정에 부품 모형이 있으면 모형을 먼저 고친다. */
export const repairFor = (reason, settings) => (settings?.model?.id?.startsWith('parts:') && modelSteps[reason] ? modelSteps[reason] : steps[reason]);
