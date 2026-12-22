#!/usr/bin/env node
// 모양 결정 명령.
//   node index.mjs --zone cheongnyangni       구역의 조각 전부
//   node index.mjs --tile -5_-5 --tile -5_-4  조각 지정
//   node index.mjs --all                      대조표가 있는 조각 전부
//   node index.mjs --tiles=-5_-5,-5_-4 --run <실행번호> --out <F/shape>   실행기가 조각마다 부르는 형식(run/modules.json)
// 결과: F/shape/<조각>.json.gz, <조각>.why.json.gz, summary.json
import { allFactsTiles, hasFacts, zoneTiles, OUT } from './paths.mjs';
import { loadLandmarkKeys } from './landmarks.mjs';
import { shapeCache, shapeTile, writeTile } from './tile.mjs';
import { fileHash, writeJson } from './io.mjs';
import { factsFile } from './paths.mjs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const take = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const tiles = [];
for (const zone of take('--zone')) tiles.push(...zoneTiles(zone));
tiles.push(...take('--tile'));
const listed = args.flatMap((a, k) => (a.startsWith('--tiles=') ? a.slice(8).split(',') : a === '--tiles' ? (args[k + 1] ?? '').split(',') : [])).filter(Boolean);
tiles.push(...listed);
if (args.includes('--all')) tiles.push(...allFactsTiles());
const outDir = take('--out')[0] ?? OUT;
const list = [...new Set(tiles)];
if (!list.length) { console.error('--zone <이름> | --tile <조각> | --all'); process.exit(2); }

const missing = list.filter((t) => !hasFacts(t));
if (missing.length) { console.error(`대조표가 없는 조각 ${missing.length}개: ${missing.join(' ')}`); process.exit(2); }

const landmarks = loadLandmarkKeys();
// 실행기가 넘긴 대조표 해시(LQ_FACTS_HASH)를 결과의 inputs에 적고, 끝났을 때 대조표가 그 사이에 바뀌었으면 실패로 끝낸다.
const factsHash = process.env.LQ_FACTS_HASH || null;
const factsBefore = Object.fromEntries(list.map((t) => [t, fileHash(factsFile(t))]));
const summary = { v: 1, tiles: {}, rules: {}, searching: { buildings: 0, byItem: {} }, failures: [] };
const started = Date.now();
const env = { landmarkKeys: landmarks.keys, landmarkHash: landmarks.hash, factsHash, cache: shapeCache() };
for (const tile of list) {
  const t0 = Date.now();
  const result = shapeTile(tile, env);
  const hashes = writeTile(result, outDir);
  const bad = result.stats.filter((s) => !s.ok);
  for (const s of bad) summary.failures.push({ tile, key: s.key, errors: s.errors });
  const missingKeys = result.ownKeys.filter((k) => !result.buildings[k]);
  const invalidCopies = result.copies.length;
  for (const s of result.stats) {
    summary.rules[s.rule] = (summary.rules[s.rule] ?? 0) + 1;
    if (s.find) { summary.searching.buildings += 1; for (const item of s.find) summary.searching.byItem[item] = (summary.searching.byItem[item] ?? 0) + 1; }
  }
  summary.tiles[tile] = { buildings: result.ownKeys.length, settings: Object.keys(result.buildings).length, copies: invalidCopies, invalid: bad.length, missing: missingKeys.length, hash: hashes.settingsHash, whyHash: hashes.whyHash, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)) };
  console.log(`${tile}  건물 ${result.ownKeys.length}  설정 ${Object.keys(result.buildings).length}(이웃에서 걸친 복사 ${invalidCopies})  검사 실패 ${bad.length}  ${hashes.settingsHash}  ${summary.tiles[tile].seconds}초`);
}
const changed = list.filter((t) => fileHash(factsFile(t)) !== factsBefore[t]);
summary.factsHash = factsHash;
summary.factsChanged = changed;
summary.seconds = Number(((Date.now() - started) / 1000).toFixed(1));
const zones = take('--zone');
writeJson(join(outDir, zones.length === 1 && !args.includes('--all') && !take('--tile').length && !listed.length ? `summary-${zones[0]}.json` : list.length === 1 ? `summary-${list[0]}.json` : 'summary.json'), summary);
const bad = summary.failures.length;
if (changed.length) {
  console.error(`실패: 만드는 동안 대조표가 바뀌었다(${changed.length}조각: ${changed.slice(0, 5).join(' ')}). 결과는 쓰지 않은 것으로 본다`);
  process.exit(3);
}
console.log(`조각 ${list.length}개  규칙별 건수 ${JSON.stringify(summary.rules)}  찾는 중 ${summary.searching.buildings}채 ${JSON.stringify(summary.searching.byItem)}  검사 실패 ${bad}  ${summary.seconds}초`);
process.exit(bad ? 1 : 0);
