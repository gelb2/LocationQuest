// 남산 교정 경로와 설정 경로가 같은 건물 값을 내는지 모든 조각에서 대조한다.
// 사용: node tools/factory/mapuse/namsan-compare.mjs [설정 폴더(기본: 지도 자료의 buildings/)]
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { storeys } from '../../../src/mapped/facade-grid.js';
import { prepareNamsanBuildings } from '../../../src/world-real/buildings.js';
import { applyBuildingSettings, markRidges } from '../../../src/mapped/building-settings.js';
import { towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';

const base = new URL('../../../public/cities/seoul/tiles/', import.meta.url);
const folder = new URL((process.argv[2] ?? new URL('../../../public/cities/seoul/buildings/', import.meta.url).pathname).replace(/\/?$/, '/'), 'file:///');
const index = JSON.parse(readFileSync(new URL('index.json', base))), current = JSON.parse(readFileSync(new URL('current.json', folder)));
const load = id => {
  const layers = Object.fromEntries(tileLayers.map(name => [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + index.tiles[id].layers[name][0].slice(0, 12) + '.json.gz', base))))]));
  const data = tileScene(index, id, layers), [east, south] = data.manifest.anchor;
  data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
  return data;
};
const same = (a, b) => (typeof a === 'number' && typeof b === 'number') ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => a.length === b.length && a.every(([x, z], i) => Math.abs(x - b[i][0]) < .006 && Math.abs(z - b[i][1]) < .006);
let checked = 0, tiles = 0, known = 0;
const wrong = {}, skipped = [];
for (const id of Object.keys(index.tiles)) {
  let old, now;
  try { old = load(id); now = load(id); } catch { skipped.push(id); continue; }
  prepareNamsanBuildings(old);
  const file = current.tiles[id] && JSON.parse(gunzipSync(readFileSync(new URL(`tiles/${id}-${current.tiles[id]}.json.gz`, folder)))).buildings;
  applyBuildingSettings(now, file);
  markRidges(now);
  tiles++;
  for (const [a, b] of [[old.structures.buildings, now.structures.buildings], [old.edge?.buildings ?? [], now.edge?.buildings ?? []]]) {
    a.forEach((x, i) => {
      const y = b[i];
      checked++;
      const bad = [];
      // 층수 0(철탑 대장의 값)은 설정에 쓸 수 없고 그 건물은 모형이 대신한다. 그려지는 창 층수(storeys)로 대조한다.
      for (const f of ['heightM', 'roof', 'followRidge']) if (!same(x[f] ?? null, y[f] ?? null)) bad.push(f);
      if (x.floors > 0 && !same(storeys(x), storeys(y))) {
        // 층수 1·높이 5.2m(자료가 전부 없을 때의 값)는 설정에서 층수를 자료값으로 읽어 한 층으로 그린다. 예전 경로는 두 층으로 나눠 그렸다.
        if (y.floors === 1 && y.heightM === 5.2 && y.registeredStoreys) known++; else bad.push('storeys');
      }
      for (const f of ['vworldTop', 'vworldOutline']) if (Boolean(x[f]) !== Boolean(y[f])) bad.push(f);
      if (!near(x.ring, y.ring)) bad.push('ring');
      for (const f of bad) (wrong[f] ??= []).push(id + ' ' + x.sourceId + (f === 'storeys' ? ' ' + JSON.stringify([x.floors, x.heightM, x.registeredStoreys, y.floors, y.heightM, y.registeredStoreys]) : ''));
    });
  }
}
console.log('층수가 자료값 한 층으로 바뀐 건물', known);
console.log('조각', tiles, '건물', checked, '읽지 못한 조각', skipped.join(' ') || '없음');
const keys = Object.keys(wrong);
console.log(keys.length ? '다른 값 ' + keys.map(k => `${k} ${wrong[k].length}건(예 ${wrong[k][0]})`).join(' · ') : '모든 건물의 층수·높이·윤곽·지붕·능선이 같다');
if (process.env.LIST) writeFileSync(process.env.LIST, JSON.stringify({ known, wrong }, null, 1));
process.exitCode = keys.length ? 1 : 0;
