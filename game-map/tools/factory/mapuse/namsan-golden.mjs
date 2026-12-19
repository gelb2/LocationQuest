// 남산 교정(namsan-heights, namsan-outlines, namsan-vworld)의 결과를 건물 값 단위로 뽑는다.
// 사용: node tools/factory/mapuse/namsan-golden.mjs <출력.json>   (교정 파일을 없애기 전 판에서만 돈다)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { prepareNamsanBuildings } from '../../../src/world-real/buildings.js';
import { towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';

const base = new URL('../../../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', base)));
const FIELDS = ['floors', 'heightM', 'heightQuality', 'registeredStoreys', 'vworldTop', 'role', 'use', 'name', 'roof', 'structure', 'year', 'ring', 'vworldOutline', 'followRidge'];
const out = {}, missing = [];
for (const id of Object.keys(index.tiles)) {
  let layers;
  try {
    layers = Object.fromEntries(tileLayers.map(name => {
      const [hash] = index.tiles[id].layers[name];
      return [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz', base))))];
    }));
  } catch { missing.push(id); continue; }
  const data = tileScene(index, id, layers), [east, south] = data.manifest.anchor;
  const before = structuredClone([...data.structures.buildings, ...(data.edge?.buildings ?? [])]);
  data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
  prepareNamsanBuildings(data);
  const after = [...data.structures.buildings, ...(data.edge?.buildings ?? [])];
  const tile = { own: {}, edge: {} };
  after.forEach((item, i) => {
    const was = before[i], diff = {};
    for (const f of FIELDS) if (JSON.stringify(item[f]) !== JSON.stringify(was[f])) diff[f] = item[f] === undefined ? null : item[f];
    if (Object.keys(diff).length) tile[i < data.structures.buildings.length ? 'own' : 'edge'][item.sourceId] = { diff, before: Object.fromEntries(Object.keys(diff).map(f => [f, was[f] ?? null])), point: item.point };
  });
  out[id] = tile;
}
writeFileSync(process.argv[2], JSON.stringify(out));
const n = Object.values(out).reduce((s, t) => s + Object.keys(t.own).length, 0);
console.log('읽지 못한 조각', missing.length, missing.slice(0, 5).join(' '));
console.log('조각', Object.keys(out).length, '고쳐진 건물(자기 조각)', n);
