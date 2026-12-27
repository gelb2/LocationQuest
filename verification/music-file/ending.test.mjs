// 정본: [사운드트랙 검사](../../design/BATTLE-CANON.md#음악-플레이어)
import assert from 'node:assert/strict';
import test from 'node:test';
import { songEnding, songGap } from './ending.js';

const FLOOR = .01, STEP = 1 / 32768;
/** 끝 1초. `level(t)` 는 곡의 끝에서 t초 앞의 크기(16비트 칸)다. 두 소리길은 조금 다르다. */
const ending = (rate, level) => [0, 1].map(side => Float32Array.from({ length: rate }, (_, i) => level((rate - i) / rate) * STEP * Math.SQRT2 * Math.sin(i * (.05 + side * .01))));
/** 앞 곡의 끝에 곧바로 다음 곡을 잇는다. */
const heard = (known, rate, { cut = 0, zero = 0, gap = 0 } = {}) => {
  const count = known[0].length, kept = count - Math.round(cut * rate), start = kept + Math.round(gap * rate);
  const played = known.map(side => { const all = new Float32Array(start + rate); all.set(side.subarray(0, kept)); if (zero) all.fill(0, count - Math.round(zero * rate), count); for (let i = 0; i < rate; i++) all[start + i] = .1 * Math.sin(i * .03); return all; });
  return { played, next: start };
};
const judge = (known, rate, how) => { const { played, next } = heard(known, rate, how); return { ...songEnding(known, played, 0, rate, FLOOR), gap: songGap(0, known[0].length, next, rate) }; };
const fading = t => 20 * t + .02, silent = t => t > .3 ? 40 * (t - .3) : 0;

for (const rate of [44_100, 48_000]) {
  test(`${rate}Hz: 끝까지 나온 곡은 여운도 무음도 통과한다`, () => {
    const loud = judge(ending(rate, fading), rate), still = judge(ending(rate, silent), rate);
    assert.deepEqual([loud.lost, loud.stray, loud.reverb, loud.gap], [[], [], 0, 0]);
    assert.deepEqual([still.lost, still.stray, still.gap], [[], [], 0]);
    assert.equal(still.reverb, 300);
  });
  test(`${rate}Hz: 여운의 마지막 0.1초만 0이 되어도 그 자리를 짚는다`, () => {
    const { lost, gap } = judge(ending(rate, fading), rate, { zero: .1 });
    assert.deepEqual(lost, [100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
    assert.equal(gap, 0);
  });
  test(`${rate}Hz: 마지막 0.1초가 잘리고 다음 곡이 당겨지면 무음으로 끝나는 곡도 잡는다`, () => {
    for (const level of [fading, silent]) {
      const { gap, lost, stray } = judge(ending(rate, level), rate, { cut: .1 });
      assert.ok(Math.abs(gap + .1) < 1e-3, String(gap));
      assert.equal(lost.length + stray.length, 10);
    }
  });
  test(`${rate}Hz: 원래 0인 자리가 0으로 남은 것은 빠진 것이 아니다`, () => {
    const { lost, stray } = judge(ending(rate, silent), rate, { zero: .1 });
    assert.deepEqual([lost, stray], [[], []]);
  });
  test(`${rate}Hz: 곡 사이가 벌어진 것은 잘린 것이 아니다`, () => {
    const { lost, gap } = judge(ending(rate, fading), rate, { gap: .2 });
    assert.deepEqual(lost, []);
    assert.ok(Math.abs(gap - .2) < 1e-3);
  });
}

test('한쪽 소리길만 빠져도 잡는다', () => {
  const rate = 44_100, known = ending(rate, fading), { played } = heard(known, rate);
  played[1].fill(0, rate - 4410, rate);
  assert.equal(songEnding(known, played, 0, rate, FLOOR).lost.length, 10);
});
test('녹음이 곡의 끝보다 짧으면 여운이 빠진 것으로 본다', () => {
  const rate = 48_000, known = ending(rate, fading);
  assert.equal(songEnding(known, known.map(side => side.subarray(0, rate - 4800)), 0, rate, FLOOR).lost.length, 10);
});
