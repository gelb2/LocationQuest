// 정본: [담장과 옹벽](../../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
// 조각 폴더의 담장·계단·사면·터널·공사장·비오톱 숲을 지도와 같은 함수로 만들어 드로우콜·삼각형·꼭짓점 메모리와 자료 항목 수·그린 수를 센다.
//   node tools/factory/draw/measure.mjs <조각 폴더> [출력.json]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { containsPoint } from '../../../src/mapped/polygon-coverage.js';
import { woodland } from '../../../src/mapped/woodland.js';
import { railBedSteps, railSteps } from '../../../src/world-real/street-rails.js';
import { recordedWorks } from '../../../src/mapped/record-cover.js';
import { recordSteps } from '../../../src/world-real/street-records.js';
import { siteSteps } from '../../../src/world-real/street-sites.js';
import { wallSteps } from '../../../src/world-real/street-walls.js';
import { drain } from '../../../src/world-real/steps.js';
import { tileGrounds } from '../../../src/world-real/tile-grounds.js';
import { roadHeight } from '../../../src/world-real/road-height.js';

const layers = ['elevation', 'surface', 'mobility', 'structures', 'vegetation', 'street', 'edge'];
export function readTile(root, index, id) {
  const data = { manifest: { bounds: [-480, -480, 480, 480], anchor: [0, 0] }, places: { landmarks: [] } };
  for (const name of layers) {
    const file = `${root}/${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`;
    data[name] = JSON.parse(existsSync(file) ? readFileSync(file) : gunzipSync(readFileSync(file + '.gz'))).data;
  }
  return data;
}

/** What a group costs: one draw call a mesh, its triangles, and the bytes of its vertices and instances on the GPU. */
export function costOf(group) {
  const cost = { drawCalls: 0, triangles: 0, bytes: 0 };
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { geometry } = mesh, count = (geometry.index ?? geometry.attributes.position).count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
    cost.drawCalls++;
    cost.triangles += count;
    for (const attribute of [...Object.values(geometry.attributes), geometry.index, mesh.instanceMatrix, mesh.instanceColor]) if (attribute?.array) cost.bytes += attribute.array.byteLength;
  });
  return cost;
}

const plain = color => new THREE.MeshStandardMaterial({ color });
export function drawTile(data) {
  const { roadAt, terrainAt } = tileGrounds(data), one = steps => { const group = new THREE.Group(), tally = drain(steps(group)); return { ...costOf(group), tally, group }; };
  const concrete = plain('#a9aba6'), garden = plain('#9c948a'), land = new THREE.MeshStandardMaterial({ vertexColors: true });
  const walls = one(group => wallSteps(group, data.street.fences.filter(row => row.role !== 'revetment'), roadAt, data.street.roadSurfaces, { garden, concrete, sloped: Boolean(data.street.records) }, () => false));
  const records = one(group => recordSteps(group, data, { ground: terrainAt, travel: roadHeight(data, roadAt), concrete, land, detail: null }));
  const rails = one(function* (group) { const tally = yield* railBedSteps(group, data, { ground: terrainAt, detail: null }); yield* railSteps(group, tally); return tally; });
  const sites = one(group => siteSteps(group, data, { ground: terrainAt, land, detail: null }));
  const trees = woodland(data), stands = data.vegetation.stands ?? [];
  const empty = stands.filter(stand => !trees.some(({ x, z }) => containsPoint(stand, [x, z]))).map(stand => stand.id);
  return { works: recordedWorks(data).size, walls, rails, records, sites, woods: { trees: trees.length, stands: stands.length, planted: stands.length - empty.length, empty } };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, out] = process.argv.slice(2), index = JSON.parse(readFileSync(root + '/index.json')), rows = {};
  for (const id of Object.keys(index.tiles)) {
    const data = readTile(root, index, id);
    const { works, walls, rails, records, sites, woods } = drawTile(data), short = ({ drawCalls, triangles, bytes, tally }) => ({ drawCalls, triangles, bytes, tally });
    rows[id] = { works, buildings: data.structures.buildings.length, walls: short(walls), rails: { ...short(rails), tally: { records: rails.tally.records, pieces: rails.tally.rails.pieces.length, repeated: rails.tally.rails.repeated, sleepers: rails.tally.sleepers?.length ?? 0, platforms: rails.tally.platforms ?? 0, roofs: rails.tally.roofs ?? 0, stands: rails.tally.stands ?? 0 } }, records: short(records), sites: short(sites), woods };
  }
  if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
  const all = Object.values(rows).filter(row => row.buildings >= 300), n = all.length;
  console.log(`${root}: 건물 300채 이상 조각 ${n}개`);
  for (const part of ['walls', 'rails', 'records', 'sites']) {
    const of = key => all.map(row => row[part][key]), mean = list => list.reduce((sum, value) => sum + value, 0) / n;
    console.log(`  ${part}: 조각당 드로우콜 ${mean(of('drawCalls')).toFixed(1)}(최대 ${Math.max(...of('drawCalls'))}), 삼각형 ${Math.round(mean(of('triangles'))).toLocaleString()}(최대 ${Math.max(...of('triangles')).toLocaleString()}), 메모리 ${(mean(of('bytes')) / 1e6).toFixed(2)}MB(최대 ${(Math.max(...of('bytes')) / 1e6).toFixed(2)}MB)`);
  }
  const railed = Object.values(rows).map(row => row.rails.tally), sum = key => railed.reduce((total, row) => total + row[key], 0);
  console.log(`  선로: 자료 ${sum('records')}, 레일 조각 ${sum('pieces')}(겹쳐 기록된 ${sum('repeated')}조각은 한 번만), 침목 ${sum('sleepers')}, 승강장 ${sum('platforms')}, 지붕 ${sum('roofs')}, 전차선 기둥 ${sum('stands')}조`);
  const total = {};
  for (const row of Object.values(rows)) for (const tally of [row.records.tally, { site: row.sites.tally }]) for (const [role, { records, drawn, carried = 0, yielded = [] }] of Object.entries(tally)) {
    const sum = total[role] ??= { records: 0, drawn: 0, carried: 0, yielded: 0 };
    sum.records += records; sum.drawn += drawn; sum.carried += carried; sum.yielded += yielded.length;
  }
  for (const [role, sum] of Object.entries(total)) console.log(`  ${role}: 자료 ${sum.records}, 그림 ${sum.drawn}, 다른 기록이 그린 것 ${sum.carried}, 비킨 것 ${sum.yielded}`);
  console.log(`  승강장·방음터널과 같은 자리의 단층 건물 ${Object.values(rows).reduce((sum, row) => sum + row.works, 0)}채는 기록의 모양으로 대신한다`);
  const woods = Object.values(rows).map(row => row.woods), add = key => woods.reduce((sum, row) => sum + row[key], 0);
  console.log(`  비오톱 숲: 자료 ${add('stands')}, 나무가 선 면 ${add('planted')}, 숲 나무 ${add('trees')}그루`);
}
