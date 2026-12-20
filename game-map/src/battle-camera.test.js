// 정본: [카메라와 화면](../../game-mode/README.md#카메라와-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { asideHold, followYaw, maxTurn, orbit, shortestTurn, viewPause } from './battle/camera-motion.js';

test('자동 시점은 가장 짧은 쪽으로 초당 25도를 넘지 않으며 손을 뗀 뒤에 돈다', () => {
  const dt = 1 / 60, start = Math.PI - .05, goal = -Math.PI + .9;
  assert.equal(followYaw(start, goal, dt, 0), start);
  assert.equal(viewPause, 3);
  assert.equal(asideHold, 4);
  let yaw = start;
  for (let i = 0; i < 60; i++) {
    const next = followYaw(yaw, goal, dt, 3);
    assert.ok(next > yaw && next - yaw <= maxTurn * dt + 1e-12);
    yaw = next;
  }
  assert.ok(shortestTurn(goal - yaw) < shortestTurn(goal - start));
});

test('흔들림과 지면을 피하는 각도는 시점 거리를 바꾸지 않는다', () => {
  const eye = new Vector3(), target = new Vector3(0, 2, 0);
  for (const yaw of [.4, .42, -.7]) for (const pitch of [-.25, .2, .35]) {
    orbit(eye, target, yaw, pitch, 34, () => 8);
    assert.ok(eye.y >= 8.65);
    assert.ok(Math.abs(eye.distanceTo(target) - 34) < 1e-12);
  }
});
