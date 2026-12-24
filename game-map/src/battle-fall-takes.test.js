// 정본: [들이받기와 무너짐](../../game-mode/README.md#들이받기와-무너짐)
import test from 'node:test';
import assert from 'node:assert/strict';
import { highPose, highTake, lowPose, lowWaits, takeBytes, takes } from './battle/fall-takes.js';

const side = [0, 1];
test('층수와 꺾이는 자리마다 네 벌의 표가 있고 모든 자세가 유한하다', () => {
  for (const tall of [false, true]) for (let count = 1; count <= 7; count++) for (let first = 0; first < (tall ? count : 1); first++) for (const height of [2, 6, 40]) {
    const starts = new Set();
    for (let take = 0; take < takes; take++) {
      const start = highTake(tall, count, first, height, take), part = {};
      starts.add(start);
      for (let phase = 0; phase < count; phase++) for (const crushed of [0, .33, .9, .94]) for (let i = 0; i < count; i++) {
        highPose(start, count, phase, crushed, i, part, side);
        assert.ok([part.lean, part.yaw, part.dx, part.dz].every(Number.isFinite));
      }
    }
    assert.equal(starts.size, takes);
  }
  assert.ok(takeBytes < 2e6);
});

test('층은 맞은 쪽으로만 기울고 밀리며, 40m부터 더 크게 넘어진다', () => {
  const lean = tall => { const part = {}; highPose(highTake(tall, 6, tall ? 2 : 0, 9, 0), 6, 1, .9, 5, part, side); return part; };
  const middle = lean(false), high = lean(true);
  assert.ok(middle.lean > .02 && middle.dz > 0);
  assert.equal(middle.dx, 0);
  assert.ok(high.lean > middle.lean * 1.4);
  for (let take = 0; take < takes; take++) {
    const near = { far: false, localY: 0 }, far = { far: true, localY: 0 };
    lowPose(take, near, .8, side); lowPose(take, far, .8 - lowWaits[take], side);
    assert.ok(near.lean > far.lean && near.dz > far.dz && far.lean > 0);
  }
});

test('한 층이 다 눌리고 다음 층으로 넘어갈 때 자세가 튀지 않는다', () => {
  for (let take = 0; take < takes; take++) {
    const start = highTake(true, 7, 2, 12, take), end = {}, next = {};
    for (let phase = 0; phase < 4; phase++) {
      highPose(start, 7, phase, .9, 6, end, side); highPose(start, 7, phase + 1, 0, 6, next, side);
      assert.ok(Math.abs(end.lean - next.lean) < .01 && Math.abs(end.dz - next.dz) < .05);
    }
  }
});
