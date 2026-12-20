// 정본: [60프레임](../../game-mode/README.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import { nearLevel, stepLod } from './world-real/lod.js';

test('거리 문턱 사이를 오가도 가까운 단계와 먼 단계가 유지된다', () => {
  for (const distance of [93, 101, 107, 94]) {
    assert.equal(nearLevel(true, distance, 100), true);
    assert.equal(nearLevel(false, distance, 100), false);
  }
  assert.equal(nearLevel(true, 108, 100), false);
  assert.equal(nearLevel(false, 92, 100), true);
});

test('거리 단계를 바꿀 때 0.25초 동안 두 모형이 화면 점을 나눠 쓴다', () => {
  const state = {};
  assert.equal(stepLod(state, 80, 100, 0), 1);
  assert.equal(stepLod(state, 110, 100, 15), 1);
  assert.equal(stepLod(state, 108, 100, 15.125), .5);
  assert.equal(stepLod(state, 100, 100, 15.25), 0);
  assert.equal(stepLod(state, 90, 100, 16), 0);
  assert.equal(stepLod(state, 91, 100, 16.25), 1);
});
