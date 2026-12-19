#!/usr/bin/env node
// 남산의 기존 기대값(교정 파일이 낸 건물 값)이 같은 프로그램에서 나오는지 본다.
//   node namsan.mjs [--golden <파일>] [--out <파일>] [--limit N]
// golden: mapuse의 namsan-golden.mjs가 남산 교정(namsan-heights·outlines·vworld)을 건물 값 단위로 뽑은 파일.
// 기대값 = 남산 교정이 바꾼 필드의 값(높이, 층수, 윤곽). 교정이 안 바꾼 필드는 지도 조각의 추정값이라 기대값이 아니고 세지 않는다. 이 값을 기준으로 같은 검증(V1 V2 V3)을 돌려, 대조표와 모양 설정으로 만든 메시가 같은 값을 내는지 센다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { F } from './paths.mjs';
import { writeJson } from './io.mjs';
import { evaluate, verifyBuilding } from './engine.mjs';
import { loadScene, loadTileInputs } from './source.mjs';

const args = process.argv.slice(2), take = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const goldenFile = take('--golden') ?? join(F, 'mapuse', 'namsan-golden.json'), limit = Number(take('--limit') ?? Infinity);
const golden = JSON.parse(readFileSync(goldenFile, 'utf8'));
const report = { v: 1, golden: goldenFile, tiles: {}, total: 0, checked: 0, V1: { ok: 0, fail: 0, notCorrected: 0 }, V2: { ok: 0, fail: 0, notCorrected: 0 }, V3: { ok: 0, fail: 0, notCorrected: 0 }, mismatches: [] };
let seen = 0;
for (const [tile, { own }] of Object.entries(golden)) {
  const keys = Object.keys(own);
  if (!keys.length) continue;
  const loaded = loadScene(tile);
  if (loaded.error) { report.tiles[tile] = { error: loaded.error }; continue; }
  let inputs;
  try { inputs = loadTileInputs(tile); } catch (error) { report.tiles[tile] = { error: String(error.message).slice(0, 100) }; continue; }
  const bySource = new Map();
  for (const item of loaded.scene.structures.buildings) (bySource.get(item.sourceId) ?? bySource.set(item.sourceId, []).get(item.sourceId)).push(item);
  const t = report.tiles[tile] = { golden: keys.length, checked: 0 };
  for (const key of keys) {
    if (seen++ >= limit) break;
    report.total++;
    const items = bySource.get(key), entry = inputs.facts.buildings[key];
    if (!items || !entry) { (report.mismatches.push({ tile, key, why: !items ? '지도 조각에 건물이 없다' : '대조표에 건물이 없다' })); continue; }
    const { diff } = own[key], item = items[0];
    const want = { height: diff.heightM ?? item.heightM, floors: diff.floors ?? item.floors, ring: diff.ring ?? item.ring };
    const expected = { floors: { want: want.floors > 0 ? want.floors : null, from: 'namsan' }, height: { want: want.height, from: 'namsan' }, rings: [want.ring], holes: [item.holes ?? []].map(() => []), ringFrom: 'namsan', roof: { want: null, basis: 'none' }, entrance: null, searching: [] };
    const job = { key, tile, entry, items, settings: inputs.shape?.buildings?.[key] ?? null, override: false, landmark: null, use: null };
    // 같은 프로그램의 결과: 검증이 대조표에 맞게 고친 설정(고치지 못했으면 가장 나은 설정)으로 만든 메시를 남산의 기대값과 견준다.
    const verified = await verifyBuilding({ ...job, modelsOut: join(F, 'verify', 'models') });
    const final = verified.fixed ?? verified.best ?? job.settings ?? {};
    const r = await evaluate(job, final, expected);
    t.checked++; report.checked++;
    for (const id of ['V1', 'V2', 'V3']) {
      const c = r.checks[id];
      if (!c) continue;
      const field = { V1: 'heightM', V2: 'floors', V3: 'ring' }[id];
      if (!(field in diff) || (id === 'V2' && !(want.floors > 0))) { report[id].notCorrected++; continue; }
      if (c.ok) report[id].ok++; else { report[id].fail++; if (report.mismatches.length < 400) report.mismatches.push({ tile, key, check: id, value: c.value, want: c.want, goldenFrom: Object.keys(diff).join(','), factsFrom: id === 'V1' ? entry.height.from : id === 'V2' ? entry.floors.from : entry.outline.use }); }
    }
  }
}
const out = take('--out') ?? join(F, 'verify', 'namsan-golden-report.json');
writeJson(out, report);
console.log(JSON.stringify({ total: report.total, checked: report.checked, V1: report.V1, V2: report.V2, V3: report.V3, mismatches: report.mismatches.length, out }));
