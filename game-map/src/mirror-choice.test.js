// 정본: [강의 거울](../../design/RENDERING-STRATEGY-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mirrorChoice, riverLevel } from './world-real/mirror-choice.js';

const cell = 14400;
/** 0.05초마다 한 프레임. 물마다 [수면, 넓이, 거리]. */
const player = () => {
  const choice = mirrorChoice();
  let now = 0;
  return { choice, frame(...waters) { choice.begin(); for (const water of waters) choice.offer(...water); return choice.settle(now += .05); } };
};

test('보이는 물 가운데 화면에서 가장 넓은 물의 수면에 거울을 놓는다', () => {
  const { choice, frame } = player();
  assert.equal(frame([15.64, 8000, 10]), true);
  assert.deepEqual([choice.level, choice.away, choice.strength, choice.changed], [15.64, 10, 1, true]);
  const park = player();
  park.frame([12.62, 300, 0], [riverLevel, cell, 40], [riverLevel, cell, 90]);
  assert.equal(park.choice.level, riverLevel, '한강공원의 작은 못은 한강의 거울을 빼앗지 않는다');
  assert.equal(park.choice.away, 40);
  assert.equal(player().frame(), false);
});

test('두 물이 비슷하게 보이는 동안 카메라가 흔들려도 고른 물을 바꾸지 않는다', () => {
  const { choice, frame } = player();
  frame([9.87, cell, 50], [riverLevel, cell, 60]);
  for (let i = 0; i < 200; i++) {
    frame([9.87, cell, i % 2 ? 50 : 62], [riverLevel, cell, i % 2 ? 60 : 50]);
    assert.deepEqual([choice.level, choice.strength, choice.changed], [9.87, 1, false]);
  }
});

test('다른 물이 두 배 넘게 넓어지면 반사를 지운 뒤 바꾸고 다시 띄운다', () => {
  const { choice, frame } = player();
  frame([9.87, cell, 50], [riverLevel, cell, 60]);
  let before = 1, changes = 0;
  for (let i = 0; i < 20; i++) {
    frame([9.87, cell, 200], [riverLevel, cell, 10]);
    if (choice.changed) { changes++; assert.equal(choice.strength, 0); }
    assert.ok(Math.abs(choice.strength - before) < .2, '한 프레임에 튀지 않는다');
    before = choice.strength;
  }
  assert.deepEqual([choice.level, choice.strength, changes], [riverLevel, 1, 1]);
});

test('고른 물이 시야에서 사라지면 보이는 물로 바로 바꾼다', () => {
  const { choice, frame } = player();
  frame([9.87, cell, 10]);
  frame([riverLevel, 500, 400]);
  assert.deepEqual([choice.level, choice.strength, choice.changed], [riverLevel, 1, true]);
});
