import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { areaIndex } from './mapped/area-index.js';
import { cityFor } from './mapped/city.js';
import { readJson } from './mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from './mapped/load-tiles.js';
import { walkShapes } from './mapped/walk-lines.js';
import { makeCrowd, standingRing, walkSteps } from './world-real/walkers.js';

const options = { fetcher: async url => new Response(await readFile(new URL(url))) };
const base = new URL(cityFor(new URLSearchParams({ city: 'seoul' })).path || './', new URL('../public/', import.meta.url)).href;
const run = steps => { let made = steps.next(); while (!made.done) made = steps.next(); return made.value; };
const flat = () => 0, still = [0, 0], place = new THREE.Matrix4();
const at = (crowd, i) => crowd.mesh.getMatrixAt(i, place).elements;
const empty = () => ({ manifest: { bounds: [-480, -480, 480, 480] }, structures: { buildings: [] }, mobility: { roads: [], bikePaths: [] }, street: { roadSurfaces: [], crosswalks: [] } });
const above = (x, y, z, fov = 50) => { const camera = new THREE.PerspectiveCamera(fov, 1, .1, 2000); camera.position.set(x, y, z); camera.lookAt(x, 0, z); return camera; };

/** 한 줄로 놓인 보도 하나. */
function street(length) {
  const data = empty();
  data.street.roadSurfaces.push({ role: 'sidewalk', holes: [], ring: [[-length / 2, 5], [length / 2, 5], [length / 2, 9], [-length / 2, 9], [-length / 2, 5]] });
  data.street.roadSurfaces.push({ role: 'road_surface', holes: [], ring: [[-length / 2, -4], [length / 2, -4], [length / 2, 5], [-length / 2, 5], [-length / 2, -4]] });
  data.mobility.roads.push({ role: 'secondary', recorded: true, widthM: 9, centerlines: [[[-length / 2, .5], [length / 2, .5]]] });
  return data;
}

/** 비켜서기는 실제 구현을 쓰고 차와 건물 목록만 시험이 준다. */
const stubs = { 'enemies/assets': 'export const enemies = []', 'field/hook': 'export const field = { cellOf: () => [], gap: () => 9 }', 'tank/hull': 'export const tankRoot = { position: { x: 0, z: 0 } }' };
const stubbed = key => 'data:text/javascript,' + encodeURIComponent(stubs[key]);
const alias = registerHooks({ resolve(id, context, next) {
  const key = context.parentURL?.endsWith('/battle/street-avoid.js') && Object.keys(stubs).find(each => id.endsWith(each + '.js'));
  return key ? { shortCircuit: true, url: stubbed(key) } : next(id, context);
} });
const { streetAvoid } = await import('./battle/street-avoid.js').finally(() => alias.deregister());
const [{ enemies }, { field }, { tankRoot }] = await Promise.all(Object.keys(stubs).map(key => import(stubbed(key))));

const places = [['홍대', '-18_0'], ['강남역', '-9_7'], ['을지로', '-12_-1']];
async function openTile(id) {
  const index = await loadTileIndex(base, options), { bytes } = await loadTile(base, index, id, options);
  return tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([key, value]) => [key, readJson(value)])));
}

for (const [name, id] of places) test(`${name} 사람은 보도에만 서고 차도와 건물 안에 들지 않는다`, async () => {
  const data = await openTile(id), walks = run(walkSteps(data, flat, { streets: true })), crowd = makeCrowd(4000);
  assert.ok(walks.reduce((sum, { length }) => sum + length, 0) > 8000);
  crowd.add(id, still, walks, flat);
  const { foot, closed } = walkShapes(data), onFoot = areaIndex(foot), shut = areaIndex(closed), trunks = data.vegetation.trees.map(({ point }) => point);
  let seen = 0, off = 0, inTree = 0;
  for (const [x, z] of [[0, 0], [-300, -300], [300, -300], [-300, 300], [300, 300]]) for (let second = 0; second < 40; second += 4) {
    crowd.update(second, above(x, 100, z, 110));
    for (let i = 0; i < crowd.counts().drawn; i++) {
      const { 12: px, 14: pz } = at(crowd, i);
      seen++;
      if (shut(px, pz) || !onFoot(px, pz)) off++;
      if (trunks.some(([x, z]) => Math.hypot(x - px, z - pz) < .4)) inTree++;
    }
  }
  assert.ok(seen > 1000);
  // 0.5m 격자의 가장자리에서 한두 점이 이음매에 걸린다.
  assert.ok(off <= seen * .001, `${off} / ${seen}`);
  assert.ok(inTree <= seen * .001, `나무 ${inTree} / ${seen}`);
  crowd.dispose();
});

test('가까운 사람만 한 묶음으로 그린다', () => {
  const walks = run(walkSteps(street(900), flat, { streets: true })), crowd = makeCrowd(200), { mesh } = crowd;
  crowd.add('a', still, walks, flat);
  crowd.update(0, above(0, 40, 7));
  const { drawn, people, shapes } = crowd.counts();
  assert.ok(drawn > 0 && drawn < people / 4);
  for (let i = 0; i < drawn; i++) { const { 12: x, 14: z } = at(crowd, i); assert.ok(Math.hypot(x, 40, z - 7) < 180); }
  for (let i = 0; i < 200; i++) assert.equal(mesh.getVisibleAt(i), i < drawn);
  assert.equal(shapes.length, 8);
  // 먼 모형은 앞선 모형의 364개보다 많지 않다.
  assert.ok(shapes.slice(4).every(count => count <= 364));
  crowd.update(1, above(0, 400, 7));
  assert.equal(mesh.visible, false, '높이 뜬 카메라에서는 그리지 않는다');
  crowd.update(1, above(0, 40, 7));
  assert.equal(mesh.visible, true);
  crowd.remove('a');
  crowd.update(1, above(0, 40, 7));
  assert.equal(crowd.counts().drawn, 0);
  crowd.dispose();
});

test('25m 안에서만 촘촘한 모형을 쓰고 확대하면 그 거리를 늘린다', () => {
  const [walk] = run(walkSteps(street(40), flat, { streets: true })), crowd = makeCrowd(4), camera = above(0, 20, 7);
  walk.people = [{ start: walk.length / 2, speed: 0, wide: .1, seed: 1 }];
  crowd.add('a', still, [walk], flat);
  const shown = () => { crowd.update(0, camera); return crowd.counts().triangles; };
  const near = shown();
  camera.position.y = 40;
  const far = shown();
  assert.ok(near > far && far <= 364);
  camera.fov = 20; camera.updateProjectionMatrix();
  assert.equal(shown(), near);
  crowd.dispose();
});

test('보도에 선 나무와 거리 모형을 비켜 걷는다', () => {
  const data = street(200), model = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1);
  data.vegetation = { trees: Array.from({ length: 20 }, (_, i) => ({ point: [i * 8 - 76, 5.8] })) };
  model.setMatrixAt(0, new THREE.Matrix4().makeTranslation(40, 0, 8));
  model.userData.make = () => new THREE.BoxGeometry(6, 1, 4).translate(0, .5, 0);
  const { ring } = standingRing(model);
  assert.deepEqual(ring[0].map(Math.round), [37, 6]);
  const walks = run(walkSteps(data, flat, { streets: true, shut: [{ ring }] })), crowd = makeCrowd(200);
  crowd.add('a', still, walks, flat);
  assert.ok(walks.reduce((sum, { length }) => sum + length, 0) > 120, '나무가 있어도 길이 이어진다');
  for (let second = 0; second < 120; second++) {
    crowd.update(second, above(0, 100, 7));
    for (let i = 0; i < crowd.counts().drawn; i++) {
      const { 12: x, 14: z } = at(crowd, i);
      assert.ok(data.vegetation.trees.every(({ point }) => Math.hypot(point[0] - x, point[1] - z) > .5));
      assert.ok(x < 37 || x > 43 || z < 6);
    }
  }
  crowd.dispose();
  model.dispose();
});

test('길 끝에서 돌아설 때 자리와 방향이 끊기지 않는다', () => {
  const [walk] = run(walkSteps(street(40), flat, { streets: true })), crowd = makeCrowd(4);
  walk.people = [{ start: 0, speed: 1, wide: .6, seed: 1 }];
  crowd.add('a', still, [walk], flat);
  const camera = above(0, 60, 7);
  let last;
  for (let second = 0; second < walk.length * 2 + 3; second += .05) {
    crowd.update(second, camera);
    assert.equal(crowd.counts().drawn, 1);
    const array = at(crowd, 0), now = [array[12], array[14], Math.atan2(array[2], array[0])];
    if (last) {
      assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < .12);
      assert.ok(Math.abs(Math.sin((now[2] - last[2]) / 2)) < .1);
    }
    last = now;
  }
  crowd.dispose();
});

test('탱크가 오면 비켜서고, 비켜설 곳이 없으면 그리지 않는다', () => {
  const [walk] = run(walkSteps(street(40), flat, { streets: true })), crowd = makeCrowd(4), camera = above(0, 60, 7);
  walk.people = [{ start: 20, speed: 1, wide: .1, seed: 1 }];
  let out = [3, 20, 0];
  crowd.add('a', still, [walk], flat, (x, z, to) => { to[0] = out[0]; to[1] = out[1]; to[2] = out[2]; return true; });
  crowd.update(0, camera);
  assert.deepEqual(at(crowd, 0).slice(12, 15), [3, 0, 20]);
  out = [1e6, 0, 0];
  crowd.update(0, camera);
  assert.equal(crowd.counts().drawn, 0);
  crowd.dispose();
});

for (const [name, id] of places) test(`${name}에서 화면 밖의 길을 건너뛰어도 그리는 사람과 자리가 같다`, async t => {
  const data = await openTile(id), hill = (x, z) => 6 * Math.sin(x / 90) + 4 * Math.cos(z / 70), walks = run(walkSteps(data, hill, { streets: true }));
  const offset = [640, -1280], tile = { offset }, way = streetAvoid(), every = makeCrowd(4000), quick = makeCrowd(4000), camera = new THREE.PerspectiveCamera(50, 2.17, .1, 4000);
  const block = { over: false }, deck = { isDeck: true, state: 'ruined' };
  // 네 번에 한 번은 전차 서쪽을 건물이 막는다. 북쪽 띠는 끊긴 다리다.
  let walled = false;
  t.mock.method(field, 'cellOf', () => [block, deck]);
  t.mock.method(field, 'gap', (what, x, z) => what === block ? walled ? tankRoot.position.x - 14 - x : 9 : Math.abs(z - offset[1] + 60) - 5);
  let asked = 0;
  const avoid = (x, z, out) => {
    asked++;
    if (!way.cutOff(tile, x, z)) return way.avoid(tile, x, z, out);
    out[0] = 1e6; out[1] = out[2] = 0;
    return true;
  };
  every.add(id, offset, walks, hill, avoid);
  quick.add(id, offset, walks, hill, avoid, walk => way.stirs(tile, walk));
  const lines = walks.filter(({ length }) => length > 40), all = { every: 0, quick: 0 };
  let seen = 0, pushedIn = 0;
  for (let turn = 0; turn < 96; turn++) {
    // 길 한가운데에 선 전차 뒤에서 보며 돈다. 두 번에 한 번은 전차를 화면 왼쪽 바로 밖에 둔다. 적 넷은 한 줄로 서서 사람을 차례로 민다.
    const { points } = lines[turn * 7 % lines.length], middle = (points.length / 10 | 0) * 5, x = points[middle] + offset[0], z = points[middle + 2] + offset[1], angle = turn * Math.PI / 12, look = angle + (turn % 2 ? 1.05 : 0);
    walled = turn % 4 === 0;
    tankRoot.position.x = x; tankRoot.position.z = z;
    enemies.length = 0;
    if (turn % 3) for (let i = 1; i < 5; i++) enemies.push({ alive: true, kind: 'tank', root: { position: { x: x + Math.cos(angle * 1.7) * i * 11, z: z + Math.sin(angle * 1.7) * i * 11 } } });
    way.watch();
    camera.position.set(x - 16 * Math.cos(angle), points[middle + 1] + (turn % 5 ? 9 : 60), z - 16 * Math.sin(angle));
    camera.lookAt(camera.position.x + 46 * Math.cos(look), points[middle + 1], camera.position.z + 46 * Math.sin(look));
    for (const [key, crowd] of [['every', every], ['quick', quick]]) { asked = 0; crowd.update(turn * 1.7, camera); all[key] += asked; }
    const { drawn } = every.counts();
    assert.deepEqual(quick.counts(), every.counts());
    for (let i = 0; i < drawn; i++) {
      assert.deepEqual([...at(quick, i)], [...at(every, i)]);
      assert.equal(quick.mesh.getGeometryIdAt(i), every.mesh.getGeometryIdAt(i));
    }
    assert.deepEqual(quick.mesh._colorsTexture.image.data.subarray(0, drawn * 4), every.mesh._colorsTexture.image.data.subarray(0, drawn * 4));
    seen += drawn;
    way.reset(); quick.update(turn * 1.7, camera); every.update(turn * 1.7, camera);
    assert.deepEqual(quick.counts(), every.counts());
    pushedIn += Math.max(0, drawn - every.counts().drawn);
  }
  assert.ok(seen > 1000, `그린 사람 ${seen}`);
  assert.ok(pushedIn > 0, '화면 밖에서 밀려 들어온 사람이 없다');
  assert.ok(all.quick < all.every * .7, `물은 횟수 ${all.every} → ${all.quick}`);
  t.diagnostic(`그린 사람 ${seen}, 밀려 들어온 사람 ${pushedIn}, 비키기를 물은 횟수 ${all.every} → ${all.quick}`);
  enemies.length = 0;
  every.dispose(); quick.dispose();
});
