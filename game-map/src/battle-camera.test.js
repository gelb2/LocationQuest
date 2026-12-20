// 정본: [카메라와 화면](../../game-mode/README.md#카메라와-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { behind, hullView, maxTurn, orbit, shortestTurn } from './battle/camera-motion.js';

const radians = degrees => degrees * Math.PI / 180;

test('35도 경계와 짧은 골목 회전 동안에는 시점을 유지한다', () => {
  const start = behind(0), view = hullView(0);
  const step = heading => view.step(radians(heading), start, .02, true);
  for (let i = 0; i < 160; i++) assert.equal(step(35), start);
  assert.equal(step(50), start);
  for (let i = 0; i < 70; i++) assert.equal(step(50), start);
  assert.equal(step(-50), start);
  for (let i = 0; i < 70; i++) assert.equal(step(-50), start);
  assert.equal(step(0), start);
});

test('1.5초 뒤 초당 12도 이내에서 돌아와 선택된 차체 방향에 부드럽게 멈춘다', () => {
  const start = behind(0), view = hullView(0), dt = .02;
  let yaw = start;
  for (let i = 0; i < 75; i++) assert.equal(view.step(radians(65), yaw, dt, true), start);
  const first = view.step(radians(65), yaw, dt, true);
  assert.ok(first > yaw && first - yaw < maxTurn * dt / 10);
  yaw = first;
  for (let i = 0; i < 600; i++) {
    const next = view.step(radians(65), yaw, dt, true);
    assert.ok(next >= yaw && next - yaw <= maxTurn * dt + 1e-12);
    yaw = next;
  }
  assert.ok(Math.abs(shortestTurn(yaw - behind(radians(65)))) < .0005);
});

test('사용자가 정한 상대 각도는 자동 조종을 다시 켠 뒤에도 이어진다', () => {
  const heading = radians(177), chosen = radians(-170), view = hullView(heading);
  view.rebase(heading, chosen);
  for (let i = 0; i < 300; i++) assert.equal(view.step(heading, chosen, .02, true), chosen);
  for (let i = 0; i < 300; i++) assert.equal(view.step(0, chosen, .02, false), chosen);
  let yaw = chosen;
  for (let i = 0; i < 400; i++) yaw = view.step(radians(-139), yaw, .02, true);
  assert.ok(Math.abs(shortestTurn(yaw - radians(-126))) < .0005);
});

test('흔들림과 지면을 피하는 각도는 시점 거리를 바꾸지 않는다', () => {
  const eye = new Vector3(), target = new Vector3(0, 2, 0);
  for (const yaw of [.4, .42, -.7]) for (const pitch of [-.25, .2, .35]) {
    orbit(eye, target, yaw, pitch, 34, () => 8);
    assert.ok(eye.y >= 8.65);
    assert.ok(Math.abs(eye.distanceTo(target) - 34) < 1e-12);
  }
});
