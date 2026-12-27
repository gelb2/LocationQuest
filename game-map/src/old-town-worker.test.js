// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group, MeshStandardMaterial } from 'three';
import { ownership } from './world-real/geometry.js';
import { assembleOldTown, inGate, timberMaterial, townRequest, townSteps } from './world-real/hanok.js';
import { meshFromShell } from './world-real/shell-geometry.js';
import { shapeBuffers, townShells } from './world-real/tile-shapes.js';
import { drain } from './world-real/steps.js';

function house(id, x) {
  return { id, point: [x, 0], baseY: 4, roof: 'hanok', holes: [],
    ring: [[x - 5, -3], [x + 5, -3], [x + 5, 3], [x - 5, 3], [x - 5, -3]] };
}
const ground = (x, z) => 2 + .002 * x + .001 * z;
const manifest = { bounds: [-480, -480, 480, 480], originWgs84: [126.98, 37.57] };
const village = { id: 'village' };
const gate = { id: 'gate', kind: '성문', point: [0, 40], toRoad: [0, 1], long: 5, wide: 2, draw() {} };
const halls = [gate, { id: 'hall', kind: '사당' }];
const buildings = ['home', 'gate', 'over-road', 'village', 'hall', 'yard'].map((id, i) => house(id, i * 16));
const street = { fences: [{ role: 'city_wall', path: [[-20, 40], [20, 40]] }] };
const worker = { manifest, street, structures: { buildings } };
const page = { manifest, street, structures: { buildings: buildings.filter(b => b.id !== 'over-road') } };
const request = () => townRequest(page, ground, halls, village, ['over-road']);

function checkMesh(mesh, reference) {
  for (const key of ['name', 'castShadow', 'receiveShadow', 'userData']) assert.deepEqual(mesh[key], reference[key]);
  for (const key of ['roughness', 'side', 'vertexColors']) assert.equal(mesh.material[key], reference.material[key]);
  const actual = mesh.geometry, expected = reference.geometry;
  for (const key of ['boundingBox', 'boundingSphere', 'userData']) assert.deepEqual(actual[key], expected[key]);
  assert.deepEqual(Object.keys(actual.attributes), Object.keys(expected.attributes));
  for (const [name, attribute] of Object.entries(actual.attributes)) {
    const original = expected.attributes[name];
    for (const key of ['itemSize', 'normalized', 'array']) assert.deepEqual(attribute[key], original[key]);
  }
}

for (const owned of [true, false]) test((owned ? '전투' : '탐색') + '의 한옥과 성벽을 옮겨도 정점·재질·건물 번호와 성문 자리가 같다', t => {
  const before = { ...ownership };
  t.after(() => Object.assign(ownership, before));
  Object.assign(ownership, { on: owned, id: undefined });
  const town = structuredClone(request());
  assert.equal(town.gates.length, 1);
  assert.equal(inGate(town.gates)(0, 40), true);
  assert.equal(inGate(town.gates)(12, 40), false);
  const mats = { hallRoof: new MeshStandardMaterial(), fortress: new MeshStandardMaterial(), fortressCap: new MeshStandardMaterial() };
  const original = new Group(), fallback = new Group();
  assembleOldTown(original, page, ground, mats, new Set(['gate', 'hall', 'village']), inGate(halls));
  drain(townSteps(fallback, page, ground, mats, town));
  const packed = { ground: {}, relief: {}, shells: [], town: townShells(worker, ground, town) };
  const buffers = shapeBuffers(packed);
  const sent = structuredClone(packed, { transfer: buffers });
  assert.ok(buffers.length > 0 && buffers.every(buffer => buffer.byteLength === 0));
  assert.deepEqual(sent.town.map(s => s.key), ['hallRoof', 'hallRoof', 'hallTimber', 'hallRoof', 'hallRoof', 'hallTimber', 'fortressCap', 'fortress']);
  assert.deepEqual(sent.town.map(s => Boolean(s.ringed)), [true, true, true, true, true, true, false, false], '한옥은 원 밖에서 먼 상자로 넘어가고, 상자가 없는 성벽은 넘어가지 않는다');
  assert.equal(sent.town.length, original.children.length);
  assert.equal(fallback.children.length, original.children.length);
  for (const [index, shell] of sent.town.entries()) {
    const material = shell.key === 'hallTimber' ? timberMaterial() : mats[shell.key];
    checkMesh(meshFromShell(shell, material), original.children[index]);
    checkMesh(fallback.children[index], original.children[index]);
    // 320m 구역마다 따로 묶는다. 가까운 지붕, 먼 지붕, 나무 순서다. 뒤의 둘은 성벽의 지붕과 몸이다.
    if (owned) assert.deepEqual(shell.owners.map(([id]) => id), [['home'], ['home'], ['home'], ['yard'], ['yard'], ['yard'], [], []][index]);
    if (!owned) assert.equal(shell.owners, undefined);
  }
});

test('한옥을 전부 전용 모형으로 그리는 조각에서 빈 결과도 완료로 넘긴다', () => {
  const data = { structures: { buildings: [house('hall', 0)] }, street: { fences: [] }, manifest };
  assert.deepEqual(townShells(data, ground, request()), []);
});

test('한옥 벽은 다른 부재에 늘 가려지는 면만 빼고, 기둥·보·문의 앞면과 모서리 기둥은 그대로 둔다', () => {
  const item = { ...house('home', 0) }, data = { structures: { buildings: [item] }, street: { fences: [] }, manifest }, made = new Group();
  assembleOldTown(made, data, () => 4, { hallRoof: new MeshStandardMaterial(), fortress: new MeshStandardMaterial() }, new Set(), () => false);
  const { position } = made.children.find(({ name }) => name === 'Timber halls').geometry.attributes;
  // 10 x 6m 집: 칸은 긴 벽에 셋, 짧은 벽에 둘이다.
  const bays = 3 + 2 + 3 + 2, corners = 8, middle = bays - 4;
  const triangles = 4 * 2 + corners * 10 + middle * 8 + 4 * 6 + bays * 8 + 4 * 6;
  assert.equal(position.count / 3, triangles);
});

test('전용 모형이 선 한옥은 일반 한옥으로 겹쳐 그리지 않는다', async () => {
  assert.equal(townRequest(page, ground, [], undefined, ['over-road', 'home']).own.has('home'), true);
  const source = await readFile(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(source, /townRequest\(data, terrainAt, halls, village, \[\.\.\.tile\.unbuilt \?\? \[\], \.\.\.partIds\]\)/);
});
