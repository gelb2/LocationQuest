// 옥상 물건이 한 번에 가장 많이 담길 수 있는 수를 종류마다 센다. 나온 값에 1할을 더해 src/world-real/roof-props.js의 자리에 적는다.
//   node game-map/tools/roof-capacity.mjs [seoul|gwangju]     (서울은 M4 Pro에서 45초)
// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { applyBuildingSettings } from '../src/mapped/building-settings.js';
import { tileLayers, tileScene } from '../src/mapped/load-tiles.js';
import { buildingDetailSteps } from '../src/world-real/building-details.js';
import { propStride } from '../src/world-real/facade-props.js';
import { roofLists, roofReach } from '../src/world-real/roof-props.js';
import { drain } from '../src/world-real/steps.js';
import { busiest } from './facade-capacity.mjs';

const seoul = process.argv[2] !== 'gwangju', site = new URL(seoul ? '../public/cities/seoul/' : '../public/', import.meta.url);
const read = path => { const bytes = readFileSync(new URL(path, site)); return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes); };
const index = read('tiles/index.json'), settings = seoul ? read('buildings/current.json').tiles : {}, all = Object.fromEntries(Object.keys(roofLists()).map(kind => [kind, []]));
for (const id of Object.keys(index.tiles)) {
  const files = readdirSync(new URL(`tiles/${id}/`, site)), layers = {};
  for (const name of tileLayers) layers[name] = read(`tiles/${id}/` + files.find(file => file.startsWith(`${name}-${(index.tiles[id].layers?.[name]?.[0] ?? '').slice(0, 12)}`)));
  const data = tileScene(index, id, layers), lists = roofLists(), [east, south] = id.split('_').map(part => part * index.grid.size);
  if (settings[id]) applyBuildingSettings(data, read(`buildings/tiles/${id}-${settings[id]}.json.gz`).buildings);
  drain(buildingDetailSteps(new THREE.Group(), data, new Set(), () => false, lists));
  for (const kind in lists) if (lists[kind].length) all[kind].push(Float32Array.from({ length: lists[kind].length / propStride * 2 }, (_, i) => lists[kind][(i >> 1) * propStride + (i & 1) * 2] + (i & 1 ? south : east)));
}
const count = { box: 0 };
for (const [kind, { model, end }] of Object.entries(roofReach)) { count[kind] = busiest(all[kind], model).count; count.box += busiest(all[kind], end).count; }
console.log(JSON.stringify(count));
