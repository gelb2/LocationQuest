// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import * as T from 'three';
import { carKinds, packCars } from './battle/arrival-cars.js';
import { crumple, ways } from './battle/flat-car.js';
import { hooks } from './battle/hooks.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { fixturePaint, glows } from './world-real/detail-range/look.js';
import { lampModel, signalModel } from './world-real/street-objects.js';
import { bench, cabinet, pole } from './world-real/street-fixtures.js';
import { skeletons } from './world-real/tree-model.js';
import { makeTrees, treeAssembly, treeRows } from './world-real/vegetation.js';
import { sceneLifetime } from './webgl-resources.js';

// 지도·묶음·차체 및 쓰러뜨리기 로직은 실제 구현을 쓰고 조작, 음향과 불꽃은 기록만 한다.
globalThis.location = { search: '?battle&seed=3' };
const { scene, batches } = await import('./battle/scene.js');
const stubs = new Map(Object.entries({
  'audio/index': 'export const audio = { playVehicleCrush() {}, playArmorRicochet() {} }',
  'effects/spawn': 'export const hits = [], dust = [], spawnImpactExplosion = p => hits.push(p.toArray()), spawnSprite = p => dust.push(p.pos.toArray())',
  'enemies/assets': 'export const enemies = []',
  'enemies/combat': 'export function spawnWreckDebris() {}',
  'field/hook': 'export const field = { tiles: new Map(), seeded: true, tick: 0, land: () => 0, add() {}, wreckDust() {}, cellOf: () => [] }',
  'late': 'export const late = { steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 }, camShake: 0 }',
  'tank/hull': 'export const tankRoot = { rotation: { y: 0 }, position: { x: 0, y: 0, z: 0 }, userData: {} }',
}));
const url = key => 'data:text/javascript,' + encodeURIComponent(stubs.get(key));
const alias = registerHooks({ resolve(id, ctx, next) {
  if (/\/battle\/(?:contact-shades|crushed-cars|fallen-fixtures|street[-\w]*)\.js$/.test(ctx.parentURL) && id.startsWith('../../../game-mode/src/')) {
    const key = id.slice('../../../game-mode/src/'.length, -3);
    if (stubs.has(key)) return { shortCircuit: true, url: url(key) };
  }
  return next(id, ctx);
} });
const [{ wireStreets }, { contactShades }] = await Promise.all([import('./battle/streets.js'), import('./battle/contact-shades.js')]).finally(() => alias.deregister());
delete globalThis.location;
const { field } = await import(url('field/hook'));
const { hits, dust } = await import(url('effects/spawn'));
const { enemies } = await import(url('enemies/assets'));

let cars;
function preparedCars() {
  if (!cars) {
    const transfer = [];
    cars = structuredClone(packCars(transfer), { transfer });
    assert.ok(transfer.every(buffer => buffer.byteLength === 0));
  }
  return cars;
}

function prepare(t, batching) {
  const original = scene.children.slice();
  const before = [hooks.keep, hooks.avoid, hooks.planted];
  const lifetime = sceneLifetime();
  const world = { frame: { half: 480, at: x => x < 480 ? 'a' : 'b' }, mats: { detail: null } };
  scene.batching = batching;
  hits.length = dust.length = 0;
  const forbidden = [];
  t.after(() => {
    for (const method of forbidden) method.mock.restore();
    lifetime.close();
    assert.deepEqual(scene.children.map(mesh => mesh.id), original.map(mesh => mesh.id));
    assert.deepEqual([hooks.keep, hooks.avoid, hooks.planted], before);
    assert.equal(field.knock, undefined);
    assert.equal(field.streetPoolCounts, undefined);
    assert.doesNotThrow(() => field.closeStreets({ id: 'a' }));
    field.tiles.clear(); enemies.length = 0; field.shade = () => {};
  });
  const { tracks } = wireStreets({}, world, preparedCars(), lifetime);
  const ready = scene.children.slice(original.length);
  for (const name of ['add', 'draw', 'remove']) forbidden.push(t.mock.method(scene, name, () => assert.fail('전투 중 장면 변경 ' + name)));
  const close = () => { for (const method of forbidden) method.mock.restore(); lifetime.close(); };
  return { ready, tracks, close };
}

/** 화면에 그리는 것과 그림자에만 그리는 것. 묶음은 그림자의 줄을 제 버퍼에 따로 둔다(battle/batch.js 의 `rubbleShade`). */
const drawnBy = (ready, name, shade = false) => ready.filter(mesh => mesh.visible && mesh.material.name === name && Boolean(mesh.userData.shadowOnly) === shade);
const countOf = meshes => meshes.reduce((sum, mesh) => sum + (mesh.isInstancedMesh ? mesh.count : 1), 0);
test('구긴 차체는 GPU에 올린 뒤 정점 배열을 하나도 쥐지 않고, 그 뒤에도 눌린 차를 놓는다', async t => {
  setFlagsFromString('--expose-gc');
  const collect = runInNewContext('gc'), transfer = [];
  const own = structuredClone(packCars(transfer), { transfer }), held = own.flat(2).map(([, array]) => new WeakRef(array)), kinds = own.length;
  assert.ok(held.length >= 48);
  const before = cars;
  cars = own;
  const { ready } = prepare(t, true);
  cars = before;
  own.length = 0;
  const flat = new Set(ready.map(mesh => mesh.geometry).filter(geometry => geometry.userData.pooled));
  assert.equal(flat.size, kinds * ways.length);
  for (const { attributes } of flat) for (const attribute of Object.values(attributes)) attribute.onUploadCallback();
  await new Promise(resolve => setImmediate(resolve));
  collect();
  assert.equal(held.filter(ref => ref.deref()).length, 0);
  const wreck = field.flattenCar(car(4), { mine: false });
  assert.ok(wreck.visible && flat.has(wreck.geometry) && wreck.geometry.boundingSphere.radius > 1);
});

const car = x => ({ x, y: 3, z: 5, yaw: 0, pitch: 0, kind: 'sedan', color: 1 });
test('입력 모형을 바꾸지 않고 기존 12개 차량 파괴 결과의 정점, 법선, 색과 마감이 동일하다', () => {
  const hash = createHash('sha256');
  const mesh = new T.BoxGeometry(.12, .22, .43).translate(.21, .37, -.1);
  mesh.setAttribute('color', new T.BufferAttribute(new Float32Array(mesh.attributes.position.count * 3).fill(.42), 3));
  for (const source of [mesh, mesh.toNonIndexed()]) {
    const initial = source.attributes.position.array.slice();
    for (const turned of [true, false]) for (const way of ways) {
      const result = crumple(source, way, { turned, edge: .55, seed: 55 });
      for (const attribute of Object.values(result.attributes)) hash.update(attribute.array);
    }
    assert.deepEqual(source.attributes.position.array, initial);
  }
  assert.equal(hash.digest('hex'), '0cfa6f9a8dee7face9382716effe10a825b61a56c9e9ece25d6a67655097be70');
});

test('준비 작업자가 전달한 자동차 12개와 버스 6개의 속성은 변경 전과 같다', () => {
  const hash = family => {
    const digest = createHash('sha256');
    for (const byWay of family) for (const shape of byWay) for (const [, bytes] of shape) digest.update(bytes);
    return digest.digest('hex');
  };
  const shapes = preparedCars();
  assert.equal(hash(shapes.slice(0, carKinds.length)), 'f68a7c9c961c39079827667d06a9fa9428547c5425bfc0e607b89fe2b4b9e186');
  assert.equal(hash(shapes.slice(carKinds.length)), '08efe205010507796c425198f3cb63b367a84b0ae5beb8c6d62882d2ad3a0274');
});

for (const batching of [true, false]) test('차체가 가득 차면 첫 칸부터 재사용하고 잘못된 반납을 막는다 ' + (batching ? '묶음' : 'parts=1'), t => {
  const { ready, close } = prepare(t, batching);
  const random = t.mock.method(Math, 'random', () => .5);
  const root = field.flattenCar(car(0), { burnt: true });
  assert.equal(random.mock.callCount(), 6); // UUID 4, 기울기 2
  random.mock.restore();
  assert.equal(root.visible, true);
  assert.equal(batches.has(root), batching);
  for (let i = 1; i < 16; ++i) field.flattenCar(car(i), { burnt: true });
  field.closeStreets({ id: 'a' });
  assert.equal(root.visible, false);
  const next = field.flattenCar(car(520), { burnt: true });
  assert.equal(next, root);
  field.openStreets({ id: 'a' });
  field.closeStreets({ id: 'a' });
  assert.equal(root.visible, true);
  field.pressWreck(root, car(0));
  assert.equal(root.visible, true);
  field.pressWreck(root, car(520));
  assert.equal(root.visible, false);
  assert.deepEqual(field.streetPoolCounts()['moving sedan'], { active: 15, size: 16, peak: 16, acquire: 17, overflow: 1, release: 2 });
  for (let i = 0; i < 24; i++) field.flattenCar(car(i), { mine: false });
  assert.equal(field.streetPoolCounts()['flat sedan 1'].overflow, 1);
  assert.deepEqual(hits[0], [0, 3.9, 5]);
  assert.deepEqual(hits[16], [520, 3.9, 5]);
  batches.sync();
  assert.equal(countOf(drawnBy(ready, 'Crushed paint')), 24);
  assert.equal(countOf(drawnBy(ready, 'Crushed paint', true)), batching ? 24 : 0, '묶음의 그림자도 차마다 하나다');
  field.restoreStreets();
  assert.ok(Object.values(field.streetPoolCounts()).every(s => !s.active && s.release === s.acquire));
  batches.sync();
  assert.ok(ready.every(m => !m.visible));
  const reclaimed = field.flattenCar(car(7), { burnt: true });
  let releases = 0;
  reclaimed.geometry.addEventListener('dispose', () => releases++);
  close(); close();
  assert.equal(releases, 1);
  assert.equal(batches.has(reclaimed), false);
});

/** 남쪽 60m 위에서 (x, z)를 보는 전투 카메라. `near` 는 절반 거리에서 본다. */
function eyeAt(x, z, near = 1) {
  const camera = new T.PerspectiveCamera(44, 2, .5, 9500);
  camera.position.set(x, 30 * near, z + 60 * near);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  return camera;
}
function standing(group, name, geometry, x, size = 1, material = new T.MeshStandardMaterial({ name })) {
  const mesh = new T.InstancedMesh(geometry, material, size);
  mesh.name = name;
  const matrix = new T.Matrix4();
  for (let i = 0; i < size; i++) mesh.setMatrixAt(i, matrix.makeTranslation(x + i / 5, 0, 0));
  group.add(mesh);
  return mesh;
}

test('실제 거리 충돌 판정으로 시설과 나무를 쓰러뜨리고 재진입·복구한다', t => {
  const { ready, close } = prepare(t, true);
  const group = new T.Group();
  const kit = {
    models: skeletons.map(() => ({ wood: new T.BoxGeometry(), leaves: new T.BoxGeometry() })),
    barks: skeletons.map(() => new T.MeshStandardMaterial()), leaves: skeletons.map(() => new T.MeshStandardMaterial()), felled: new T.MeshStandardMaterial(),
  };
  const rows = Array.from({ length: 481 }, (_, i) => ({
    variant: i % skeletons.length, x: i / 500, y: 0, z: 1, height: 3, spread: 2, turn: 0, tint: i % 2 ? '#aABBcc' : '#102030',
  }));
  const tile = { id: 'a', offset: [0, 0], group };
  const renderer = { shadowMap: {} };
  tile.planting = makeTrees(group, renderer, rows, kit);
  hooks.planted(tile);
  let kitRelease = 0;
  kit.models[0].wood.addEventListener('dispose', () => kitRelease++);
  const paint = fixturePaint('Street lamps');
  standing(group, 'Street lamps', lampModel(), 0, 1, paint);
  paint.userData.light(.81);
  standing(group, 'Signal light', signalModel(), 2, 1, paint);
  standing(group, 'Utility poles', pole(false), -1);
  standing(group, 'Street boxes', bench(), 1);
  standing(group, 'Street boxes', cabinet(), 3, 33);
  const parking = standing(group, 'Car paint', new T.BoxGeometry(), 1, 2);
  parking.userData.look = 'sedan';
  parking.setColorAt(0, new T.Color(1, 0, 0)); parking.setColorAt(1, new T.Color(0, 1, 0));
  const coach = standing(group, 'Coach', new T.BoxGeometry(), -3);
  coach.userData.look = '#1d4f91';
  coach.material.userData.dusk = { value: .27 };
  tile.details = makeDetailRange(group, { kept: hooks.keep });
  field.tiles.set(tile.id, tile);
  let shaded = 0;
  field.shade = () => { shaded++; };
  field.knock(0, 0, 11, true);
  field.updateStreets(.3);
  batches.sync();
  field.showTrees(eyeAt(0, 0, .5));
  assert.ok(rows.every(row => row.felled));
  const counts = field.streetPoolCounts();
  assert.equal(counts.trees.active, 480);
  assert.equal(counts.trees.overflow, 1);
  assert.equal(counts.buffers.active, 0);
  assert.deepEqual(Object.entries(counts).filter(([key]) => key.startsWith('Street boxes')).map(([, c]) => c.active).sort((a, b) => a - b), [0, 0, 1, 32]);
  assert.equal(counts['flat sedan 1'].active, 2);
  assert.equal(counts['flat coach #1d4f91 0'].active, 1);
  assert.equal(ready.find(m => m.material.name === 'Crushed coach' && m.visible).material.userData.dusk.value, .27);
  const drawnLamp = () => { const { material } = ready.find(m => m.material.name === 'Fallen lamps' && m.visible), shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }; material.onBeforeCompile(shader); return shader.uniforms.boxLights.value[glows.lamp].r; };
  const full = drawnLamp() / .81;
  assert.ok(full > 0);
  paint.userData.light(.2);
  assert.ok(Math.abs(drawnLamp() - full * .2) < 1e-6, '쓰러진 가로등이 시각을 따르지 않는다');
  const [cars] = drawnBy(ready, 'Crushed paint');
  assert.deepEqual(Array.from(cars.instanceColor.array.slice(0, 6)), [1, 0, 0, 0, 1, 0]);
  assert.equal(ready.find(m => m.name === 'Felled tree trunks').count, 80);
  const leaves = ready.find(m => m.name === 'Felled tree crowns');
  assert.deepEqual(Array.from(leaves.instanceColor.array.slice(0, 3)), Array.from(Float32Array.from(new T.Color('#102030').toArray())));
  field.updateStreets(1.5);
  assert.equal(field.streetPoolCounts().falling.active, 0);
  assert.ok(dust.length > 480 * 4 && dust.every(p => p.every(Number.isFinite)));
  assert.ok(shaded > 0 && !renderer.shadowMap.needsUpdate, '쓰러진 자리만 지우고 지도를 통째로 다시 그리지 않는다');
  const copy = new T.Group();
  standing(copy, 'Street boxes', cabinet(), 3);
  tile.details = makeDetailRange(copy, { kept: hooks.keep });
  field.joinStreets(tile, copy);
  assert.equal(tile.details.take(() => true).length, 0);
  assert.deepEqual([...field.restoreStreets()], [tile.id]);
  batches.sync();
  assert.ok(ready.every(m => !m.visible));
  assert.ok(Object.values(field.streetPoolCounts()).every(s => !s.active && s.release === s.acquire));
  close();
  assert.equal(kitRelease, 0);
  tile.planting.dispose();
});

test('쓰러진 나무는 화면에 드는 것만 그리고, 멈춘 뒤에는 그림자를 한 번만 맡긴다', t => {
  const { ready, close } = prepare(t, false);
  const group = new T.Group();
  const kit = {
    models: skeletons.map(() => ({ wood: new T.BoxGeometry(), leaves: new T.BoxGeometry() })),
    barks: skeletons.map(() => new T.MeshStandardMaterial()), leaves: skeletons.map(() => new T.MeshStandardMaterial()), felled: new T.MeshStandardMaterial(),
  };
  // 한 종류로 앞쪽에 셋, 400m 옆에 둘.
  const rows = [[0, 0], [2, 0], [4, 0], [400, 0], [402, 0]].map(([x, z]) => ({ variant: 0, x, y: 0, z, height: 8, spread: 3, turn: 0, tint: '#ffffff' }));
  const details = { take: () => [] }, tile = { id: 'a', offset: [0, 0], group, details };
  tile.planting = makeTrees(group, { shadowMap: {} }, rows, kit);
  hooks.planted(tile);
  field.tiles.set(tile.id, tile);
  const rested = [], cleared = [], stood = [];
  field.shade = box => stood.push(box.slice());
  field.shadeTrees({ rest: mesh => rested.push(mesh), clear: box => cleared.push(box?.slice()) });
  field.knock(0, 0, 10); field.knock(400, 0, 10);
  field.updateStreets(.05);
  const [swinging, settled] = ready.filter(m => m.geometry === kit.models[0].wood), trunk = ready.find(m => m.name === 'Felled tree trunks'), view = ready.find(m => m.name === 'Impostor felledTree');
  assert.deepEqual([swinging.count, settled.count, rested.length], [5, 0, 0]);
  assert.deepEqual(stood.map(([w, , , e]) => (w + e) / 2), [0, 2, 4, 400, 402], '서 있던 자리의 그림자를 한 그루씩 지운다');
  field.showTrees(eyeAt(0, 0, .5));
  assert.deepEqual([trunk.count, view.count], [3, 0], '가까운 나무는 모형이다');
  assert.equal(trunk.castShadow || view.castShadow, false);
  // 단계는 0.25초 동안 점묘로 바뀐다.
  const settle = (...at) => { for (let i = 0; i < 3; i++) { field.updateStreets(.15); field.showTrees(eyeAt(...at)); } return [trunk.count, view.count]; };
  assert.deepEqual(settle(400, 0, .5), [2, 0]);
  assert.deepEqual(settle(0, 0), [0, 3], '67m 밖의 나무는 임포스터다');
  // 탐색으로 나갈 때는 쓰러지던 나무가 마저 눕고, 카메라 밖의 것까지 모두 남는다.
  field.leaveStreets(); field.showTrees();
  assert.deepEqual([swinging.visible, settled.count, trunk.count, view.count], [false, 5, 5, 5]);
  for (let i = 0; i < 200; i++) field.updateStreets(1 / 30);
  assert.deepEqual([swinging.visible, settled.count], [false, 5]);
  assert.ok(rested.length >= 2 && rested.every(mesh => mesh.layers.mask === settled.layers.mask));
  // 멈춘 뒤에는 그림자도, 같은 자리에서 본 그림도 다시 올리지 않는다.
  const before = rested.length; field.showTrees(eyeAt(0, 0));
  const version = view.instanceMatrix.version;
  for (let i = 0; i < 20; i++) { field.updateStreets(1 / 30); field.showTrees(eyeAt(0, 0)); }
  assert.equal(rested.length, before);
  assert.equal(view.instanceMatrix.version, version);
  // 같은 종류가 96그루를 넘으면 오래된 나무가 빠지므로 그 나무의 자리를 지도 그림자에서 지운다.
  assert.equal(cleared.length, 0);
  const more = Array.from({ length: 96 }, (_, i) => ({ variant: 0, x: i / 20, y: 0, z: 200, height: 8, spread: 3, turn: 0, tint: '#ffffff' }));
  const second = { id: 'b', offset: [0, 0], group: new T.Group(), details };
  second.planting = makeTrees(second.group, { shadowMap: {} }, more, kit);
  field.tiles.set(second.id, second);
  field.knock(0, 200, 20); field.updateStreets(.05);
  assert.equal(cleared.length, 5);
  assert.ok(cleared.every(([w, , n, e, , s]) => e - w < 24 && s - n < 24 && n < 12), '빠진 나무마다 제 상자를 지운다');
  assert.deepEqual([settled.count, swinging.count], [0, 96]);
  field.restoreStreets(); field.showTrees(eyeAt(0, 0));
  assert.ok([trunk, view, swinging, settled].every(m => !m.visible));
  close();
  tile.planting.dispose(); second.planting.dispose();
});

test('고정 등록된 비활성 적은 접촉 그림자와 보행자 회피에서 빠진다', t => {
  const ctx = { fillRect() {}, beginPath() {}, roundRect() {}, fill() {} };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.document; });
  const { tracks, close } = prepare(t, false);
  field.height = () => 0;
  const shade = contactShades();
  const root = { parent: scene, position: { x: 200, y: 0, z: 2 }, rotation: { y: 0 }, visible: false };
  enemies.push({ root, alive: true, kind: 'tank' });
  assert.equal(hooks.avoid, undefined, '투입하기 전에 피할 자리를 끼웠다');
  field.enterStreets();
  field.updateStreets(1 / 60);
  shade.update(tracks);
  assert.equal(shade.mesh.count, tracks.length + 1);
  assert.equal(hooks.avoid({ offset: [0, 0] }, 200, 2), undefined);
  root.visible = true;
  field.updateStreets(1 / 60);
  shade.update(tracks);
  assert.equal(shade.mesh.count, tracks.length + 2);
  assert.ok(hooks.avoid({ offset: [0, 0] }, 200, 2));
  field.leaveStreets();
  assert.equal(hooks.avoid, undefined, '탐색의 사람이 보이지 않는 전차를 피한다');
  const { cellOf, gap } = field, tile = { offset: [10, 0] }, deck = { isDeck: true, state: 'ruined' };
  field.cellOf = () => [deck]; field.gap = (_, x) => Math.abs(x - 210);
  assert.deepEqual([hooks.cutOff(tile, 200, 0), hooks.cutOff(tile, 205, 0)], [true, false], '탐색의 사람이 끊긴 다리 위를 걷는다');
  deck.state = 'intact';
  assert.equal(hooks.cutOff(tile, 200, 0), false);
  Object.assign(field, { cellOf, gap });
  close();
  shade.mesh.geometry.dispose(); shade.mesh.material.alphaMap.dispose(); shade.mesh.material.dispose(); shade.mesh.dispose();
});

test('부딪친 육교 난간의 삼각형과 전선만 한 번 누르고, 다음 충돌에 나머지를 처리한다', t => {
  const { close } = prepare(t, true);
  const group = new T.Group(), geometry = new T.BufferGeometry();
  const position = new T.Float32BufferAttribute([0, 1, 0, .2, 1, 0, .1, 1, .2, 3, 1, 0, 3.2, 1, 0, 3.1, 1, .2], 3);
  geometry.setAttribute('position', position);
  const fence = new T.Mesh(geometry, new T.MeshStandardMaterial());
  fence.name = 'Viaduct rails';
  group.add(fence);
  const wire = new T.BufferGeometry();
  wire.setAttribute('position', position.clone());
  wire.userData.runs = [{ start: 0, count: 3, ends: [[0, 0]] }, { start: 3, count: 3, ends: [[3, 0]] }];
  group.add(new T.Mesh(wire, fence.material));
  const details = makeDetailRange(group, { kept: hooks.keep });
  field.tiles.set('a', { id: 'a', offset: [0, 0], group, details, roadAt: () => 0 });
  field.knock(0, 0, 1);
  assert.equal(position.getY(0), Math.fround(.11));
  assert.equal(position.getY(3), 1);
  assert.equal(wire.attributes.position.getY(0), 0);
  assert.equal(wire.attributes.position.getY(3), 1);
  field.knock(0, 0, 4);
  assert.equal(position.getY(0), Math.fround(.11));
  assert.equal(position.getY(3), Math.fround(.11));
  assert.equal(wire.attributes.position.getY(3), 0);
  close();
});

test('다리 위의 전차는 상판에 선 것만, 다리 밑의 전차는 땅에 선 것만 쓰러뜨린다', t => {
  const { close } = prepare(t, true), group = new T.Group(), geometry = new T.BufferGeometry();
  // 같은 자리의 땅(1m)과 상판(12m) 위에 선 난간 삼각형 하나씩.
  const position = new T.Float32BufferAttribute([0, 1, 0, .2, 1, 0, .1, 1, .2, 0, 13, 0, .2, 13, 0, .1, 13, .2], 3);
  geometry.setAttribute('position', position);
  const fence = new T.Mesh(geometry, new T.MeshStandardMaterial());
  fence.name = 'Viaduct rails';
  group.add(fence);
  const posts = [0, 12].map(y => { const mesh = standing(group, 'Street lamps', lampModel(), 0); mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, y, 0)); return mesh; });
  const details = makeDetailRange(group, { kept: hooks.keep }), tile = { id: 'a', offset: [0, 0], group, details, roadAt: () => 0 };
  field.tiles.set('a', tile);
  const left = () => { const found = []; details.take((a, b, mesh, matrices, i) => { if (posts.includes(mesh)) found.push(matrices[i + 13]); return false; }, [0, 0, 9], () => {}); return found; };
  assert.deepEqual(left(), [0, 12]);
  const near = (a, b) => Math.hypot(a, b) < 2;
  field.knock(0, 0, 2, true, near, true, 12, 3);
  assert.deepEqual(left(), [0]);
  assert.deepEqual([position.getY(0), position.getY(3)], [1, Math.fround(12.11)]);
  field.knock(0, 0, 2, true, near, true, 0, 3);
  assert.deepEqual(left(), []);
  assert.deepEqual([position.getY(0), position.getY(3)], [Math.fround(.11), Math.fround(12.11)]);
  close();
});

test('준비 도중 취소돼도 등록한 항목과 해당 도형만 정리한다', t => {
  const original = scene.children.slice(), add = scene.add;
  const lifetime = sceneLifetime();
  scene.batching = true;
  let partial, releases = 0;
  const interrupted = t.mock.method(scene, 'add', function(mesh) {
    add.call(this, mesh);
    partial = mesh;
    mesh.geometry.addEventListener('dispose', () => releases++);
    throw new Error('준비 취소');
  });
  try { assert.throws(() => wireStreets({}, { mats: {} }, preparedCars(), lifetime), /준비 취소/); }
  finally { interrupted.mock.restore(); lifetime.close(); }
  assert.equal(releases, 1);
  assert.equal(batches.has(partial), false);
  assert.deepEqual(scene.children.map(m => m.id), original.map(m => m.id));
});

test('봉림교처럼 전투보다 먼저 열린 조각의 정점 배열을 놓은 뒤에도 원형을 정확히 고른다', t => {
  const group = new T.Group();
  const boxes = [standing(group, 'Street boxes', cabinet(), 0), standing(group, 'Street boxes', bench(), 4)];
  const lamp = standing(group, 'Street lamps', lampModel(), 6);
  const details = makeDetailRange(group, { kept: hooks.keep });
  for (const mesh of [...boxes, lamp]) mesh.geometry.attributes.position.array = null;
  const { ready, close } = prepare(t, true);
  field.tiles.set('-18_8', { id: '-18_8', offset: [0, 0], group, details });
  field.knock(0, 0, 1);
  batches.sync();
  const drawn = () => { const front = drawnBy(ready, 'Fallen fixtures'); assert.deepEqual(drawnBy(ready, 'Fallen fixtures', true).map(({ geometry }) => geometry), front.map(({ geometry }) => geometry), '그림자도 같은 원형이다'); return front; };
  assert.equal(drawn().length, 1);
  assert.equal(drawn()[0].geometry.attributes.position.getX(0), Math.fround(.475));
  field.knock(5, 0, 2);
  batches.sync();
  assert.equal(drawn().length, 2);
  assert.ok(drawn().some(m => m.geometry.attributes.position.getX(0) === Math.fround(.85)));
  assert.equal(countOf(drawnBy(ready, 'Fallen lamps')), 1);
  for (const mesh of [...boxes, lamp]) assert.equal(mesh.geometry.attributes.position.array, null);
  close();
});

test('가로수 배치에 가지 벡터를 만들지 않고 기존 좌표·높이·폭·회전·품종·색을 유지한다', () => {
  const names = ['은행나무', '칠엽수', '소나무', '왕벚나무', '당단풍', '신갈나무', 'TRE001', undefined];
  const tints = ['#ffffff', '#f2f2ea', '#e6eadf', '#f7f3e7', '#dfe0d6'];
  const trees = Array.from({ length: 1043 }, (_, i) => ({
    id: 'street-' + i, point: [-100 + i / 3, 104 - i / 4], baseY: i % 6 ? i * .1 : undefined,
    speciesCode: names[i % names.length],
  }));
  const expected = trees.map(tree => {
    const { base: { x, y, z }, spread, height, turn, variant, seed } = treeAssembly(tree);
    return { x, y, z, spread, height, turn, variant, tint: tints[seed % tints.length] };
  });
  const clone = T.Vector3.prototype.clone;
  let actual, clones = 0;
  T.Vector3.prototype.clone = function() { clones++; return clone.call(this); };
  try { actual = treeRows(trees, [], () => 1); }
  finally { T.Vector3.prototype.clone = clone; }
  assert.deepEqual(actual, expected);
  assert.equal(clones, 0);
});

test('호위전차는 발밑의 승용차와 버스를 뭉개고, 옆의 차와 우리 화면은 그대로 둔다', async t => {
  const { late } = await import(url('late'));
  const { close } = prepare(t, true), group = new T.Group();
  for (const [name, x, look] of [['Car paint', 100, 'sedan'], ['Car paint', 104, 'sedan'], ['Coach', 160, '#1d4f91']]) {
    const mesh = standing(group, name, new T.BoxGeometry(), x);
    mesh.userData.look = look;
    if (name === 'Coach') mesh.material.userData.dusk = { value: 0 }; else mesh.setColorAt(0, new T.Color(1, 0, 0));
  }
  field.tiles.set('a', { id: 'a', offset: [0, 0], group, details: makeDetailRange(group, { kept: hooks.keep }) });
  const at = (x, speed) => ({ live: true, speed, root: { position: { x, y: 0, z: 0 }, rotation: { y: 0 } } });
  const units = [at(100, 0), at(160, 5), { live: false }, { live: false }];
  field.squad = { units };
  t.after(() => { field.squad = undefined; field.tick = 0; });
  late.camShake = 0;
  const flat = () => Object.entries(field.streetPoolCounts()).filter(([key]) => key.startsWith('flat ')).reduce((sum, [, c]) => sum + c.active, 0);
  field.enterStreets();
  const steps = n => { for (let i = 0; i < n; i++) { field.tick++; field.updateStreets(1 / 60); } };
  steps(8);
  assert.equal(flat(), 1, '선 호위전차는 뭉개지 않고 달리는 것만 버스를 뭉갠다');
  units[0].speed = 5;
  steps(8);
  assert.equal(flat(), 2, '4m 옆의 차는 그대로다');
  assert.equal(late.camShake, 0);
  assert.ok(hooks.avoid({ offset: [0, 0] }, 100, 0), '보행자는 호위전차를 피한다');
  close();
});
