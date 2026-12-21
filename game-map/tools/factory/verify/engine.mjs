// 건물 하나를 만들고(메시), 재고(measure), 견주고(check), 어긋나면 설정 값을 바꿔 다시 만들어 다시 견준다(repair).
// 검증이 정본(대조표의 채택값)을 바꾸는 길은 없다: 고치는 것은 건물 설정뿐이고, 대조표의 값은 기준으로만 읽는다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closed } from './geom.mjs';
import { expectedOf, vworldGate } from './expected.mjs';
import { checkGeneral, checkKind, checkModel } from './check.mjs';
import { measureGeneral, measureTriangles, projectedOutline, roofKindOf } from './measure.mjs';
import { meshCode, meshGeneral, meshParts, trianglesOf, useKit } from './mesh.mjs';
import { checkSettings, facadePreset, loadPartsModel } from './source.mjs';
import { HERE } from './paths.mjs';
import { canonical, hash12 } from './io.mjs';
import { blocked } from './owner.mjs';
import { repairFor } from './repair.mjs';

export const thresholds = JSON.parse(readFileSync(join(HERE, 'thresholds.json'), 'utf8'));

const FINISH_OF_MATERIAL = { brick: ['brick', 'long-brick'], concrete: ['concrete', 'block'], glass: ['glass', 'glass-block'], stone: ['stone', 'stone-large', 'stone-rough'], metal: ['metal-cassette', 'metal-rib', 'panel', 'louver'], wood: ['wood', 'hanok'], plaster: ['stucco', 'stucco-line', 'tower'], stucco: ['stucco', 'stucco-line', 'tower'], tile: ['tile', 'mosaic'] };
/** 벽 마감의 기준: 대조표의 벽 재료(OSM의 building:material)가 있으면 그 재료의 마감들, 없으면 설정의 마감(외벽 이름의 마감). */
function finishOf(settings, entry, factsOnly = false) {
  const material = entry?.colours?.wallMaterial;
  if (material && FINISH_OF_MATERIAL[material]) return { want: FINISH_OF_MATERIAL[material], basis: 'facts' };
  if (factsOnly) return null;
  const finish = settings?.facade?.finish ?? (settings?.facade?.preset ? facadePreset(settings.facade.preset)?.finish : null);
  return finish ? { want: [finish, ...(finish === 'glass' ? ['stucco'] : [])], basis: 'settings' } : null;
}

const clone = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** settings → 지도의 건물 값. 지도와 같은 순수 함수(applyBuildingSettings)로 건다. */
export async function applyTo(tileItems, key, settings, override) {
  const k = await useKit();
  const items = clone(tileItems);
  if (settings) k.applyBuildingSettings({ structures: { buildings: items } }, { [key]: { ...clone(settings), ...(override ? { o: 1 } : {}) } });
  return items;
}

/**
 * 문의 기준 점 하나(검수 확정 규칙): 출입구 자료의 점(e, o)이 있으면 그 점, 없으면 처음 받은 설정의 입구 벽과 자리,
 * 둘 다 없으면 대조표의 점. 이 점을 materials에 넘기고 V5도 이 점을 기준으로 잰다. 고치는 중에 설정이 바뀌어도 점은 그대로다.
 */
export function doorOf(expected, settings, items) {
  const e = expected.entrance;
  if (e?.data) return { point: e.point, basis: 'data' };
  const w = settings?.entrance?.wall, ring = items.length === 1 ? closed(items[0].ring) : null;
  if (Number.isInteger(w) && ring?.[w] && ring[w + 1]) { const at = settings.entrance.at ?? .5, a = ring[w], b = ring[w + 1]; return { point: [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at], basis: 'settings' }; }
  return e?.point ? { point: e.point, basis: 'facts' } : null;
}

/** 건물 하나의 입력 묶음에서 설정과 종류를 정한다. */
export function resolveKind(settings, landmark, override) {
  const id = settings?.model?.id ?? null;
  if (id) return { kind: 'model', modelId: id };
  return { kind: override ? 'settings' : 'auto', modelId: null, landmark };
}

export async function evaluate(job, settings, expected) {
  const { key, items: tileItems, override, landmark, use } = job;
  const checks = {}, detail = {};
  const { kind, modelId } = resolveKind(settings, landmark, override);
  const items = await applyTo(tileItems, key, settings, override);
  const sets = checkSettings(settings ?? {});
  if (!items.length) return { checks: { V0: { ok: false, value: 0, want: 1, why: '지도 조각에 이 건물이 없다' } }, kind, expected, detail, meshed: false };
  let model = null;
  if (kind === 'model') model = await modelMeasure(job, settings, items, expected, modelId);
  if (model?.checks) {
    Object.assign(checks, model.checks); detail.parts = model.parts; detail.triangles = model.triangles; detail.fingerprint = model.fingerprint ?? null;
  } else {
    // 일반 건물: 조각 하나씩(여러 도형이면 도형마다) 만들어 합친다.
    const measures = [], meshes = [];
    for (const item of items) {
      let mesh = await meshGeneral(bridged(item, settings, expected.door));
      if (job.meshHook && !mesh.error) mesh = job.meshHook(mesh, settings);   // 시험용: 일부러 틀리게 만든 메시를 끼워 넣는다
      if (mesh.error) { checks.V6 = { ok: false, value: null, want: 0, why: mesh.error }; continue; }
      meshes.push(mesh); measures.push(measureGeneral(mesh, thresholds, (await useKit()).kinds));
    }
    if (measures.length) {
      const merged = mergeMeasures(measures);
      Object.assign(checks, checkGeneral(merged, expected, thresholds, { finish: finishOf(settings, job.entry), door: expected.door }));
      detail.parts = merged.parts; detail.triangles = merged.triangles;
    }
  }
  checks.V7 = sets.ok ? { ok: true, value: 0, want: 0 } : { ok: false, value: sets.errors?.length ?? 1, want: 0, why: (sets.errors ?? []).slice(0, 2).map(e => `${e.path} ${e.code}`).join(', ') };
  const k8 = checkKind(kind, { landmark, use, judged: job.judged });
  checks.V8 ??= k8.V8;
  return { checks, kind, expected, detail, meshed: true };
}

/** 문의 기준 점을 materials의 입구 입력(item.__entrance.point)으로 올린다. 문 종류는 설정의 것이다. */
function bridged(item, settings, door) {
  return { ...item, __entrance: { type: settings?.entrance?.type ?? 'auto', point: door?.point ?? null } };
}

function mergeMeasures(list) {
  if (list.length === 1) return list[0];
  const sum = f => list.reduce((s, m) => s + m[f], 0);
  return {
    wallTop: Math.max(...list.map(m => m.wallTop)), footprint: list.flatMap(m => m.footprint), multi: list.some(m => m.multi),
    windowRows: Math.max(...list.map(m => m.windowRows)), bandLines: Math.max(...list.map(m => m.bandLines)), doors: sum('doors'), doorSpots: list.flatMap(m => m.doorSpots),
    roof: list[0].roof, wallFinish: list[0].wallFinish, materials: Math.min(...list.map(m => m.materials)), parts: [...new Set(list.flatMap(m => m.parts))], finite: list.every(m => m.finite),
    degenerate: sum('degenerate'), triangles: sum('triangles'), problems: list.flatMap(m => m.problems),
  };
}

async function modelMeasure(job, settings, items, expected, modelId) {
  let geometries = [], triangles = 0, floors = null, roof = null, doorSpots = [], parts = [], error = null, ops = null, name = modelId, doorsKnown = true;
  if (modelId.startsWith('parts:')) {
    const loaded = loadPartsModel(modelId, job.modelsOut);
    if (!loaded) return { checks: { V8: { ok: false, value: 'parts', want: 'model', why: `부품 모형 파일이 없다(${modelId})` } } };
    const made = await meshParts(loaded.json, items.map(i => i.ring), {});
    geometries = made.geometries; triangles = made.triangles; error = made.error; floors = loaded.json.floors ?? null; ops = loaded.json.ops ?? [];
    const r = ops.find(o => o.op === 'roof'); roof = r?.shape ?? null;
    parts = [...new Set((loaded.json.table ?? []).map(t => t.part))];
    const ring = items[0].ring;
    for (const o of ops.filter(o2 => o2.op === 'entrance')) {
      const rr = closed(ring), i = Math.min(o.wall ?? 0, rr.length - 2), at = o.at ?? .5;
      doorSpots.push([rr[i][0] + (rr[i + 1][0] - rr[i][0]) * at, rr[i][1] + (rr[i + 1][1] - rr[i][1]) * at]);
    }
    name = loaded.json.name;
  } else {
    const made = await meshCode(job.key, items);
    if (!made) return { checks: { V8: { ok: false, value: modelId, want: 'registered', why: '등록표에 없는 코드 모형이 건물을 대신한다' } } };
    geometries = made.geometries; triangles = made.triangles; error = made.error; floors = made.floors ?? null; name = made.name;
    const k = await useKit(); const meta = k.modelRegistry.get(job.key) ?? {};
    floors = meta.floors ?? null; doorSpots = meta.doors ?? []; doorsKnown = Array.isArray(meta.doors) && meta.doors.length > 0;
  }
  if (error) return { checks: { V6: { ok: false, value: null, want: 0, why: error } } };
  const tris = trianglesOf(geometries), body = measureTriangles(tris, thresholds);
  const outline = projectedOutline(tris, thresholds.V3.scanLines);
  const roofKind = roof ?? roofKindOf(tris.map(t => ({ ...t, part: 'model' })), body.bodyTop).shape;
  const tops = new Set(tris.filter(t => Math.abs(t.n[1]) < .05 && t.area > 1e-6).map(t => Math.round(Math.max(...t.pts.map(q => q[1])) * 10)));
  const model = { ...body, wallFinish: (ops ?? []).find(o => o.op === 'wall')?.finish ?? null, outline, floors, roof: roofKind === 'none' ? null : roofKind, doorSpots, doorsKnown, triangles: body.triangles, tops: tops.size };
  const checks = checkModel(model, expected, thresholds, { finish: finishOf(settings, job.entry, true) });
  return { checks, parts, triangles: body.triangles, model, name, fingerprint: fingerprintOf(tris) };
}

/** 크기를 뺀 모양 지문: 꼭짓점을 상자 크기로 나눠 5%로 맞춘 목록의 해시(설계 20절 15번). */
export function fingerprintOf(tris) {
  const pts = tris.flatMap(t => t.pts);
  if (!pts.length) return null;
  const lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])));
  const q = p => p.map((v, i) => Math.round((v - lo[i]) / ((hi[i] - lo[i]) || 1) * 20)).join(',');
  const set = [...new Set(tris.map(t => t.pts.map(q).sort().join('|')))].sort();
  return hash12(Buffer.from(set.join(';'), 'utf8'));
}

/** 가장 나은 설정을 고르는 점수: 채택값(높이, 층수, 윤곽)이 틀린 것을 먼저 줄인다. */
const score = checks => failing(checks).reduce((s, id) => s + (['V1', 'V2', 'V3'].includes(id) ? 100 : 1), 0) + (checks.V5?.ok === false && Number.isFinite(checks.V5.value) ? Math.min(.9, checks.V5.value / 1000) : 0);   // 문은 출입구 점에 가까운 쪽을 고른다
export const failing = checks => Object.entries(checks).filter(([, c]) => c && c.ok === false).map(([id]) => id);

/** 건물 하나를 검증한다: 만들고, 재고, 어긋나면 설정을 바꿔 다시. */
export async function verifyBuilding(job) {
  const gate = vworldGate(job.entry);
  if (gate.length) {
    return { by: job.override ? 'settings' : 'auto', checks: { F213: { ok: false, value: gate.map(g => g.field).join(','), want: 'v', why: gate.some(g => g.reason === 'vworld_outside_settings_range') ? '브이월드 원본 값이 건물 설정의 표현 범위를 벗어났다' : '브이월드와 채택값 또는 출처가 다르다(21.3)' } }, parts: [], triangles: 0, attempts: [], state: '뒤로 보냄', returned: 'facts', gate };
  }
  let settings = { v: 1, ...clone(job.settings ?? {}) };   // 설정 파일이 없는 건물도 공통 약속의 검사를 통과하는 바탕에서 시작한다
  const effective = new Map(), cursor = new Map(), skipped = new Map(), attempts = [];
  const limit = thresholds.attempts.sameReasonLimit;
  // 기준값은 처음 받은 설정에서 한 번만 만든다. 고치는 중에 설정을 바꿔도 기준이 따라 바뀌지 않는다.
  const expected = expectedOf(job.entry, job.settings);
  expected.door = doorOf(expected, job.settings, job.items);
  let current = await evaluate(job, settings, expected);
  const first = failing(current.checks);
  let best = { settings: clone(settings), result: current, bad: score(current.checks) };
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (const reason of failing(current.checks)) {
      const table = repairFor(reason, settings);
      if (!table || (effective.get(reason) ?? 0) >= limit) continue;
      let at = cursor.get(reason) ?? 0;
      while (at < table.length) {
        const change = table[at++](settings, { job, expected, checks: current.checks });
        // 바꿀 값이 없거나 설정이 그대로인 방법은 시도로 세지 않고 적어 둔다.
        if (!change || canonical(change.settings) === canonical(settings)) { (skipped.get(reason) ?? skipped.set(reason, []).get(reason)).push(change ? `${change.note}: 이미 같은 값` : `${at}번째 방법: 바꿀 값이 없다`); continue; }
        settings = change.settings;
        effective.set(reason, (effective.get(reason) ?? 0) + 1);
        const next = await evaluate(job, settings, expected);
        attempts.push({ reason, change: change.note, ok: !failing(next.checks).includes(reason) });
        current = next;
        const n = score(next.checks);
        if (n <= best.bad) best = { settings: clone(settings), result: next, bad: n };
        moved = true;
        break;
      }
      cursor.set(reason, at);
      if (moved) break;
    }
    if (!moved) break;
  }
  const bad = failing(current.checks);
  const final = bad.length ? best : { settings, result: current, bad: 0 };
  const changed = canonical(final.settings) !== canonical({ v: 1, ...(job.settings ?? {}) });
  return {
    by: final.result.kind === 'model' ? 'model' : job.override ? 'settings' : 'auto', checks: final.result.checks, parts: final.result.detail?.parts ?? [], triangles: final.result.detail?.triangles ?? 0,
    ...(first.length ? { first } : {}), attempts, ...(final.result.detail?.fingerprint ? { fingerprint: final.result.detail.fingerprint } : {}), state: final.bad ? '뒤로 보냄' : '통과', fixed: changed && !final.bad ? final.settings : null, best: changed && final.bad ? final.settings : null,
    ...(final.bad ? { failed: failing(final.result.checks), blocked: blocked(final.result.checks, effective, skipped, limit, { expected }) } : {}),
  };
}
