// 정본: [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 2D의 명소, 남산 교정, 터널 앞 땅이 3D의 함수가 낸 자리와 높이에 서는지 실제 조각으로 본다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { fileFetch } from './file-fetch.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { tileFrame, tileName } from './mapped/tile-index.js';
import { cityReader } from './pixel-real/city-tiles.js';
import { tableFor } from './pixel-real/inks.js';
import { landmarks } from './pixel-real/landmarks.js';
import { rise, steps } from './pixel-real/projection.js';
import { drawSolid, solidPicture } from './pixel-real/solid-picture.js';
import { drawTile } from './pixel-real/tile.js';
import { assembleHanok, hanokPlans, hanokPrints } from './world-real/hanok.js';
import { namsanTowerPlan, towerSite } from './world-real/street-buildings/namsan-tower.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const base = new URL('../public/cities/seoul/', import.meta.url).href, index = await loadTileIndex(base, { fetcher: fileFetch }), frame = tileFrame(index, 'namsan');
const open = (id, options) => cityReader({ base, index, frame, seoul: true, fetcher: fileFetch, landmarks, ...options })(id);
const step = steps.at(-1);

/** 조각의 명소 그림에서 네모 안에 칠한 화소들. 자리는 그림의 미터다. */
const painted = (world, box) => world.solids(box).flatMap(({ left, top, spots, at }) => [...spots].map((spot, i) => ({ x: (left + spot % 128 + .5) * step, y: (top + (spot >> 7) + .5) * step, at: at[i] }))).filter(({ x, y }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
const highest = pixels => pixels.reduce((most, { at }) => Math.max(most, at), -Infinity);

test('숭례문은 3D 모형과 같은 자리와 높이에 서고, 그 자리의 상자 건물은 그리지 않는다', async () => {
  const { data, world, shift: [dx, dz] } = await open('-13_-1'), ground = tileGrounds(data).terrainAt, plans = hanokPlans(data, ground).filter(({ name }) => name.startsWith('숭례문')), group = new THREE.Group();
  assert.equal(plans.length, 1);
  const sheet = { add: () => [0, 0, 1, 1], quads: () => new THREE.BufferGeometry() }, paint = new THREE.MeshStandardMaterial();
  assembleHanok(group, plans, ground, { sheet, prints: paint, solid: paint, boards: hanokPrints(sheet, plans) });
  const [gate] = group.children, matrix = new THREE.Matrix4(), geometry = gate.userData.make(), at = geometry.attributes.position, box = new THREE.Box3(), spot = new THREE.Vector3();
  gate.getMatrixAt(0, matrix);
  let top = Infinity, bottom = -Infinity;
  for (let i = 0; i < at.count; i++) {
    box.expandByPoint(spot.fromBufferAttribute(at, i).applyMatrix4(matrix));
    top = Math.min(top, spot.z - spot.y * rise); bottom = Math.max(bottom, spot.z - spot.y * rise);
  }
  const pixels = painted(world, [box.min.x + dx, top + dz, box.max.x + dx, bottom + dz]);
  assert.ok(pixels.length > 1000);
  assert.ok(Math.abs(highest(pixels) - box.max.y) < .5);
  const reach = 1.5 * step;
  assert.ok(Math.min(...pixels.filter(({ at: y }) => y > plans[0].floor + 5).map(({ x }) => x)) < box.min.x + dx + 3 + reach);
  const [x, z] = plans[0].point, stood = world.buildings([x + dx - 1, z + dz - 1, x + dx + 1, z + dz + 1]).find(({ id }) => id === plans[0].id);
  assert.equal(stood?.solid, true);
});

test('N서울타워는 측량 자리에 같은 높이로 서고, 손으로 그린 탑은 겹쳐 그리지 않는다', async () => {
  const { grid } = index, id = tileName(Math.floor((towerSite[0] - grid.west) / grid.size), Math.floor((grid.north - towerSite[1]) / grid.size)), { data, world, shift: [dx, dz] } = await open(id);
  const plan = namsanTowerPlan(data, grid), [x, z, base] = [plan.x + dx, plan.z + dz, plan.base], tip = z - (base + 236.7) * rise;
  assert.ok(Math.hypot(x - (towerSite[0] - index.regions.namsan[0]), z - (index.regions.namsan[1] - towerSite[1])) < 1e-6);
  assert.ok(Math.abs(highest(painted(world, [x - 2, tip - 1, x + 2, tip + 5])) - base - 236.7) < 1);
  assert.ok(world.spots([x - 60, z - 60, x + 60, z + 60]).filter(({ kind }) => kind === '타워').every(({ solid }) => solid));
  assert.ok(data.structures.buildings.some(({ vworldOutline }) => vworldOutline), '남산 외곽 교정이 걸린다');
  const metres = 1.2, area = { metres, left: Math.round(x / metres) - 32, top: Math.round((z - (base + 120) * rise) / metres) - 32, width: 64, height: 64 };
  const drawn = drawTile(world, { ...area, dusk: false }), dark = drawTile(world, { ...area, dusk: true });
  assert.ok(drawn.cover.filter(Boolean).length > 100);
  assert.notDeepEqual(drawn.pixels, dark.pixels);
});

test('터널 앞의 땅은 3D가 판 높이와 같고 입구의 모형이 선다', async () => {
  const id = '-10_-3', file = name => readFile(new URL('./world-real/' + name + '.json', import.meta.url), 'utf8').then(JSON.parse), [tunnels, paving] = await Promise.all([file('tunnel-records'), file('tunnel-paving')]);
  const { data, world, elevation, shift: [dx, dz] } = await open(id, { records: async () => ({ tunnels: tunnels[id], paving: paving[id] }) }), { terrainAt, plain, approach } = tileGrounds(data);
  let deep = 0, at;
  for (const [west, north, east, south] of approach.boxes) for (let x = Math.ceil(west / 2) * 2; x <= Math.min(478, east); x += 2) for (let z = Math.ceil(north / 2) * 2; z <= Math.min(478, south); z += 2) {
    if (x < -478 || z < -478) continue;
    const cut = terrainAt(x, z) - plain(x, z);
    if (cut < deep) [deep, at] = [cut, [x, z]];
  }
  assert.ok(deep < -.3);
  const [x, z] = at, flat = await cityReader({ base, index, frame, seoul: true, fetcher: fileFetch })(id);
  assert.ok(Math.abs(world.ground(x + dx, z + dz) - flat.world.ground(x + dx, z + dz) - deep) < .01);
  assert.ok(elevation.heights.every(Number.isFinite));
  assert.ok(painted(world, [x + dx - 60, z + dz - terrainAt(x, z) * rise - 60, x + dx + 60, z + dz - terrainAt(x, z) * rise + 60]).length > 50);
});

test('모형의 화소는 모든 확대 단계에서 그림의 투영과 같은 자리에 놓인다', () => {
  const picture = solidPicture(), [a, b, c, d] = [[100, 20, 50], [130, 20, 50], [130, 20, 80], [100, 20, 80]];
  picture.triangle(a, b, c, [.5, .5, .5]);
  picture.triangle(a, c, d, [.5, .5, .5]);
  for (const metres of steps) {
    const left = Math.round(90 / metres), top = Math.round(30 / metres), laid = [];
    const sheet = { metres, dusk: false, project: (x, z, y) => [x / metres - left, (z - y * rise) / metres - top], put: (x, y) => laid.push([x, y]) };
    for (const page of picture.pages()) drawSolid(sheet, page);
    const [xs, ys] = [0, 1].map(axis => laid.map(spot => spot[axis])), [west, north] = sheet.project(100, 50, 20), [east, south] = sheet.project(130, 80, 20);
    for (const [found, wanted] of [[Math.min(...xs), west], [Math.min(...ys), north], [Math.max(...xs) + 1, east], [Math.max(...ys) + 1, south]]) assert.ok(Math.abs(found - wanted) <= 1.01, metres + ' ' + found + ' ' + wanted);
    // 한 줄도 비지 않는다.
    assert.equal(new Set(ys).size, Math.max(...ys) - Math.min(...ys) + 1);
  }
});

test('겹친 화소에는 보는 사람에게 가까운 면이 남고, 색의 번호는 한 바이트를 넘지 않는다', () => {
  const picture = solidPicture(), flat = y => [[0, y, y * rise], [9, y, y * rise], [0, y, 9.17 + y * rise]];
  picture.triangle(...flat(12), [.8, .1, .1]);
  picture.triangle(...flat(3), [.1, .1, .8]);
  assert.ok(picture.pages().every(({ at }) => at.every(y => Math.abs(y - 12) < 1e-3)));
  assert.ok(tableFor('day').length / 16 <= 256);
});
