// 정본: [카메라와 화면](../../design/BATTLE-CANON.md#카메라와-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { behind, orbit, shortestTurn } from './battle/camera-motion.js';

test('첫 시점과 명령은 뒤쪽 각도를 쓰고 자동 조종은 시점을 돌리지 않는다', () => {
  assert.equal(behind(.4), .4 + Math.PI + .5);
  assert.ok(Math.abs(shortestTurn(2 * Math.PI + .3) - .3) < 1e-12);
  const pilot = readFileSync(new URL('./battle/tally.js', import.meta.url), 'utf8');
  assert.doesNotMatch(pilot, /tgtYaw|camYaw|tgtDist|camDist/);
});

test('흔들림과 지면을 피하는 각도는 시점 거리를 바꾸지 않는다', () => {
  const eye = new Vector3(), target = new Vector3(0, 2, 0);
  for (const yaw of [.4, .42, -.7]) for (const pitch of [-.25, .2, .35]) {
    orbit(eye, target, yaw, pitch, 34, () => 8);
    assert.ok(eye.y >= 8.65);
    assert.ok(Math.abs(eye.distanceTo(target) - 34) < 1e-12);
  }
});
