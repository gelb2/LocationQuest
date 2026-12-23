// 정본: [60프레임](../../design/BATTLE-CANON.md#60프레임)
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

test('모든 장이 늦는 기기도 한 장의 시간이 줄면 이어서 낮추고, 줄지 않으면 멈춘다', () => {
  const slow = (cost, seconds) => {
    const sizes = [], pace = battlePace(2, ratio => sizes.push(Number(ratio.toFixed(3))));
    for (let time = 0; time < seconds * 1000;) { const gap = cost(pace.ratio); pace.frame(gap); time += gap; }
    return sizes;
  };
  assert.deepEqual(slow(ratio => 10 + 13 * ratio * ratio, 90), [2, 1.5, 1.125, 1.012]);
  assert.deepEqual(slow(() => 60, 90), [2, 1.5]);
});

test('줄여도 늦은 장이 그대로면 멈추고 마지막 값을 다음 전투에서 쓴다', () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const sizes = [], pace = battlePace(2, ratio => sizes.push(ratio), savedRatio(2, 750000, storage));
  run(pace, 0, 3);
  run(pace, 12, 30);
  run(pace, 0, 30);
  run(pace, 40, 30);
  assert.deepEqual(sizes, [2, 1.8]);
  assert.equal(savedRatio(2, 750000, storage).first, 2);
  assert.equal(savedRatio(2, 3e6, storage).first, firstRatio(2, 3e6));
  assert.equal(savedRatio(2, 750000, { getItem() { throw Error(); } }).first, 2);
});

test('큰 화면은 화소를 줄여 열고, 휴대전화는 그대로 연다', () => {
  const points = 1920 * 1080, ratio = firstRatio(2, points);
  assert.equal(ratio, 1.5);
  assert.equal(savedRatio(2, points, { getItem: () => '1.3' }).first, ratio);
  assert.equal(firstRatio(2, 412 * 915), 2);
  assert.equal(firstRatio(1, 3840 * 2160), 1);
});

test('전투를 다시 열 때 정상 속도의 배율을 한 단계씩 되찾는다', () => {
  const points = 1920 * 1080;
  let prior = '1';
  const storage = { getItem: () => prior, setItem: (_, value) => { prior = String(value); } };
  const sizes = [];
  const pace = battlePace(2, ratio => sizes.push(ratio), savedRatio(2, points, storage));
  assert.deepEqual(sizes, [1.2]);
  run(pace, 0, 3);
  assert.equal(prior, '1');
  run(pace, 0, 20);
  assert.equal(prior, '1.2');
  assert.deepEqual(sizes, [1.2]);
  const next = savedRatio(2, points, storage);
  assert.equal(next.first, 1.44);
  run(battlePace(2, () => {}, next), 0, 4);
  assert.equal(savedRatio(2, points, storage).first, 1.5);
});
