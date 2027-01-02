// 탐색 지도에서 움직이는 분수, 전동차, 유람선(world-real/explore-life.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import v8 from 'node:v8';
import * as THREE from 'three';
import { detailLayer } from './world-real/detail-range.js';
import { index } from '../tools/courses/scenes.mjs';
import { boat, boatMetres, carMetres, placeRoutes, poseAt, train } from './mapped/moving-routes.js';
import { tileFrame } from './mapped/tile-index.js';
import { drawRules, edgeRows, pixelScale, stageIn, stageOf } from './shared/draw-rules.js';
import { exploreLife } from './world-real/explore-life.js';
import { makeFerries } from './world-real/ferries.js';
import { setSeason } from './world-real/season.js';
import { makeStaticCache, movingLayer } from './world-real/static-cache.js';
import { sharedMirror } from './world-real/water.js';
import { makeJets } from './world-real/water-jets.js';

const frame = tileFrame(index, 'jongno'), routes = placeRoutes(frame), out = {};
function open({ stands } = {}) {
  const scene = new THREE.Scene(), released = [], camera = new THREE.PerspectiveCamera(44, 1.6, 1, 9500);
  const life = exploreLife({ world: { scene, frame, stands }, tiles: { index }, lifetime: { defer: run => released.push(run) } });
  // 탐색 카메라는 작은 부품의 층을 켠다(camera.js, flyover.js).
  camera.layers.enable(detailLayer);
  const group = scene.getObjectByName('Explore life'), frustum = new THREE.Frustum(), product = new THREE.Matrix4();
  /** `spot` 의 남동쪽 `metres` 앞에서 본 한 장에 드는 수를 메시 이름마다 적는다. */
  function see(spot, metres, seconds = 3, { away = false, reduced = false } = {}) {
    camera.position.set(spot.x + metres * .6, spot.y + metres * .5, spot.z + metres * .62);
    camera.lookAt(spot.x, spot.y, spot.z);
    if (away) camera.rotateY(Math.PI);
    camera.updateMatrixWorld();
    // 단계는 앞 장에서 여유를 두고 넘어가므로 두 장을 그린다.
    life.update(seconds, camera, 900, reduced);
    life.update(seconds, camera, 900, reduced);
    frustum.setFromProjectionMatrix(product.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const drawn = {};
    for (const mesh of group.children) if (group.visible && mesh.intersectsFrustum(frustum)) drawn[mesh.name] = (drawn[mesh.name] ?? 0) + mesh.count;
    return drawn;
  }
  return { life, scene, group, camera, see, released };
}

test('분수는 가까우면 모형, 멀면 임포스터, 280m 밖에서는 없다. 겨울에는 끈다', () => {
  const { see } = open(), middle = routes.fountain;
  assert.equal(see(middle, 60)['Water jets'], middle.nozzles.length);
  assert.equal(see(middle, 220)['Impostor jet'], middle.nozzles.length);
  assert.equal(see(middle, 400)['Water jets'] ?? see(middle, 400)['Impostor jet'], undefined);
  assert.equal(see(middle, 60, 3, { away: true })['Water jets'], undefined);
  setSeason('winter');
  assert.equal(see(middle, 60)['Water jets'], undefined);
  setSeason('summer');
  assert.equal(see(middle, 60)['Water jets'], middle.nozzles.length);
});

test('유람선과 전동차는 거리로 모습이 바뀌고 끝 밖에서 사라지며, 조각이 없는 곳의 전동차는 없다', () => {
  const { see } = open(), ship = { ...poseAt(routes.boat, boatMetres(routes.boat, 0, 3), out) };
  assert.ok(see(ship, 60)['River boats'] >= 1);
  assert.ok(see(ship, 500)['Impostor boat'] >= 1);
  assert.equal(see(ship, 1200)['Impostor boat'] ?? see(ship, 1200)['River boats'], undefined);
  const line = routes.trains[0], seconds = line.length / 2 / train.speed, car = { ...poseAt(line, carMetres(line, 0, seconds, 0), out) };
  assert.ok(see(car, 40, seconds)['Train cars'] >= 1);
  assert.equal(see(car, 700, seconds)['Train cars'], undefined);
  assert.equal(open({ stands: () => false }).see(car, 40, seconds)['Train cars'], undefined);
  assert.equal(boat.count, 2);
});

test('움직임을 줄인 화면은 0초에 멈추고, 전투의 장에는 아무것도 없다', () => {
  const { see, life, group } = open(), ship = { ...poseAt(routes.boat, boatMetres(routes.boat, 0, 0), out) };
  assert.ok(see(ship, 60, 500, { reduced: true })['River boats'] >= 1);
  life.rest();
  assert.equal(group.visible, false);
});

test('모든 메시는 frustumCulled 가 true 이고 그림자를 드리우지 않으며, 지도를 닫으면 놓는다', () => {
  const { group, scene, released } = open(), kinds = drawRules({});
  assert.equal(group.children.length, 9);
  for (const mesh of group.children) {
    assert.equal(mesh.frustumCulled, true, mesh.name);
    assert.equal(mesh.castShadow, false, mesh.name);
  }
  for (const kind of ['jet', 'train', 'boat']) {
    assert.ok(!kinds[kind].absent, kind);
    assert.ok(drawRules({ battle: true })[kind].absent, kind);
  }
  for (const release of released) release();
  assert.equal(scene.getObjectByName('Explore life'), undefined);
});

test('서울의 조각 지도가 아니면 만들지 않는다', () => {
  const scene = new THREE.Scene();
  exploreLife({ world: { scene }, lifetime: { defer() {} } }).update(1);
  assert.equal(scene.children.length, 0);
});

test('끝 밖의 것은 단계와 행렬을 셈하기 전에 빠진다', () => {
  const scene = new THREE.Group(), camera = new THREE.PerspectiveCamera(44, 1.6, 1, 9500), { projectionMatrix } = camera;
  let reads = 0;
  Object.defineProperty(camera, 'projectionMatrix', { get() { reads++; return projectionMatrix; } });
  const ships = makeFerries(scene, routes.boat), jets = makeJets(scene, routes.fountain, () => true);
  camera.position.set(90000, 10, 90000);
  ships.update(3, camera, 900);
  jets.update(3, camera, 900);
  assert.equal(reads, 0);
  camera.position.set(routes.fountain.x, routes.fountain.y + 10, routes.fountain.z + 40);
  jets.update(3, camera, 900);
  assert.ok(reads > 0);
  ships.dispose();
  jets.dispose();
});

test('stageIn 은 stageOf 와 같은 단계를 고른다', () => {
  const camera = new THREE.PerspectiveCamera(44, 1.6, 1, 9500), room = new Float64Array(1);
  for (const touch of [false, true]) for (const kind of ['jet', 'train', 'boat']) {
    const rule = drawRules({ touch })[kind], rows = edgeRows(rule, 3.4);
    for (const now of [undefined, ...Array.from({ length: rule.gone + 1 }, (_, i) => i)]) for (let metres = 0; metres < 1200; metres += .5) {
      room[0] = metres;
      assert.equal(stageIn(rows, now, room, camera, 900), stageOf(rule, now, metres, pixelScale(camera, 900), 3.4), `${kind} ${now} ${metres}`);
    }
  }
});

test('분수, 전동차, 유람선 앞에 선 카메라의 장은 객체를 만들지 않는다', () => {
  const { life, camera } = open(), line = routes.trains[0], base = line.length / 2 / train.speed, start = Math.round(base);
  const spots = [routes.fountain, { ...poseAt(line, carMetres(line, 0, base, 0), out) }, { ...poseAt(routes.boat, boatMetres(routes.boat, 0, base), out) }];
  // 시각은 정수로 준다. 소수를 주면 시험이 넘기는 값 자체가 객체가 된다.
  const frames = count => { for (let i = 0; i < count; i++) life.update(start + (i % 3), camera, 900, false); };
  const idle = count => { for (let i = 0; i < count; i++) ; };
  /** 50번씩 41번 돌려 늘어난 힙의 가운데 값(byte). 수거가 낀 묶음은 가운데 값에서 빠진다. */
  const grown = run => Array.from({ length: 41 }, () => {
    const before = v8.getHeapStatistics().used_heap_size;
    run(50);
    return v8.getHeapStatistics().used_heap_size - before;
  }).sort((a, b) => a - b)[20];
  for (const spot of spots) {
    camera.position.set(spot.x + 24, spot.y + 20, spot.z + 25);
    camera.lookAt(spot.x, spot.y, spot.z);
    camera.updateMatrixWorld();
    // 최적화된 코드가 자리잡을 때까지 돌린다.
    frames(200000);
    grown(idle);
    const more = grown(frames) - grown(idle);
    // 장마다 소수 하나(16 byte)만 생겨도 800 byte 다.
    assert.ok(more < 400, `${more} byte / 50장`);
  }
});

test('200m 위에서 멈춘 카메라의 둔 그림에 굽지 않고 장마다 다시 그린다', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { life, scene, group, camera } = open(), middle = routes.fountain;
  camera.position.set(middle.x, middle.y + 300, middle.z + 150);
  camera.lookAt(middle.x, middle.y, middle.z);
  camera.userData.mapHeight = 300;
  const passes = [], renderer = { shadowMap: { needsUpdate: false }, autoClear: true, setRenderTarget() {}, render(drawn) {
    if (drawn === scene) passes.push({ shown: group.visible, mask: camera.layers.mask });
  } };
  const picture = new THREE.WebGLRenderTarget(800, 600, { depthTexture: new THREE.DepthTexture(800, 600) }), cache = makeStaticCache(renderer, picture);
  for (let second = 0; second <= 3; second++) {
    now = second * 1000;
    life.update(second, camera, 600, false);
    passes.length = 0;
    cache.render(scene, camera);
  }
  assert.equal(cache.on, true);
  // 둔 그림을 쓰는 장에도 움직이는 층의 그림에 든다.
  assert.equal(passes.length, 1);
  assert.equal(passes[0].mask, 1 << movingLayer);
  assert.equal(passes[0].shown, true);
  for (const mesh of group.children) assert.ok(mesh.layers.isEnabled(movingLayer), mesh.name);
  // 둔 그림을 새로 그릴 때는 뺀다.
  now = 9000;
  passes.length = 0;
  cache.render(scene, camera);
  assert.deepEqual(passes.map(pass => pass.shown), [false, true]);
  cache.dispose();
});

test('물의 거울 카메라에는 어느 메시도 들지 않고, 본 카메라에는 모두 든다', t => {
  const { scene, group, camera } = open(), middle = routes.fountain;
  camera.position.set(middle.x, middle.y + 20, middle.z + 40);
  camera.lookAt(middle.x, middle.y, middle.z);
  camera.updateMatrixWorld();
  let reflected;
  const renderer = { shadowMap: {}, xr: {}, state: { buffers: { depth: { setMask() {} } }, viewport() {} }, autoClear: true,
    getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render(drawn, eye) { reflected = eye; } };
  const mirror = sharedMirror(64);
  t.after(() => mirror.dispose());
  // 정지 그림이 움직이는 층을 더 켠 뒤에도 같다.
  for (const extra of [false, true]) {
    if (extra) for (const mesh of group.children) mesh.layers.enable(movingLayer);
    reflected = undefined;
    mirror.draw(renderer, scene, camera, middle.x, middle.y - 1, middle.z);
    assert.ok(reflected && reflected !== camera);
    for (const mesh of group.children) {
      assert.equal(mesh.layers.test(reflected.layers), false, mesh.name);
      assert.equal(mesh.layers.test(camera.layers), true, mesh.name);
    }
    // 두 번째는 다른 물로 옮긴 장이라 바로 그린다.
    mirror.draw(renderer, scene, camera, middle.x, middle.y - 1, middle.z, true);
  }
});
