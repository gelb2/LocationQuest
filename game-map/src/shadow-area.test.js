import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { shadowArea, shadowDepth, thinInShadow } from './world-real/shadow-area.js';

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
