import assert from 'node:assert/strict';
import test from 'node:test';
import { mirrorChoice } from './world-real/mirror-choice.js';

/** `frames` 장을 60분의 1초씩 이어 간다. */
function watch(frames = []) {
  const choice = mirrorChoice(); let now = 0;
  const step = ({ river, stream, riverShown = true, streamShown = true }) => {
    now += 1 / 60;
    choice.begin();
    for (const [away, area] of river ?? []) choice.river(away, area);
    for (const [away, area, level, range] of stream ?? []) choice.stream(away, area, level, range);
    return choice.settle(now, riverShown && Boolean(river), streamShown && Boolean(stream));
  };
  frames.forEach(step);
  return { choice, step, run(count, frame) { for (let i = 0; i < count; i++) step(frame); } };
}
const han = [[50, 14400], [170, 14400]], brook = [[20, 1400, 18]];

test('강만 보이면 거울은 늘 강에 있고 반사를 온전히 섞는다', () => {
  const { choice, step } = watch();
  for (let i = 0; i < 100; i++) { assert.equal(step({ river: han }), true); assert.deepEqual([choice.onStream, choice.strength, choice.moved], [false, 1, false]); }
  assert.equal(step({}), false);
});

test('하천만 보이면 첫 장부터 그 하천의 수면에 거울을 놓는다', () => {
  const { choice, step } = watch();
  step({ stream: brook });
  assert.deepEqual([choice.onStream, choice.level, choice.strength, choice.moved], [true, 18, 1, true]);
  step({ stream: brook });
  assert.equal(choice.moved, false);
});

test('강이 보이는 동안 작은 하천은 거울을 빼앗지 못하고, 건물에 가린 강은 하천에 내준다', () => {
  const { choice, run } = watch();
  run(60, { river: [[60, 14400]], stream: [[60, 1400, 12]] });
  assert.equal(choice.onStream, false);
  run(1, { river: han, stream: brook, riverShown: false });
  assert.deepEqual([choice.onStream, choice.strength], [true, 1]);
});

test('둘 다 보이는 채로 옮길 때는 반사를 지웠다가 띄운다', () => {
  const { choice, step, run } = watch();
  const far = { river: [[900, 14400]], stream: [[5, 3000, 12]] };
  run(30, { river: far.river });
  const seen = [];
  for (let i = 0; i < 60; i++) { step(far); seen.push([choice.onStream, choice.strength]); }
  const at = seen.findIndex(([onStream]) => onStream);
  assert.ok(at >= 15 && at <= 20, String(at));
  assert.equal(seen[at][1], 0);
  assert.equal(seen.at(-1)[1], 1);
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i][1] - seen[i - 1][1]) < .07);
});

test('흘러내리는 하천을 따라가면 거울의 높이가 튀지 않고 옮겨 간다', () => {
  const { choice, step } = watch();
  let last;
  for (let i = 0; i < 240; i++) {
    const x = i * .5;
    step({ stream: [[Math.abs(x - 0), 1400, 18], [Math.abs(x - 120), 1400, 17.2]] });
    if (last !== undefined) assert.ok(Math.abs(choice.level - last) < .05, `${last} ${choice.level}`);
    last = choice.level;
  }
  assert.ok(Math.abs(last - 17.2) < .1, String(last));
});

test('홍제천 한 칸에 수면과 높낮이가 큰 물가가 함께 들면 평평한 수면 쪽에 거울을 놓는다', () => {
  // -17_-3의 촬영점이 든 120m 칸. 거리, 넓이, 수면 높이, 칸 안의 높이 차이.
  const bed = [2.979, 3802, 20.089, .184], edges = [2.427, 3075, 19.352, 1.991];
  for (const stream of [[bed, edges], [edges, bed]]) {
    const { choice } = watch([{ stream }]);
    assert.ok(Math.abs(choice.level - bed[2]) < .1, String(choice.level));
  }
});

test('높이가 다른 두 물길이 한꺼번에 보여도 양쪽 다 반사가 사라지는 빈 높이를 쓰지 않는다', () => {
  const main = [10, 1400, 18], other = [10, 1100, 4];
  for (const stream of [[main, other], [other, main]]) {
    const { choice } = watch([{ stream }]);
    assert.equal(choice.level, 18);
  }
});
