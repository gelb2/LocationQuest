// 정본: [60프레임](../../game-mode/README.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battlePace, firstRatio } from './battle/pace.js';

const ok = 1000 / 60, late = ok * 2;
/** 묶음 하나(60장) 가운데 `count` 장이 늦는다. */
const run = (pace, count, times = 1) => { for (let k = 0; k < times; k++) for (let i = 0; i < 60; i++) pace.frame(i < count ? late : ok); };

test('전투는 열다섯 장에 한 장만 늦어도 화소를 줄이고, 여유가 돌아오면 되돌린다', () => {
  const sizes = [], pace = battlePace(2, { resize: ratio => sizes.push(ratio) });
  run(pace, 60, 3); // 열린 직후는 세지 않는다
  assert.equal(pace.ratio, 2);
  run(pace, 3);
  assert.equal(pace.ratio, 2);
  run(pace, 40); run(pace, 20); run(pace, 10);
  assert.ok(pace.ratio < 1.3 && pace.ratio >= 1.1, String(pace.ratio));
  run(pace, 0, 60);
  assert.equal(pace.ratio, 2);
});

test('화소를 줄여도 늦으면 화소 탓이 아니므로 되돌린다', () => {
  const pace = battlePace(2, { resize() {} });
  run(pace, 0, 3);
  run(pace, 12); const low = pace.ratio;
  run(pace, 12); run(pace, 12);
  assert.ok(pace.ratio >= low, `${low} → ${pace.ratio}`);
});

test('가장 낮은 배율에서도 늦으면 무거운 그리기를 하나씩 내려놓는다', () => {
  const given = [], pace = battlePace(1, { resize() {}, steps: ['거울', '공기'].map(name => () => given.push(name)) });
  run(pace, 0, 3);
  run(pace, 60); run(pace, 30); run(pace, 12);
  assert.deepEqual(given, ['거울', '공기']);
});

test('큰 화면은 화소를 줄여 열고, 휴대전화는 그대로 연다', () => {
  assert.ok(Math.abs(firstRatio(2, 1728 * 1000) - 1.61) < .01);
  assert.equal(firstRatio(2, 412 * 915), 2);
  assert.equal(firstRatio(1, 3840 * 2160), 1);
});
