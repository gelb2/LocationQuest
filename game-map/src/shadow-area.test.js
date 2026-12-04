import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { shadowArea } from './world-real/shadow-area.js';

const bounds = [-560, -405, 560, 405];

test('the shadow map stays on the ground in view and covers the whole map from above', () => {
  const close = new PerspectiveCamera(47, 1.5, .8, 2050);
  close.position.set(34, 20, 49);
  close.lookAt(0, 4, 0);
  const near = shadowArea(close, bounds, false);
  assert.ok(near.reach <= 190);
  assert.ok(Math.hypot(near.x, near.z) < near.reach * .6, 'the place in view is inside the sharp part');

  const overview = new OrthographicCamera(-800, 800, 540, -540, 1, 3200);
  overview.position.set(540, 660, 600);
  overview.lookAt(0, 11, 0);
  const far = shadowArea(overview, bounds, false);
  assert.ok(far.reach > 560);
  overview.zoom = 4;
  assert.ok(shadowArea(overview, bounds, false).reach < far.reach / 2);
});
