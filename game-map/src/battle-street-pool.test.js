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
import { openShadowSight } from './battle/shadow-sight.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { busPaints } from './world-real/bus-model.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { streetBoxes } from './world-real/detail-range/boxes.js';
import { fixturePaint, glows } from './world-real/detail-range/look.js';
import { lampModel, signalModel } from './world-real/street-objects.js';
import { bench, cabinet, pole, subwayEntrance } from './world-real/street-fixtures.js';
import { pixelStep } from './world-real/thin-parts.js';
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
const { tankRoot } = await import(url('tank/hull'));
const { late } = await import(url('late'));

let cars;
function preparedCars() {
  if (!cars) {
    const transfer = [];
    cars = structuredClone(packCars(transfer), { transfer });
    assert.ok(transfer.every(buffer => buffer.byteLength === 0));
  }
  return cars;
}

/** `boxes` 는 먼 것을 그리는 상자 묶음이다. */
function prepare(t, batching, boxes) {
  const original = scene.children.slice();
  const before = [hooks.keep, hooks.avoid, hooks.planted];
  const lifetime = sceneLifetime();
  const world = { frame: { half: 480, at: x => x < 480 ? 'a' : 'b' }, mats: { detail: null }, boxes };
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
  assert.equal(hash.digest('hex'), 'b045881f4fad84920bcf0b88b665380eafb8ed0171717a76b4f0ab03a2cb531b');
});

test('준비 작업자가 전달한 자동차 12개와 버스 6개의 속성은 4바이트 정렬 압축 규약(Int8 normal·Uint8 color·Float32 paint·Float16 finish)으로 같다', () => {
  const hash = family => {
    const digest = createHash('sha256');
    for (const byWay of family) for (const shape of byWay) for (const [, bytes] of shape) digest.update(bytes);
    return digest.digest('hex');
  };
  const shapes = preparedCars();
  assert.equal(hash(shapes.slice(0, carKinds.indexOf('bus'))), 'd967a43b49661d20c01ab9647c2916077ac5bf1eb1518c394e21671395dd0ea4');
  assert.equal(hash(shapes.slice(carKinds.length)), 'bd412fbe4fa9583f957fd07fc3d84998632fe68416bbfb9490a574c49a171313');
});

test('시내버스는 눌리거나 터진 뒤에도 버스 길이를 유지하고 눌린 차체에 원래 칠이 남는다', t => {
  const { ready } = prepare(t, false);
  const bus = (x, paint) => ({ ...car(x), kind: 'bus', paint });
  const length = mesh => {
    mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox.getSize(new T.Vector3()).x;
  };
  const crushed = bus(10, busPaints[0]), flat = field.flattenCar(crushed, { mine: false });
  const burst = bus(20, busPaints[1]), burnt = field.flattenCar(burst, { burnt: true });
  assert.ok(length(flat) > 11.5 && flat.geometry.boundingBox.max.y < 1.8);
  assert.ok(Math.abs(length(burnt) - 11.6) < .1);
  assert.deepEqual(flat.userData.color, busPaints[0].toArray());
  assert.deepEqual(burnt.userData.color, [.028, .026, .025]);
  field.pressWreck(burnt, burst);
  assert.equal(burnt.visible, false);
  const pressed = drawnBy(ready, 'Crushed paint').find(mesh => mesh.position.x === burst.x);
  assert.equal(pressed.geometry, flat.geometry);
  assert.deepEqual(pressed.userData.color, [.028, .026, .025]);
  field.closeStreets({ id: 'a' });
  assert.equal(pressed.visible, false);
  field.openStreets({ id: 'a' });
  assert.equal(pressed.visible, true);
  for (let i = 0; i < 5; i++) field.flattenCar(bus(30 + i * 12, busPaints[1]), { mine: false });
  assert.equal(field.streetPoolCounts()['flat bus 1'].active, 4);
  field.restoreStreets();
  assert.equal(drawnBy(ready, 'Crushed paint').length, 0);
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

/** 먼 상자까지 그리는 거리. 카메라는 남쪽 160m 에서 (0, 3, 5)를 보고, `turn` 만큼 옆, 위로 돌고 기운다. */
function farStreet(t) {
  const boxes = streetBoxes('Impostor crushedCar', { room: 256 }), made = prepare(t, false, boxes), { mesh } = boxes, camera = new T.PerspectiveCamera(44, 2, .5, 9500);
  t.after(() => boxes.dispose());
  const aim = ([yaw, pitch = 0, roll = 0] = [0], [x, y, z] = [0, 0, 0], fov = 44) => {
    camera.position.set(x, 30 + y, 165 + z); camera.lookAt(x, 3 + y, 5 + z);
    camera.rotateY(yaw); camera.rotateX(pitch); camera.rotateZ(roll);
    camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  };
  const show = (scale = 1200) => { field.showStreets(camera, scale); boxes.send(); return mesh.count; };
  const rows = () => Array.from({ length: mesh.count }, (_, i) => Array.from(mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16)));
  /** 물건 하나의 상자들 가운데 여덟 귀퉁이가 화면의 한 면 밖에 함께 있지 않은 것이 있는가. */
  function inside(thing) {
    const { planes } = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return thing.some(row => {
      const place = new T.Matrix4().fromArray(row), corners = Array.from({ length: 8 }, (_, i) => new T.Vector3(i & 1 ? .5 : -.5, i & 2 ? .5 : -.5, i & 4 ? .5 : -.5).applyMatrix4(place));
      return planes.every(plane => corners.some(at => plane.distanceToPoint(at) >= 0));
    });
  }
  return { ...made, boxes, mesh, camera, aim, show, rows, inside };
}

test('먼 차의 상자는 카메라가 흔들리는 장마다 화면에 걸친 차의 것만 빠짐없이 보낸다', t => {
  const { mesh, aim, show, rows, inside } = farStreet(t), before = pixelStep.value;
  pixelStep.value = 0; t.after(() => { pixelStep.value = before; });
  for (let i = 0; i < 24; i++) field.flattenCar(car(i * 10 - 115), { mine: false });
  aim(); show();
  const all = rows(), things = Array.from({ length: 24 }, (_, i) => all.slice(i * 3, i * 3 + 3));
  assert.equal(all.length, 72, '처음에는 모두 화면에 든다');
  // 다시 고르는 한도(5m, 0.14라디안, 화각 2%) 안에서만 흔든다.
  let last = 24, left = 0, came = 0, still = 0;
  for (let i = 0; i < 221; i++) {
    aim([.12 * Math.sin(i * .7), .03 * Math.sin(i * .31), .05 * Math.sin(i * .53)], [2.5 * Math.sin(i * .43), .5 * Math.sin(i * .9), 2 * Math.sin(i * .37)], 44 * (1 + .01 * Math.sin(i * .61)));
    const { version } = mesh.instanceMatrix, count = show() / 3, wanted = things.filter(inside);
    assert.deepEqual(rows(), wanted.flat(), `${i}째 장`);
    if (count < last) left++; else if (count > last) came++;
    if (version === mesh.instanceMatrix.version) still++;
    last = count;
  }
  assert.ok(left > 10 && came > 10, `나감 ${left}, 들어옴 ${came}`);
  assert.ok(still > 0, '보낼 차가 그대로인 장에는 버퍼를 올리지 않는다');
  const { version } = mesh.instanceMatrix;
  for (let i = 0; i < 20; i++) { field.updateStreets(1 / 60); show(); }
  assert.equal(mesh.instanceMatrix.version, version, '멈춘 카메라에서는 다시 올리지 않는다');
});

/** 화면의 네 가장자리를 0.002라디안씩 넘나든다. 화각만 좁혔다 넓히기도 한다. */
function crossEdges({ aim, show, rows, inside }, name) {
  aim(); show();
  const thing = rows(), seen = new Set();
  assert.ok(thing.length > 0, name);
  const look = (...pose) => { aim(...pose); show(); const wanted = inside(thing); seen.add(wanted); assert.deepEqual(rows(), wanted ? thing : [], `${name} ${JSON.stringify(pose)}`); };
  for (const [axis, from, to] of [[0, .6, .76], [0, -.6, -.76], [1, .3, .46], [1, -.3, -.46]]) {
    seen.clear();
    for (let i = 0; i <= 160; i++) { const share = (i > 80 ? 160 - i : i) / 80, turn = [0, 0]; turn[axis] = from + (to - from) * share; look(turn); }
    assert.equal(seen.size, 2, `${name}: 가장자리를 넘지 않았다`);
  }
  seen.clear();
  for (let i = 0; i <= 80; i++) look([.6], [0, 0, 0], 44 - 12 * (1 - Math.abs(i / 40 - 1)));
  assert.equal(seen.size, 2, `${name}: 화각으로 가장자리를 넘지 않았다`);
}
test('눌린 차, 터진 차, 쓰러진 등과 시설은 저마다의 상자가 화면에 걸칠 때만 보낸다', t => {
  const street = farStreet(t), before = pixelStep.value;
  pixelStep.value = 0; t.after(() => { pixelStep.value = before; });
  for (const how of [{ mine: false }, { burnt: true }]) { field.flattenCar({ ...car(0), yaw: .6 }, how); crossEdges(street, JSON.stringify(how)); field.restoreStreets(); }
  for (const [name, geometry] of [['Street lamps', lampModel()], ['Signal light', signalModel()], ['Utility poles', pole(true)], ['Street boxes', cabinet()], ['Street boxes', bench()], ['Street boxes', subwayEntrance()]]) {
    const group = new T.Group();
    standing(group, name, geometry, 0);
    field.tiles.set('a', { id: 'a', offset: [0, 0], group, details: makeDetailRange(group, { kept: hooks.keep }) });
    field.knock(0, 0, 3); field.updateStreets(.3); field.updateStreets(1.5);
    crossEdges(street, name + ' ' + geometry.attributes.position.count);
    field.restoreStreets();
    street.aim();
    assert.equal(street.show(), 0, '치운 것은 보내지 않는다');
  }
});

test('가는 상자를 한 화소로 넓히는 만큼은 화면 밖이어도 보낸다', t => {
  const { aim, show } = farStreet(t), before = pixelStep.value, edge = () => { let turn = .6; for (; turn < .8; turn += .0002) { aim([turn]); if (!show()) break; } return turn; };
  t.after(() => { pixelStep.value = before; });
  field.flattenCar(car(0), { mine: false });
  pixelStep.value = 0;
  const bare = edge();
  pixelStep.value = 2 / 663;
  const wide = edge();
  assert.ok(wide > bare && wide - bare < .004, `${bare} ${wide}`);
});

test('점묘로 바뀌는 차, 닫힌 조각, 가린 차, 다시 쓰는 칸도 화면에 든 것만 보낸다', t => {
  const { mesh, camera, aim, show } = farStreet(t), away = [1.2], dithers = () => [...mesh.geometry.attributes.lodDither.array.slice(0, mesh.count)].map(value => +value.toFixed(3));
  t.after(() => drawBuildingCover(camera, new Float64Array(7), 0));
  field.flattenCar(car(0), { mine: false });
  aim(); assert.equal(show(), 3);
  // 그림이 작아지면 상자 셋이 둘로 바뀐다. 카메라를 6m 옮겨 다시 고르게 한다.
  aim([0], [0, 0, 6]); show(500); field.updateStreets(.1);
  assert.equal(show(500), 5);
  assert.deepEqual(dithers(), [1.4, 1.4, -1.4, -1.4, -1.4]);
  aim(away, [0, 0, 6]); assert.equal(show(500), 0, '점묘 중에도 화면 밖이면 보내지 않는다');
  aim([0], [0, 0, 6]); assert.equal(show(500), 5);
  field.updateStreets(.3);
  assert.equal(show(500), 2);
  assert.deepEqual(dithers(), [0, 0]);

  field.closeStreets({ id: 'a' }); assert.equal(show(500), 0);
  aim([.01], [0, 0, 6]); assert.equal(show(500), 0, '닫힌 조각의 차는 카메라가 돌아도 나타나지 않는다');
  field.openStreets({ id: 'a' }); assert.equal(show(500), 2);

  const wall = Float64Array.from([0, -90, 80, 90, 80, -60, 90]);
  drawBuildingCover(camera, wall, 7); show(500); field.updateStreets(.3);
  assert.equal(show(500), 0, '건물에 가렸다');
  drawBuildingCover(camera, wall, 0); assert.equal(show(500), 2, '드러나면 바로 보낸다');

  // 멀리 건너뛰면 점묘 없이 그 자리의 단계에서 시작한다.
  aim([0], [0, 0, -130]); assert.equal(show(), 0);
  aim(); assert.equal(show(), 3); assert.deepEqual(dithers(), [0, 0, 0]);

  // 끝 안이지만 화면 밖인 차 스물넷이 같은 칸까지 다시 쓴다.
  for (let i = 0; i < 24; i++) field.flattenCar(car(160 + i / 4), { mine: false });
  assert.equal(show(), 0);
  field.flattenCar(car(0), { mine: false }); assert.equal(show(), 3);
});

test('소수 자리에 기울어 선 물건도 멈춰 있으면 다시 올리지 않고, 움직인 장에만 올린다', t => {
  const { mesh, aim, show, rows } = farStreet(t), version = () => mesh.instanceMatrix.version;
  const lean = (x, more) => field.flattenCar({ ...car(x), y: 3.07, z: 5.3, yaw: .6, pitch: .03 }, more), first = lean(.1, { mine: false });
  lean(12.7, { burnt: true });
  const beyond = lean(170.3, { mine: false });
  assert.ok(first.quaternion.x !== 0 || first.quaternion.z !== 0);
  aim(); show();
  const sent = rows(), before = version(), rest = why => { for (let i = 0; i < 20; i++) { field.updateStreets(1 / 60); show(); } assert.equal(version(), before, why); assert.deepEqual(rows(), sent, why); };
  assert.equal(sent.length, 7, '눌린 차 셋, 터진 차 넷');
  rest('멈춤');
  aim([.02, .01]); rest('조금 돌았다');
  aim([0], [0, 0, 6]); rest('6m 물러나 다시 골라도 보낼 상자가 같다');
  beyond.position.x += .1; rest('화면 밖의 차만 움직였다');
  first.position.x += .1; first.rotateZ(.05); show();
  assert.equal(version(), before + 1);
  assert.notDeepEqual(rows().slice(0, 3), sent.slice(0, 3));
  assert.deepEqual(rows().slice(3), sent.slice(3));
  for (let i = 0; i < 20; i++) { field.updateStreets(1 / 60); show(); }
  assert.equal(version(), before + 1, '움직임이 끝나면 다시 멈춘다');
});

test('가린 차가 화면을 나간 사이 건물이 사라지면, 다시 들어온 장에 바로 보낸다', t => {
  const { camera, aim, show } = farStreet(t), wall = Float64Array.from([0, -90, 80, 90, 80, -60, 90]);
  t.after(() => drawBuildingCover(camera, wall, 0));
  // 게임의 차례대로 상자를 고른 뒤에 그 장의 가림을 그린다. 0.14라디안 안에서만 돌아 카메라 때문에 다시 고르지는 않는다.
  const frame = (yaw, size) => { aim([yaw]); field.updateStreets(.3); const count = show(); drawBuildingCover(camera, wall, size); return count; };
  field.flattenCar({ ...car(.1), yaw: .6 }, { mine: false });
  assert.equal(frame(.655, 0), 3);
  frame(.655, 7);
  assert.equal(frame(.655, 7), 0, '가렸다');
  assert.equal(frame(.74, 7), 0); assert.equal(frame(.74, 0), 0);
  assert.equal(frame(.655, 0), 3, '사라진 건물이 계속 가린다');
  // 화면 밖에 있는 동안 새로 가려지면, 들어온 뒤 점묘 시간이 지나 뺀다.
  frame(.74, 7); frame(.655, 7);
  assert.equal(frame(.655, 7), 0);
});

test('가까운 차는 화면 밖이어도 그림자를 던질 모형을 그대로 둔다', t => {
  const { aim, show } = farStreet(t), near = field.flattenCar({ ...car(0), z: 140 }, { mine: false });
  for (const yaw of [0, .1, 1.5, 3]) { aim([yaw]); assert.equal(show(), 0); assert.equal(near.visible, true); }
});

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

/** 전차 옆(z=0)에 나무를 심을 조각을 만든다. `places` 는 밑동의 x 와 수관 반지름이다. */
function grove(t, id, places) {
  const group = new T.Group();
  const kit = {
    models: skeletons.map(() => ({ wood: new T.BoxGeometry(), leaves: new T.BoxGeometry() })),
    barks: skeletons.map(() => new T.MeshStandardMaterial()), leaves: skeletons.map(() => new T.MeshStandardMaterial()), felled: new T.MeshStandardMaterial(),
  };
  const rows = places.map(([x, spread]) => ({ variant: 0, x, y: 0, z: 0, height: 8, spread, turn: 0, tint: '#102030' }));
  const tile = { id, offset: [0, 0], group, planting: makeTrees(group, { shadowMap: {} }, rows, kit) };
  t.after(() => tile.planting.dispose());
  return { tile, rows, felled: () => rows.map(row => Boolean(row.felled)) };
}
function parkAt(t, x, z) {
  Object.assign(tankRoot.position, { x, y: 0, z });
  t.after(() => { Object.assign(tankRoot.position, { x: 0, y: 0, z: 0 }); late.steeringPolicy.vL = late.steeringPolicy.vR = 0; });
}
/** 밑동이 차체 안, 수관만 닿음, 수관도 닿지 않음, 밑동이 먼 넓은 숲 나무. */
const beside = [[3, 2], [8.5, 3], [9.5, 3], [-15.5, 10]];

test('선 전차는 차체에 밑동이나 수관이 닿는 나무를 쓰러뜨리지 않고 빼고, 늦게 심은 조각에서도 뺀다', t => {
  prepare(t, true);
  parkAt(t, 0, 0);
  let shaded = 0;
  field.shade = () => { shaded++; };
  const first = grove(t, 'a', beside);
  field.tiles.set('a', first.tile);
  hooks.planted(first.tile);
  assert.deepEqual(first.felled(), [false, false, false, false], '투입 전에는 두어 둔다');
  field.enterStreets();
  assert.deepEqual(first.felled(), [true, true, false, true]);
  assert.equal(shaded, 3);
  field.updateStreets(1 / 60);
  assert.equal(field.streetPoolCounts().trees.active, 0, '쓰러지는 나무가 없다');
  assert.equal(dust.length, 0);

  const late_ = grove(t, 'b', beside);
  hooks.planted(late_.tile);
  assert.deepEqual(late_.felled(), [true, true, false, true]);
  // 같은 조각을 다시 열면 뺀 자리를 기억한다.
  field.leaveStreets();
  const again = grove(t, 'a', beside);
  hooks.planted(again.tile);
  assert.deepEqual(again.felled(), [true, true, false, true]);
  const after = grove(t, 'c', beside);
  hooks.planted(after.tile);
  field.standStreets();
  assert.deepEqual(after.felled(), [false, false, false, false], '탐색으로 나간 뒤에는 빼지 않는다');
});

test('전투 중에 전차를 옮기면 그 자리의 나무를 빼고, 달리면 수관 반지름의 0.75에 닿은 나무가 쓰러진다', t => {
  prepare(t, true);
  parkAt(t, 0, -200);
  field.shade = () => {};
  const moved = grove(t, 'a', beside);
  field.tiles.set('a', moved.tile);
  hooks.planted(moved.tile);
  field.enterStreets();
  assert.deepEqual(moved.felled(), [false, false, false, false]);
  tankRoot.position.z = 0;
  field.standStreets();
  assert.deepEqual(moved.felled(), [true, true, false, true]);

  // 차체 반폭 6.2m 에 수관 4m 의 0.75 를 더하면 9.2m 다.
  tankRoot.position.z = -200;
  const driven = grove(t, 'b', [[9, 4], [9.4, 4], [-13, 10]]);
  driven.tile.details = makeDetailRange(driven.tile.group, { kept: hooks.keep });
  field.tiles.set('b', driven.tile);
  hooks.planted(driven.tile);
  tankRoot.position.z = 0;
  late.steeringPolicy.vL = late.steeringPolicy.vR = 5;
  field.updateStreets(1 / 60);
  assert.deepEqual(driven.felled(), [true, false, true]);
  assert.equal(field.streetPoolCounts().trees.active, 2, '달리며 닿은 나무는 쓰러지는 움직임이 있다');
  field.restoreStreets();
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

test('부분 네모 그림자 다시 그리기와 같은 장에 멈춘 나무도 해 절두체 안에 있으면 남긴다', t => {
  const { ready, close } = prepare(t, false);
  const group = new T.Group();
  const kit = {
    models: skeletons.map(() => ({ wood: new T.BoxGeometry(), leaves: new T.BoxGeometry() })),
    barks: skeletons.map(() => new T.MeshStandardMaterial()), leaves: skeletons.map(() => new T.MeshStandardMaterial()), felled: new T.MeshStandardMaterial(),
  };
  const rows = [[0, 0], [60, 0], [600, 0]].map(([x, z]) => ({ variant: 0, x, y: 0, z, height: 8, spread: 3, turn: 0, tint: '#ffffff' }));
  const tile = { id: 'p', offset: [0, 0], group, details: { take: () => [] } };
  tile.planting = makeTrees(group, { shadowMap: {} }, rows, kit);
  hooks.planted(tile);
  field.tiles.set(tile.id, tile);
  const aheads = [], rested = [];
  field.shade = () => {};
  field.shadeTrees({
    ahead(cb) { aheads.push(cb); return () => {}; },
    rest(mesh) { rested.push(mesh); },
    clear() {},
  });
  field.knock(0, 0, 5); field.knock(60, 0, 5); field.knock(600, 0, 5);
  const eye = new T.PerspectiveCamera(44, 1.6, 1, 1000);
  eye.position.set(0, 40, 80); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
  const sun = new T.OrthographicCamera(-120, 120, 120, -120, 1, 1000);
  sun.position.set(0, 200, 0); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  const patch = new T.OrthographicCamera(-15, 15, 15, -15, 1, 1000);
  patch.position.set(0, 200, 0); patch.lookAt(0, 0, 0); patch.updateMatrixWorld();
  const sight = openShadowSight();
  sight.take(eye, sun, 2048);

  const [, settled] = ready.filter(m => m.geometry === kit.models[0].wood);
  for (let i = 0; i < 200 && !rested.length; i++) field.updateStreets(1 / 30);
  assert.ok(rested.length > 0);
  // 1) more=true 와 같은 장의 patch: patch 밖(60m)의 새로 멈춘 나무도 unclipped freshes 를 위해 남고, 해 밖(600m)만 빠진다.
  aheads[0](sight, false, patch);
  assert.equal(settled.count, 2);
  // 2) non-scissored 패스가 지난 뒤의 patch: 이미 멈춰 있던 60m 나무는 patch 밖이므로 빠지고 0m 만 남는다.
  aheads[0](sight, false, undefined);
  aheads[0](sight, false, patch);
  assert.equal(settled.count, 1);
  // 3) 전체 그림자 다시 그리기: 해 절두체 안의 두 그루가 모두 돌아온다.
  aheads[0](sight, true, undefined);
  assert.equal(settled.count, 2);

  close();
  tile.planting.dispose();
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
