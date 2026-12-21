#!/usr/bin/env node
// 검증을 다시 확인하는 시험(설계 8.4). 일부러 틀리게 만든 건물이 모두 잡히고 고쳐지는지 본다.
//   node selftest.mjs [--tile -5_-5]
// 종류 셋(자동 생성, 편집기 설정, 전용 모형)마다 여섯 가지: 높이 10% 다름, 한 층 모자람, 옆 건물 윤곽, 민무늬 벽, 문 없음, 명소를 일반 건물로.
// 전용 모형은 부품 모형 JSON과 코드 모형(등록표)을 둘 다 쓴다. 고치는 값은 설정뿐이고 대조표의 값은 바뀌지 않는 것도 센다.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { canonical, hash12 } from './io.mjs';
import { closed } from './geom.mjs';
import { failing, verifyBuilding } from './engine.mjs';
import { loadScene, loadTileInputs } from './source.mjs';
import { useKit } from './mesh.mjs';
import { expectedOf } from './expected.mjs';

const args = process.argv.slice(2);
const tile = args.includes('--tile') ? args[args.indexOf('--tile') + 1] : '-5_-5';
const work = mkdtempSync(join(tmpdir(), 'verify-selftest-'));

process.once('exit', () => rmSync(work, { recursive: true, force: true }));
const { scene } = loadScene(tile), { facts, shape } = loadTileInputs(tile);
const k = await useKit();
const bySource = new Map();
for (const item of scene.structures.buildings) (bySource.get(item.sourceId) ?? bySource.set(item.sourceId, []).get(item.sourceId)).push(item);
const clone = v => JSON.parse(JSON.stringify(v));
// materials가 문을 늘 내므로 '문 없음'은 설정이 아니라 메시에서 문을 뺀 건물로 만든다: 설정의 entrance.type이 none이면 문 면과 문 기록을 지운다.
const noDoor = (mesh, settings) => {
  if (settings?.entrance?.type !== 'none') return mesh;
  const height = p => Math.max(...p.pts.map(q => q[1])) - Math.min(...p.pts.map(q => q[1]));
  const polys = mesh.polys.filter(p => p.part !== 'entrance' && !(p.part === 'glass' && Math.min(...p.pts.map(q => q[1])) < .2 && Math.abs(height(p) - 2) < .1));
  const edges = mesh.built.report.edges.map(e => ({ ...e, doors: 0 }));
  return { ...mesh, noDoor: true, polys, built: { ...mesh.built, report: { ...mesh.built.report, edges, entrance: null } } };
};
const jobOf = (key, settings, extra = {}) => ({ meshHook: noDoor, key, tile, entry: facts.buildings[key], modelsOut: join(work, 'models'), items: bySource.get(key), settings: clone(settings), override: false, landmark: null, use: null, registered: null, ...extra });

// 바탕이 되는 건물: 아무것도 고치지 않고 통과하는 건물. 집(상가 없음)과 4층 이상 건물을 하나씩 찾는다.
const candidates = [];
for (const key of Object.keys(facts.buildings)) {
  const items = bySource.get(key), entry = facts.buildings[key], settings = shape.buildings[key];
  if (!items || items.length !== 1 || !settings || candidates.length >= 400) continue;
  const f = entry.floors?.use, h = entry.height?.use;
  if (!(f >= 2 && f <= 8) || !h || entry.floors.from !== 'v' || entry.height.from !== 'v' || !(entry.x?.ring?.length === 1)) continue;
  candidates.push(key);
}
const baseline = [], base = {};   // base: 건물키 → 틀리게 만들기 전의 맞는 설정(고쳐서 통과했으면 고친 설정)
for (const key of candidates) {
  const result = await verifyBuilding(jobOf(key, shape.buildings[key]));
  if (result.state === '통과') { baseline.push(key); base[key] = result.fixed ?? { v: 1, ...shape.buildings[key] }; }
  if (baseline.length >= 3) break;
}
if (baseline.length < 2) { console.error('바탕 건물을 찾지 못했다', baseline.length); process.exit(1); }

let wrong = 0, caught = 0, mended = 0, toFix = 0, factsChanged = 0, controls = 0, controlsPassed = 0, stayBack = 0, stayedBack = 0;
const rows = [];
const expect = async (label, key, settings, want, { extra, mustFix = true } = {}) => {
  wrong++;
  const entry = clone(facts.buildings[key]), before = canonical(entry);
  const result = await verifyBuilding(jobOf(key, settings, extra));
  const first = (result.first ?? [])[0] ?? null;
  const hit = (result.first ?? []).some(id => want.includes(id));
  if (hit) caught++;
  if (mustFix) { toFix++; if (hit && result.state === '통과' && result.fixed) mended++; }
  else { stayBack++; if (hit && result.state === '뒤로 보냄') stayedBack++; }
  if (canonical(facts.buildings[key]) !== before) factsChanged++;
  rows.push({ label, key, first, hit, state: result.state, attempts: result.attempts.map(a => `${a.reason}:${a.ok ? 'o' : 'x'}`).join(' ') });
};

const set = (s, f) => { const o = clone(s); f(o); return o; };
const ringCm = (item, ring) => closed(ring).map(([x, z]) => [Math.round((x - item.point[0]) * 100), Math.round((z - item.point[1]) * 100)]);

for (const key of baseline.slice(0, 2)) {
  const s = base[key], want = facts.buildings[key].height.use, floors = facts.buildings[key].floors.use, item = bySource.get(key)[0];
  const neighbour = scene.structures.buildings.find(b => b.sourceId !== key && Math.hypot(b.point[0] - item.point[0], b.point[1] - item.point[1]) < 60 && b.ring.length >= 5 && b.ring.length < 60);
  for (const kind of ['auto', 'settings']) {
    const extra = kind === 'settings' ? { override: true } : {};
    await expect(`${kind} 높이 10% 높음`, key, set(s, o => { o.facts = { ...o.facts, heightM: +(want * 1.1).toFixed(2) }; }), ['V1'], { extra });
    await expect(`${kind} 높이 10% 낮음`, key, set(s, o => { o.facts = { ...o.facts, heightM: +(want * 0.9).toFixed(2) }; }), ['V1'], { extra });
    await expect(`${kind} 한 층 모자람`, key, set(s, o => { o.facts = { ...o.facts, floors: floors - 1 }; }), ['V2'], { extra });
    await expect(`${kind} 옆 건물 윤곽`, key, set(s, o => { o.facts = { ...o.facts, outline: ringCm(item, neighbour.ring).slice(0, 399) }; }), ['V3'], { extra });
    await expect(`${kind} 민무늬 벽`, key, set(s, o => { o.facade = { ...o.facade, window: 'none' }; o.trims = {}; }), ['V2', 'T7', 'T1'], { extra });
    await expect(`${kind} 문 없음`, key, set(s, o => { o.entrance = { ...o.entrance, type: 'none' }; }), ['V5'], { extra });
    // 명소를 일반 건물로: 등록표에 같은 건물의 모형이 있으면 연결해 고친다.
    const ring = closed(item.ring), H = want, F = floors;
    k.modelRegistry.set(key, { id: 'code:selftest/box', name: '시험 모형', floors: F, doors: [], draw: () => boxModel(ring, H, .4) });
    await expect(`${kind} 명소를 일반 건물로`, key, s, ['V8'], { extra: { ...extra, landmark: { id: 'selftest', kind: 'building', class: '명소' }, registered: 'code:selftest/box' }, mustFix: true });
    k.modelRegistry.delete(key);
  }
}

// 전용 모형(부품 모형): 맞는 모형 하나와 틀린 모형 다섯.
const partsKey = baseline[0], pItem = bySource.get(partsKey)[0], pWant = facts.buildings[partsKey].height.use, pFloors = facts.buildings[partsKey].floors.use;
const modelOf = patch => {
  const json = { v: 1, name: '시험 모형', facing: 0, floors: pFloors, heightM: pWant, table: [], ops: [
    { op: 'wall', ring: { outline: 0, inset: 0 }, y0: 0, y1: pWant, finish: 'stucco', color: '#b8ad98' },
    { op: 'wall', ring: { outline: 0, inset: 0 }, y0: pWant, y1: pWant + .4, finish: 'stucco', color: '#8c8576' },
    { op: 'roof', ring: { outline: 0 }, shape: 'flat', y: pWant },
    { op: 'entrance', wall: 0, at: .5, steps: 2, canopy: true }] };
  patch?.(json);
  const text = canonical(json), id = `parts:${hash12(Buffer.from(text, 'utf8'))}`;
  mkdirSync(join(work, 'models'), { recursive: true });
  writeFileSync(join(work, 'models', `${id.slice(6)}.json`), text);
  return id;
};
const pEntry = facts.buildings[partsKey], pSettings = base[partsKey];
const withModel = id => set(pSettings, o => { o.model = { id }; });
const landmark = { id: 'selftest-parts', kind: 'building', class: '명소' };
const doorWall = (() => { const e = expectedOf(pEntry, pSettings); const ring = closed(pItem.ring); let best = 0, d = Infinity; for (let i = 0; i + 1 < ring.length; i++) { const m = [(ring[i][0] + ring[i + 1][0]) / 2, (ring[i][1] + ring[i + 1][1]) / 2], dd = Math.hypot(m[0] - e.entrance.point[0], m[1] - e.entrance.point[1]); if (dd < d) { d = dd; best = i; } } return best; })();
const good = modelOf(json => { json.ops[3].wall = doorWall; });
{
  controls++;   // 맞는 모형은 틀린 건물이 아니다: 그대로 통과해야 한다.
  const r = await verifyBuilding(jobOf(partsKey, withModel(good), { landmark }));
  rows.push({ label: '부품 모형 맞는 것(통과해야 함)', key: partsKey, first: null, hit: r.state === '통과', state: r.state, attempts: failing(r.checks).join(' ') });
  if (r.state === '통과' && !r.attempts.length) controlsPassed++;
}
await expect('부품 모형 높이 10% 높음', partsKey, withModel(modelOf(json => { json.ops[3].wall = doorWall; json.ops[0].y1 = +(pWant * 1.1).toFixed(2); json.ops[1].y0 = json.ops[0].y1; json.ops[1].y1 = json.ops[1].y0 + .4; json.ops[2].y = json.ops[0].y1; })), ['V1'], { extra: { landmark } });
await expect('부품 모형 한 층 모자람', partsKey, withModel(modelOf(json => { json.ops[3].wall = doorWall; json.floors = pFloors - 1; })), ['V2'], { extra: { landmark } });
await expect('부품 모형 윤곽을 안으로 줄임', partsKey, withModel(modelOf(json => { json.ops[3].wall = doorWall; json.ops[0].ring.inset = 2.5; json.ops[1].ring.inset = 2.5; })), ['V3'], { extra: { landmark } });
await expect('부품 모형 문 없음', partsKey, withModel(modelOf(json => { json.ops.pop(); })), ['V5'], { extra: { landmark } });
await expect('부품 모형 윤곽을 세운 상자', partsKey, withModel(modelOf(json => { json.ops[3].wall = doorWall; json.ops.splice(1, 1); })), ['V9'], { extra: { landmark }, mustFix: false });

// 전용 모형(코드 모형): 등록표의 모형을 건물 하나로 그린다.
k.modelRegistry.set(partsKey, { id: 'code:selftest/ok', name: '시험 코드 모형', floors: pFloors, doors: [doorPoint(expectedOf(pEntry, pSettings))], draw: () => boxModel(closed(pItem.ring), pWant, .4) });
{
  const r = await verifyBuilding(jobOf(partsKey, set(pSettings, o => { o.model = { id: 'code:selftest/ok' }; }), { landmark }));
  controls++;
  rows.push({ label: '코드 모형 맞는 것(통과해야 함)', key: partsKey, first: null, hit: r.state === '통과', state: r.state, attempts: failing(r.checks).join(' ') });
  if (r.state === '통과' && !r.attempts.length) controlsPassed++; else console.log(JSON.stringify(r.checks));
}
k.modelRegistry.set(partsKey, { id: 'code:selftest/low', name: '시험 코드 모형', floors: pFloors, doors: [doorPoint(expectedOf(pEntry, pSettings))], draw: () => boxModel(closed(pItem.ring), pWant * .8, .4) });
await expect('코드 모형 높이 20% 낮음', partsKey, set(pSettings, o => { o.model = { id: 'code:selftest/low' }; }), ['V1'], { extra: { landmark }, mustFix: false });
k.modelRegistry.delete(partsKey);
await expect('등록표에 없는 코드 모형', partsKey, set(pSettings, o => { o.model = { id: 'code:selftest/absent' }; }), ['V8'], { extra: { landmark }, mustFix: false });

// 21.3: 브이월드에 값이 있는데 채택 출처가 브이월드가 아니면 검증 전에 facts로 돌려보낸다. 다른 필지 정보로 이 도형의 수치를 덮어써도 같은 실패로 잡는다.
{
  const key = baseline[0], entry = clone(facts.buildings[key]);
  const viol = clone(entry); viol.height.from = 'r'; viol.height.seen = [['v', 30, 'row1'], ['r', entry.height.use, 'x']];
  const exempt = clone(entry); exempt.height.from = 'N'; exempt.height.seen = [['v', 30, 'row1', 'other_building_on_parcel: 30m — 같은 필지에 도형 3개가 있고 이 도형(20㎡)은 대장 건축면적 300㎡의 본동이 아니라 본동 값을 받지 않음. 채택: 이웃 동']];
  const a = await verifyBuilding(jobOf(key, base[key], { entry: viol }));
  const b = await verifyBuilding(jobOf(key, base[key], { entry: exempt }));
  const ok = a.returned === 'facts' && a.state === '뒤로 보냄' && b.returned === 'facts' && b.state === '뒤로 보냄';
  rows.push({ label: '같은 필지의 다른 건물과 값이 같아도 브이월드 대조를 생략하지 않는다', key, first: a.checks.F213 ? 'F213' : null, hit: ok, state: `${a.state}/${b.state}`, attempts: '' });
  wrong++; stayBack++; if (ok) { caught++; stayedBack++; }
}

// 정본(대조표의 값)이 안 바뀌는지, 문턱 파일이 그대로인지.
console.log(rows.map(r => `${r.hit ? '잡음' : '못 잡음'}  ${r.state}  ${r.label}  [${r.first ?? '-'}]  ${r.attempts}`).join('\n'));
console.log(`틀린 건물 ${wrong}채: 잡음 ${caught}`);
console.log(`고칠 수 있는 ${toFix}채: 고쳐서 통과 ${mended}`);
console.log(`고칠 수 없는 ${stayBack}채(코드 모형, 세운 상자, 등록표에 없는 모형, facts로 돌려보냄): 뒤로 보냄 ${stayedBack}`);
console.log(`맞는 모형 ${controls}개: 그대로 통과 ${controlsPassed}`);
console.log(`대조표가 바뀐 건물 ${factsChanged}`);
process.exit(caught === wrong && mended === toFix && stayedBack === stayBack && controlsPassed === controls && factsChanged === 0 ? 0 : 1);

function doorPoint(e) { return e.entrance.point; }
/** 윤곽을 세워 올리고 윗면과 가운데 띠를 올린 시험용 모형(높이가 다른 부위가 둘 있다). */
function boxModel(ring, height, band = 0) {
  const pos = [], idx = [];
  const wall = (a, b, y0, y1, out = 0) => { const n = pos.length / 3; pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  // 몸체 벽: 바깥에서 볼 때 앞면이 되도록 감는 방향을 정한다.
  const area = ring.slice(1).reduce((s, p, i) => s + ring[i][0] * p[1] - p[0] * ring[i][1], 0) / 2;
  const r = area > 0 ? ring : ring.toReversed();
  for (let i = 0; i + 1 < r.length; i++) wall(r[i], r[i + 1], 0, height);
  if (band) for (let i = 0; i + 1 < r.length; i++) wall(r[i], r[i + 1], height, height + band);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
