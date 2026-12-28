import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { fightArea, shadowArea, shadowDepth, thinInShadow } from './world-real/shadow-area.js';

const bounds = [-560, -405, 560, 405];

test('the shadow map stays on the ground in view and covers the whole map from above', () => {
  const close = new PerspectiveCamera(47, 1.5, .8, 2050);
  close.position.set(34, 20, 49);
  close.lookAt(0, 4, 0);
  const near = shadowArea(close, bounds);
  assert.ok(near.reach <= 190);
  assert.ok(Math.hypot(near.x, near.z) < near.reach * .6, 'the place in view is inside the sharp part');

  const overview = new OrthographicCamera(-800, 800, 540, -540, 1, 3200);
  overview.position.set(540, 660, 600);
  overview.lookAt(0, 11, 0);
  const far = shadowArea(overview, bounds);
  assert.ok(far.reach > 560);
  overview.zoom = 4;
  assert.ok(shadowArea(overview, bounds).reach < far.reach / 2);
});

/** 전투의 그림자 지도 한 장. `look` 은 전차 `at` 을 도는 카메라에서 지도를 새로 놓아야 하면 놓고 참을 준다. */
function fightMap() {
  const drawn = { x: 0, z: 0, reach: 0, since: Infinity }, out = { x: 0, z: 0, reach: 0, holds: false }, camera = new PerspectiveCamera(44, 844 / 390, .5, 9500);
  return { drawn, look(away, pitch, { yaw = 0, z = 0, seconds = 0 } = {}) {
    const at = new Vector3(0, 0, z);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * away, Math.sin(pitch) * away, z + Math.cos(yaw) * Math.cos(pitch) * away);
    camera.lookAt(at); camera.updateMatrixWorld();
    fightArea(out, camera, at, 0, drawn, seconds);
    if (out.holds) return false;
    Object.assign(drawn, { x: out.x, z: out.z, reach: out.reach });
    return true;
  } };
}

test('전투에서 제자리에 서서 한 바퀴 도는 동안 그림자 지도를 다시 그리지 않는다', () => {
  for (const [away, pitch] of [[9, .08], [40, .36], [185, .12]]) {
    const map = fightMap();
    assert.ok(map.look(away, pitch));
    for (let i = 1; i <= 72; i++) assert.equal(map.look(away, pitch, { yaw: i * Math.PI / 36 }), false, `${away}m ${i * 5}도`);
  }
});

test('전투의 그림자 지도는 전차가 반폭의 4분의 1을 달리면 옮기고, 화면 아래쪽 끝의 땅이 지도를 벗어나면 그보다 먼저 옮긴다', () => {
  const near = fightMap();
  near.look(40, .36);
  assert.equal(near.drawn.reach, 130);
  assert.equal(near.look(40, .36, { z: -32 }), false);
  assert.equal(near.look(40, .36, { z: -33 }), true);
  const low = fightMap();
  low.look(185, .12);
  assert.equal(low.drawn.reach, 190);
  // 카메라는 전차의 남쪽(+z)에 있다. 전차가 카메라 쪽으로 물러나면 화면 아래쪽 끝의 땅이 지도 밖으로 나가고, 앞으로 달리면 지도 안으로 들어온다.
  assert.equal(low.look(185, .12, { z: 24 }), false);
  assert.equal(low.look(185, .12, { z: 25 }), true);
  const ahead = fightMap();
  ahead.look(185, .12);
  assert.equal(ahead.look(185, .12, { z: -47 }), false);
  assert.equal(ahead.look(185, .12, { z: -48 }), true);
});

test('그림자 지도는 줌을 밀면 바로 넓히고, 당기면 1초 뒤에 좁힌다', () => {
  const map = fightMap();
  map.look(100, .36);
  assert.equal(map.drawn.reach, 190);
  assert.equal(map.look(40, .36, { seconds: 1 }), false);
  assert.equal(map.look(40, .36, { seconds: 1.9 }), false);
  assert.equal(map.look(40, .36, { seconds: 2 }), true);
  assert.equal(map.drawn.reach, 130);
  assert.equal(map.look(100, .36, { seconds: 2.1 }), true);
  assert.equal(map.drawn.reach, 190);
  // 55m 에서는 드는 반폭(112m)이 130m 단계보다 15%까지 작지 않다.
  for (const seconds of [10, 12, 14]) assert.equal(map.look(55, .36, { seconds }), false);
});

test('one step of the 16-bit shadow depth stays under a tenth of the bias', () => {
  // Every half width of the steps, the widest the tiled map asks for, and both map sizes.
  for (const texels of [2048, 1024]) for (const reach of [130, 190, 280, 420, 640, 960, 2176]) {
    const { near, far, bias, normalBias } = shadowDepth(reach, texels, 900);
    const step = (far - near) / 65535, offset = -bias * (far - near);
    assert.ok(Math.abs(offset - reach * 2 / texels * 1.1) < 1e-9, 'the bias stays 1.1 texels in metres');
    assert.ok(step < offset / 10, `${reach} m: a step of ${step} m against a bias of ${offset} m`);
    assert.ok(normalBias > .02);
  }
});

test('가는 난간은 반폭 280m부터 그림자에서 빠지고, 나눠 그리는 조각과 셰이더 준비에서도 규칙이 같다', () => {
  const rails = { count: 40 }, cast = (half, texels) => { const camera = new OrthographicCamera(-half, half, half, -half, 1, 2000); rails.onBeforeShadow({ getRenderTarget: () => ({ width: texels }) }, rails, undefined, camera); const { count } = rails; rails.onAfterShadow(); assert.equal(rails.count, 40); return count; };
  thinInShadow(rails);
  assert.deepEqual([130, 190, 280, 420, 960].map(half => cast(half, 2048)), [40, 40, 0, 0, 0]);
  assert.deepEqual([130, 190, 280, 420, 960].map(half => cast(half / 2, 1024)), [40, 40, 0, 0, 0], '네 조각으로 나눠 그릴 때');
  assert.equal(cast(5, 1), 40, '셰이더를 준비하는 카메라');
});
