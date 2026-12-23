import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { shadowArea, shadowDepth } from './world-real/shadow-area.js';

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
