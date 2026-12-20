// 정본: [60프레임](../../game-mode/README.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battlePace, firstRatio, savedRatio } from './battle/pace.js';

const ok = 1000 / 60, late = ok * 2;
const run = (pace, count, times = 1) => {
  for (let k = 0; k < times; k++) for (let i = 0; i < 60; i++) pace.frame(i < count ? late : ok);
};

test('전투 한 번에 8초 이상 간격으로 세 번만 0.9배까지 줄인다', () => {
  const sizes = [], pace = battlePace(2, ratio => sizes.push(ratio));
  run(pace, 60, 3);
  assert.deepEqual(sizes, [2]);
  run(pace, 3);
  assert.deepEqual(sizes, [2]);
  run(pace, 32);
  run(pace, 20, 5);
  assert.deepEqual(sizes, [2, 1.8]);
  run(pace, 20, 3);
  assert.deepEqual(sizes, [2, 1.8, 1.62]);
  run(pace, 10, 8);
  run(pace, 4, 20);
  run(pace, 0, 60);
  assert.deepEqual(sizes.map(value => Number(value.toFixed(3))), [2, 1.8, 1.62, 1.458]);
});

test('줄여도 늦은 장이 그대로면 멈추고 마지막 값을 다음 전투에서 쓴다', () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const sizes = [], pace = battlePace(2, ratio => sizes.push(ratio), savedRatio(2, 750000, storage));
  run(pace, 0, 3);
  run(pace, 12, 30);
  run(pace, 0, 30);
  run(pace, 40, 30);
  assert.deepEqual(sizes, [2, 1.8]);
  assert.equal(savedRatio(2, 750000, storage).first, 1.8);
  assert.equal(savedRatio(2, 3e6, storage).first, firstRatio(2, 3e6));
  assert.equal(savedRatio(2, 750000, { getItem() { throw Error(); } }).first, 2);
});

test('큰 화면은 화소를 줄여 열고, 휴대전화는 그대로 연다', () => {
  const points = 1920 * 1080, ratio = firstRatio(2, points);
  assert.ok(Math.abs(points * ratio ** 2 - 3750000) < 1);
  assert.equal(savedRatio(2, points, { getItem: () => '1.252' }).first, 1.252);
  assert.equal(firstRatio(2, 412 * 915), 2);
  assert.equal(firstRatio(1, 3840 * 2160), 1);
});
