// 정본: [60프레임](../../design/BATTLE-CANON.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battlePace, firstRatio, savedRatio, touchPace, touchRatio } from './battle/pace.js';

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
  assert.deepEqual(sizes, [2, 1.8]);
  assert.equal(savedRatio(2, 750000, storage).first, 2);
  assert.equal(savedRatio(2, 3e6, storage).first, firstRatio(2, 3e6));
  assert.equal(savedRatio(2, 750000, { getItem() { throw Error(); } }).first, 2);
});

test('큰 화면은 화소를 줄여 연다', () => {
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

test('터치 기기는 휴대전화 90만, 태블릿 144만 화소 안에서 열고 방향이 바뀌어도 같다', () => {
  const pixels = (sharp, width, height) => Math.round(width * height * touchRatio(sharp, width, height) ** 2);
  assert.equal(pixels(2, 746, 420), 900_000);
  assert.equal(pixels(2, 420, 746), 900_000);
  assert.equal(pixels(2, 1194, 791), 1_440_000);
  assert.equal(touchRatio(2, 640, 300), 2);
  assert.equal(touchRatio(1, 1400, 1000), 1);
});

test('터치 기기는 뜨거워져 다시 느려지면 1배까지 이어서 줄인다', () => {
  let time = 0;
  const cost = ratio => 14 + (time > 120_000 ? 14 : time > 60_000 ? 5 : 0) * ratio * ratio, play = pace => { while (time < 300_000) { const gap = Math.max(ok, cost(pace.ratio)); pace.frame(gap); time += gap; } return pace.ratio; };
  const desktop = play(battlePace(1.6, () => {}));
  time = 0;
  assert.equal(play(battlePace(1.6, () => {}, touchPace)), 1);
  assert.ok(desktop > 1);
});

test('줄여도 그대로여서 멈춘 뒤에는 20% 더 느려질 때만 다시 줄인다', () => {
  let time = 0;
  const sizes = [], pace = battlePace(2, ratio => sizes.push(Number(ratio.toFixed(2))), { most: Infinity });
  const play = (until, gap) => { while (time < until) { pace.frame(gap); time += gap; } };
  play(60_000, 28);
  assert.deepEqual(sizes, [2, 1.8]);
  play(90_000, 32);
  assert.deepEqual(sizes, [2, 1.8]);
  play(100_000, 40);
  assert.equal(sizes.length, 3);
});

test('터치 기기는 초당 34장이면 느린 만큼 한 번에 낮춰 8초 안에 20ms 안으로 들어온다', () => {
  let time = 0, steady;
  const sizes = [], pace = battlePace(2, ratio => { sizes.push(Number(ratio.toFixed(2))); steady = time; }, touchPace);
  while (time < 60_000) { const gap = Math.max(ok, 6 + 5.8 * pace.ratio ** 2); pace.frame(gap); time += gap; }
  assert.deepEqual(sizes, [2, 1.51]);
  assert.ok(6 + 5.8 * pace.ratio ** 2 < 20 && steady < 8000, `${Math.round(steady)}ms`);
});

test('터치 기기는 화소를 줄여도 빨라지지 않으면 줄이기 전 배율로 돌리고 그 값을 저장한다', () => {
  const play = (cost, first, seconds = 60) => {
    let time = 0, saved;
    const sizes = [], pace = battlePace(2, ratio => sizes.push(Number(ratio.toFixed(2))), { first, save: value => { saved = Number(value.toFixed(2)); }, ...touchPace });
    while (time < seconds * 1000) { const gap = cost(pace.ratio, time); pace.frame(gap); time += gap; }
    return { sizes, saved };
  };
  // 갤럭시: 프로세서가 한 장 30ms 를 쓴다. 1배까지 내린 마지막 칸도 되돌린다.
  assert.deepEqual(play(() => 30, 2), { sizes: [2, 1.5, 2], saved: 2 });
  assert.deepEqual(play(() => 30, 1.2), { sizes: [1.2, 1, 1.2], saved: 1.2 });
  // 전투가 커져 20% 넘게 느려지면 한 번 더 시험하고 돌린다.
  assert.deepEqual(play((_, time) => time < 30_000 ? 30 : 38, 2).sizes, [2, 1.5, 2, 1.5, 2]);
  // 아이폰: 화소가 속도를 정한다(1배 27ms, 1.5배 38ms, 2배 57ms).
  assert.deepEqual(play(ratio => 17 + 10 * ratio * ratio, 2), { sizes: [2, 1.5, 1.13, 1], saved: 1 });
});
