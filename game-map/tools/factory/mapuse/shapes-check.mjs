// 새 구역 조각마다 작업자가 하는 일(설정 걸기 + 벽·지붕 만들기)을 브라우저 없이 돌려 오류가 나는 조각과 건물을 찾는다.
//   node tools/factory/mapuse/shapes-check.mjs <구역 이름>
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { applyBuildingSettings, markRidges } from '../../../src/mapped/building-settings.js';
import { tileShapes } from '../../../src/world-real/tile-shapes.js';
import { pilotisItems } from '../../../src/world-real/factory/pilotis.js';

const F = (process.env.LQ_FACTORY_CACHE ?? new URL('../../../.terrain-cache', import.meta.url).pathname) + '/seoul/factory/';
const dir = F + `run/tiles/${process.argv[2]}/public/tiles/`, index = JSON.parse(readFileSync(dir + 'index.json'));
let bad = 0;
for (const id of Object.keys(index.tiles)) {
  const layers = Object.fromEntries(tileLayers.map(n => [n, JSON.parse(gunzipSync(readFileSync(`${dir}${id}/${n}-${index.tiles[id].layers[n][0].slice(0, 12)}.json.gz`)))]));
  const data = tileScene(index, id, layers);
  const file = F + 'shape/' + id + '.json.gz', entries = existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))).buildings : {};
  const applied = applyBuildingSettings(data, entries);
  markRidges(data);
  const pilotis = pilotisItems(data.structures.buildings).filter(item => item.pilotis).length;
  try { tileShapes(data, new Set()); console.log(id, '건물', data.structures.buildings.length, '설정 건', applied, '필로티', pilotis, '벽 만들기 통과'); }
  catch (error) {
    // 어느 건물인지 하나씩 만들어 찾는다.
    for (const item of data.structures.buildings) { try { tileShapes({ ...data, structures: { ...data.structures, buildings: [item] } }, new Set()); } catch (each) { console.log('  건물', item.sourceId, 'roof', item.roof, 'floors', item.floors, 'h', item.heightM, 'ring', JSON.stringify(item.ring).slice(0, 300), each.message); } }
    bad++; console.log(id, '오류', error.stack.split('\n').slice(0, 4).join(' | ')); }
}
process.exitCode = bad ? 1 : 0;
