// 정본: [서울 건물 자동 제작기](../README.md)
// 지도가 조각을 세울 때 쓰는 함수(plan-worker.js의 순서)를 그대로 불러 조각마다 건물이 다 서는지 본다. 건물 하나가 오류를 내면 그 조각이 통째로 비므로, 하나라도 있으면 종료 코드 1이다.
//   node stand_check.mjs <서울 자료 폴더> [조각,조각…]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { applyBuildingSettings, markRidges } from '../../../src/mapped/building-settings.js';
import { withHalls } from '../../../src/mapped/halls.js';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { withParkPlots } from '../../../src/mapped/namsan-parks.js';
import { withViaducts } from '../../../src/mapped/viaducts.js';
import { settleWideWater } from '../../../src/mapped/water-level.js';
import { prepareNamsanBuildings } from '../../../src/world-real/buildings.js';
import { tileShapes } from '../../../src/world-real/tile-shapes.js';

const [root, some] = process.argv.slice(2), read = file => JSON.parse(existsSync(file + '.gz') ? gunzipSync(readFileSync(file + '.gz')) : readFileSync(file));
const index = read(join(root, 'tiles/index.json')), settings = read(join(root, 'buildings/current.json')).tiles, bad = [], wanted = some ? some.split(',') : Object.keys(index.tiles);
for (const id of wanted) try {
  const layers = Object.fromEntries(tileLayers.map(name => [name, read(join(root, 'tiles', id, `${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`))]));
  const scene = tileScene(index, id, layers), own = settleWideWater(withHalls(withParkPlots({ ...scene, places: { landmarks: [] } })));
  const deck = new URL(`../../../src/world-real/viaducts/${id}.json`, import.meta.url);
  if (existsSync(deck)) withViaducts(own, JSON.parse(readFileSync(deck)));
  prepareNamsanBuildings(own);
  const entries = settings[id] ? read(join(root, 'buildings/tiles', `${id}-${settings[id]}.json`)).buildings : {};
  applyBuildingSettings(own, entries);
  if (Object.keys(entries).length) markRidges(own);
  tileShapes(own, new Set(), false);
} catch (error) { bad.push([id, String(error?.stack ?? error).split('\n').slice(0, 3).join(' ').slice(0, 260)]); }
console.log(JSON.stringify({ 세운조각: wanted.length - bad.length, 안서는조각: bad }));
if (bad.length) process.exitCode = 1;
