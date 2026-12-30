// 정본: [탐색과 전투를 오갈 때](../../design/BATTLE-CANON.md#탐색과-전투를-오갈-때)
// 한쪽 모드의 준비와 상태가 다른 쪽 화면에 남지 않는지 본다. 넘겨주는 코드는 실제 것을 쓴다.
import * as rule from './world-real/camera/explore-zoom.js';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { adTruck, movingAds } from './ads/trucks.js';
import { makeBatches } from './battle/batch.js';
import { litTwin } from './battle/merge.js';
import { wake } from './mapped/one-mode.js';
import { mappedCamera } from './world-real/camera.js';
import { frameBudget } from './world-real/frame-budget.js';
import { mappedLighting } from './world-real/lighting.js';
import { streetBoxes } from './world-real/detail-range/boxes.js';
import { measurePixels, pixelStep } from './world-real/thin-parts.js';
import { busName, trafficSteps, truckName } from './world-real/traffic.js';

const stubs = new Map(Object.entries({
  '../../../game-mode/src/enemies/assets.js': 'export const enemies = []',
  '../../../game-mode/src/field/hook.js': 'export const field = {}',
  '../../../game-mode/src/tank/hull.js': 'export const tankRoot = { position: { x: 1e5, y: 0, z: 1e5 }, rotation: { y: 0 } }',
  './hooks.js': 'export const hooks = { lostCars: new Map() }',
  './ground.js': 'export const clearedKey = () => 0',
}));
const url = id => 'data:text/javascript,' + encodeURIComponent(stubs.get(id));
const alias = registerHooks({ resolve(id, context, next) {
  return /\/battle\/driver[\w-]*\.js$/.test(context.parentURL) && stubs.has(id) ? { shortCircuit: true, url: url(id) } : next(id, context);
} });
const { wireDrivers } = await import('./battle/drivers.js').finally(() => alias.deregister());
const { field } = await import(url('../../../game-mode/src/field/hook.js'));
const { hooks } = await import(url('./hooks.js'));
const { tankRoot } = await import(url('../../../game-mode/src/tank/hull.js'));

/** 곧은 도로의 교통. 버스 시험은 평행한 큰길을 함께 연다. */
function street(t, { buses = false } = {}) {
  const paint = new Proxy({}, { get: (_, key) => key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => paint }) };
  t.after(() => { delete globalThis.document; });
  Object.assign(field, { seeded: false, seed: 1, tick: 0, clock: 0, cellOf: () => [], near: () => [], ready2: () => true, water: () => 0, deckAt: () => 0, height: () => 0, under: () => false });
  tankRoot.position.x = tankRoot.position.z = 1e5;
  wireDrivers();
  const edge = buses ? 480 : 240;
  const road = (role, z) => ({ id: role, role, widthM: 12, centerlines: [[[-edge, z], [0, z], [edge, z]]] });
  const roads = [road('secondary', 0)];
  if (buses) roads.push(road('primary', 40));
  const data = { manifest: { bounds: [-edge, -edge, edge, edge], tile: [0, 0] }, street: { fences: [] },
    surface: { water: [] }, mobility: { bridges: [], roads } };
  const tile = { id: 'a', offset: [0, 0], data }, group = new T.Group(), steps = trafficSteps(group, data, Object.assign(() => 0, { levels: () => [0] }), { meet: made => { tile.traffic = made; }, drive: seconds => hooks.drive?.(tile, seconds), lost: index => hooks.lostCars.get(tile.id)?.has(index) }, buses);
  let made = steps.next();
  while (!made.done) made = steps.next();
  field.joinDrivers(tile);
  const shade = group.children[0], at = new T.Matrix4();
  assert.ok(shade.count > 3, '길에 차가 없다');
  return { traffic: made.value, tile, group, shade, place(i) { shade.getMatrixAt(i, at); return at.elements.slice(12, 15); }, shown(i) { shade.getMatrixAt(i, at); return at.elements[0] !== 0 || at.elements[2] !== 0; } };
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('전투를 준비한 지도의 차도 탐색에서는 시각을 따라 달린다', t => {
  const { traffic, shade, place, shown } = street(t);
  traffic.update(20);
  const before = Array.from({ length: shade.count }, (_, i) => place(i));
  traffic.update(20.5);
  for (let i = 0; i < shade.count; i++) if (shown(i)) assert.ok(apart(place(i), before[i]) > 3, i + '번 차가 섰다');
  assert.equal(hooks.drive, undefined, '투입하기 전에 운전을 끼웠다');
});

test('투입하면 보이던 자리에서 이어 달리고, 나오면 다시 시각을 따른다', t => {
  const { traffic, shade, place, shown } = street(t);
  traffic.update(20);
  const seen = Array.from({ length: shade.count }, (_, i) => shown(i) && place(i));
  tankRoot.position.x = tankRoot.position.z = 300;
  field.startDrivers();
  traffic.update(20);
  for (let i = 0; i < shade.count; i++) if (seen[i]) assert.ok(apart(place(i), seen[i]) < .1, i + '번 차가 튀었다');
  for (let i = 0; i < 15; i++) field.updateDrivers(1 / 30);
  traffic.update(20.5);
  assert.ok(seen.some((from, i) => from && apart(place(i), from) > 2), '전투에서 차가 섰다');
  field.restDrivers();
  assert.equal(hooks.drive, undefined, '나온 뒤에도 운전이 끼워져 있다');
  traffic.update(20);
  for (let i = 0; i < shade.count; i++) if (seen[i]) assert.ok(apart(place(i), seen[i]) < .01);
  // 두 번째 투입도 처음 자리가 아니라 그때 보이는 자리에서 잇는다.
  traffic.update(31);
  const later = Array.from({ length: shade.count }, (_, i) => shown(i) && place(i));
  field.startDrivers();
  traffic.update(31);
  for (let i = 0; i < shade.count; i++) if (later[i]) assert.ok(apart(place(i), later[i]) < .1);
});

test('전투에서 뭉갠 차는 재출격해도 없고, 첫 화면으로 나가며 전투를 거두면 다시 달린다', t => {
  const { traffic, shade, place, shown } = street(t);
  // 화면에 드는 차만 앞에서부터 담으므로 묶음의 자리는 차 번호가 아니다. 선 차의 자리를 통째로 견준다.
  const standing = at => { traffic.update(at); return Array.from({ length: shade.count }, (_, n) => shown(n) && place(n).join()).filter(Boolean); };
  field.restDrivers(); // 앞 시험이 운전을 끼운 채 끝난다.
  const before = [20, 21, 25].map(standing);
  traffic.update(20);
  const i = Array.from({ length: shade.count }, (_, i) => i).find(shown), [x, , z] = place(i);
  field.startDrivers(); traffic.update(20);
  tankRoot.position.x = x; tankRoot.position.z = z;
  field.under = (a, b) => Math.hypot(a - x, b - z) < 1;
  field.flattenCar = () => ({}); field.puff = () => {};
  field.updateDrivers(1 / 30);
  // 재출격은 전투를 내려놓기만 하고 거두지 않는다.
  field.restDrivers();
  [20, 21, 25].forEach((at, k) => assert.deepEqual(standing(at), before[k].filter((_, n) => n !== i)));
  assert.ok(shade.count > 0);
  field.startDrivers(); traffic.update(20);
  assert.equal(field.drivers.all().filter(car => car.gone).length, 1, '재출격한 전투에 뭉갠 차가 돌아왔다');
  // 첫 화면으로 나가면 내려놓은 전투가 부순 것을 모두 거둔다(field.restore).
  field.restDrivers(); field.restoreDrivers();
  assert.deepEqual([hooks.lostCars.size, field.drivers.wrecks.length], [0, 0]);
  assert.deepEqual([20, 21, 25].map(standing), before, '둘러보기에 전투에서 뭉갠 차의 빈자리가 남았다');
});

test('민간차와 같은 판정으로 광고 트럭과 버스를 밟으면 광고 상자와 옆면이 함께 사라진다', t => {
  const { traffic, tile, group } = street(t, { buses: true });
  const scene = new T.Scene(), map = new T.Group(), chunk = new T.Group(), look = new T.MeshBasicMaterial();
  const cards = streetBoxes('Impostor traffic ads', { moving: true, room: 128 });
  const ads = movingAds({ scene, cards, material: look, body: look, lamps: { truck: 0, bus: 1 } });
  const [boxes, screens] = ads.group.children, { cars, kindOf } = tile.traffic;
  const indicesOf = kind => cars.flatMap((_, i) => kindOf(i) === kind ? [i] : []);
  const trucks = indicesOf('truck'), buses = indicesOf('bus');
  assert.ok(trucks.length >= 2 && buses.length > 0, `트럭 ${trucks.length}대, 버스 ${buses.length}대`);
  group.userData.moving = true;
  scene.add(map.add(chunk.add(group)));
  scene.updateMatrixWorld();
  ads.look();
  const previousPixels = pixelStep.value;
  measurePixels(663);
  t.after(() => { pixelStep.value = previousPixels; });
  const near = new T.OrthographicCamera(), far = new T.PerspectiveCamera(44, 1440 / 663, .5, 1000);
  const trucksMesh = group.children.find(mesh => mesh.name === truckName), busesMesh = group.children.find(mesh => mesh.name === busName);
  let seconds = 20;
  function draw(camera) {
    traffic.update(20);
    ads.update(camera, seconds++);
    cards.send();
  }
  const laid = [];
  field.flattenCar = (car, how) => { laid.push([car.index, car.kind, how.mine]); return {}; };
  field.puff = () => {};
  field.startDrivers();
  t.after(() => { field.restDrivers(); field.restoreDrivers(); traffic.leave(); ads.dispose(); cards.dispose(); look.dispose(); });
  draw(near);
  const starting = { ...ads.drawn };
  const hasMarker = (mesh, order) => Math.hypot(mesh.userData.places[order * 16], mesh.userData.places[order * 16 + 2]) > .9;
  const containsFarAd = ({ x, z }) => {
    const matrices = cards.mesh.instanceMatrix.array;
    for (let i = 0; i < cards.mesh.count * 16; i += 16) if (Math.hypot(matrices[i + 12] - x, matrices[i + 14] - z) < .5) return true;
    return false;
  };
  for (const [index, order, mesh, kind, isAdvertised] of [
    [trucks[0], 0, trucksMesh, 'truck', true],
    [trucks[1], 1, trucksMesh, 'truck', false],
    [buses[0], 0, busesMesh, 'bus', true],
  ]) {
    const { x, z } = field.drivers.all().find(car => car.index === index);
    assert.ok(hasMarker(mesh, order));
    const before = { ...ads.drawn }, screensBefore = screens.count, boxesBefore = boxes.count;
    const farTruck = isAdvertised && kind === 'truck';
    const adCentre = new T.Vector3(...adTruck.middle, 0)
      .applyMatrix4(new T.Matrix4().fromArray(mesh.userData.places, order * 16));
    if (farTruck) {
      far.position.set(x, 3, z - 220);
      draw(far);
      assert.ok(containsFarAd(adCentre));
    }
    Object.assign(tankRoot.position, { x, z });
    field.under = (a, b) => Math.hypot(a - x, b - z) < .1;
    field.updateDrivers(field.drivers.rules.step);
    if (farTruck) {
      draw(far);
      assert.equal(containsFarAd(adCentre), false);
    }
    draw(near);
    assert.deepEqual(laid.at(-1), [index, kind, true]);
    assert.equal(hasMarker(mesh, order), false);
    const removed = Number(isAdvertised);
    assert.equal(ads.drawn[kind === 'truck' ? 'trucks' : 'buses'], before[kind === 'truck' ? 'trucks' : 'buses'] - removed);
    assert.equal(screens.count, screensBefore - removed);
    assert.equal(boxes.count, boxesBefore - (kind === 'truck' ? removed : 0));
  }
  assert.equal(laid.length, 3);
  const after = { ...ads.drawn };
  field.closeDrivers(tile);
  draw(near);
  assert.deepEqual(ads.drawn, after);
  field.restoreDrivers();
  draw(near);
  assert.deepEqual(ads.drawn, starting);
});

test('나눠 만든 정류장 이름판도 탐색의 밤에 원본과 함께 켜진다', () => {
  const prints = new T.MeshStandardMaterial({ emissive: '#ffffff', emissiveIntensity: 0 }), own = litTwin(prints);
  prints.emissiveIntensity = .75;
  assert.equal(own.emissiveIntensity, .75);
  assert.equal(own.clone().emissiveIntensity, .75);
});

test('전투를 내려놓으면 날던 물체의 묶음은 꺼지고, 멈춘 잔해는 거둘 때까지만 남는다', () => {
  const drawn = [], batches = makeBatches({ draw: mesh => drawn.push(mesh) }), geometry = new T.BoxGeometry();
  const shot = new T.Mesh(geometry, new T.MeshStandardMaterial({ name: 'shot' })), wreck = new T.Mesh(geometry, new T.MeshStandardMaterial({ name: 'wreck' }));
  wreck.userData.still = true;
  batches.add(shot); batches.add(wreck);
  batches.sync();
  assert.deepEqual(drawn.map(mesh => mesh.visible), [true, true]);
  batches.leave(true); batches.sync();
  assert.deepEqual(drawn.map(mesh => mesh.visible), [false, true]);
  batches.leave(false); batches.sync();
  assert.deepEqual(drawn.map(mesh => mesh.visible), [true, true], '재출격은 잔해를 이어받는다');
  // 첫 화면으로 나갈 때는 잔해를 거둔 뒤 묶음을 다시 적는다.
  batches.leave(true); batches.remove(wreck); batches.sync();
  assert.deepEqual(drawn.map(mesh => mesh.visible), [false, false], '둘러보기에 잔해가 남았다');
});

test('2D에서 바꾼 시각의 빛을 넣은 뒤 세워 둔 3D를 켠다', () => {
  const calls = [];
  wake({ light: value => calls.push(['light', value]), suspend: on => calls.push(['suspend', on]) }, 'night');
  assert.deepEqual(calls, [['light', 'night'], ['suspend', false]]);
});

test('전투를 준비하는 동안의 늦은 프레임은 느린 기기로 세지 않는다', async () => {
  const changes = [], budget = frameBudget(['a', 'b'].map(name => on => changes.push(name + on)));
  const slow = () => { for (let i = 0; i < 36; i++) budget.frame(34); };
  await budget.hold(async () => { slow(); await null; slow(); });
  assert.deepEqual(changes, []);
  await assert.rejects(budget.hold(async () => { throw new Error('실패'); }), /실패/);
  slow();
  assert.deepEqual(changes, ['atrue']);
});

test('탐색에서 낮춘 화질을 전투에서 되돌리고, 나오면 다시 낮춘다', () => {
  const changes = [], budget = frameBudget(['a', 'b', 'c'].map(name => on => changes.push(name + on)));
  for (let i = 0; i < 72; i++) budget.frame(34);
  budget.lift(true); budget.lift(true);
  for (let i = 0; i < 72; i++) budget.frame(34);
  budget.lift(false);
  assert.deepEqual(changes, ['atrue', 'btrue', 'afalse', 'bfalse', 'atrue', 'btrue']);
});

test('절반으로 줄인 그림자 지도를 원래 크기로 되돌린다', () => {
  // 깊이만 붙인 프레임버퍼를 만드는 부름은 받기만 한다.
  const gl = { FRAMEBUFFER_COMPLETE: 1, createFramebuffer: () => ({}), deleteFramebuffer() {}, framebufferTexture2D() {}, drawBuffers() {}, readBuffer() {}, checkFramebufferStatus: () => 1 };
  const renderer = { shadowMap: { render() {} }, getRenderTarget: () => null, extensions: { has: () => true }, capabilities: {},
    getContext: () => gl, state: { bindFramebuffer() {} }, properties: { get: () => ({}) }, initTexture() {}, setRenderTargetFramebuffer() {} };
  const lighting = mappedLighting(new T.Scene(), renderer, [-100, -100, 100, 100], () => 0), { shadow } = lighting.sun;
  lighting.lower(true);
  assert.deepEqual([shadow.map.width, shadow.mapSize.x], [1024, 1024]);
  lighting.lower(false);
  assert.deepEqual([shadow.map.width, shadow.mapSize.x], [2048, 2048]);
});

test('전투의 화각은 탐색에 남지 않고, 옮기는 동안 화면의 크기가 바뀌어도 튀지 않는다', () => {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
  const controls = mappedCamera(canvas, [-900, -900, 900, 900], { rule, reduced: false, ground: () => 0, free: true, changed() {} });
  controls.resize(1600, 900);
  const eye = new T.PerspectiveCamera(53, 16 / 9, .8, 9500), target = new T.Vector3();
  eye.position.set(0, 240, 160);
  controls.adopt(eye, target, true);
  assert.equal(controls.camera.fov, 53);
  // 전투를 내려놓은 다음 장에 화면의 크기를 다시 잰다.
  controls.resize(1500, 900);
  assert.equal(controls.camera.fov, 53);
  for (let now = 0; now <= 480; now += 16) controls.update(now);
  assert.equal(controls.camera.fov, 47);
  controls.adopt(eye, target, true);
  controls.restore({ close: true, target: [0, 0, 0], offset: [0, 40, 60], zoom: 1 });
  assert.equal(controls.camera.fov, 47);
  controls.dispose();
});
