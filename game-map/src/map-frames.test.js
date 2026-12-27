// 정본: [느린 기기](../../design/RENDERING-STRATEGY-CANON.md#느린-기기) · [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapFrames } from './world-real/map/frames.js';
import { refreshTime } from './world-real/map/refresh.js';

/** 전투 중인 지도를 `gap`ms 간격으로 `count`장 그린다. 장마다 빛을 옮겼는지, 그림자 칸을 그렸는지, 지도를 언제까지 짓는지 적는다. */
function play({ gap, count = 240, work = 0 }) {
  const real = performance.now, log = [];
  let time = 1000, frame;
  performance.now = () => time;
  try {
    const session = { step() { time += work; }, camera: {} }, off = { now: undefined };
    const frames = mapFrames({
      world: { grow(until, surely) { frame.build = until - frame.began; frame.surely = surely; return true; }, nextFlightTile() {}, roadPending: false },
      tiles: {}, cameras: { flying: false }, flight: off, hover: off, warm: { busy: false }, gate: { mark() {} }, reduced: false, marks: {},
      light: { flowing: true, flow() { frame.light = true; } }, picture: { draw(now, marks, casting) { frame.shadow = casting; } }, mode: () => ({ now: session }),
    });
    for (let i = 0; i < count; i++) {
      log.push(frame = { began: time });
      const at = time;
      frames.frame(time);
      time = at + gap;
    }
  } finally { performance.now = real; }
  return log;
}
const spaces = (log, key) => log.flatMap((frame, i) => frame[key] ? [i] : []).map((at, i, all) => i ? at - all[i - 1] : 0).slice(1);

test('제때 나온 장에서는 햇빛과 그림자 칸이 두 장에 한 번씩 고르게 바뀌고, 늦은 장에서는 일곱 장까지 쉰다', () => {
  for (const [gap, work, every] of [[1000 / 60, 5, 2], [24, 12, 16], [50, 30, 16]]) {
    const log = play({ gap, work });
    for (const key of ['light', 'shadow']) assert.deepEqual([...new Set(spaces(log, key))], [every], `${gap.toFixed(0)}ms ${key}`);
    assert.ok(log.every(frame => !(frame.light && frame.shadow)), '한 장에 둘을 함께 하지 않는다');
  }
});

test('빠른 화면에서는 지도를 짓는 몫이 그 화면의 한 장에 맞춰 줄어든다', () => {
  const last = (gap, work = 2) => play({ gap, work }).at(-1).build;
  assert.ok(Math.abs(last(1000 / 60) - 7.7) < .01, '60Hz에서는 지금 값 그대로다');
  assert.ok(last(1000 / 120) < 1000 / 120 / 2, '120Hz에서 한 장의 절반을 넘기지 않는다');
  assert.ok(last(33) <= last(1000 / 60), '늦은 장이 이어지면 더 짓지 않는다');
});

test('화면이 갱신되는 시간은 흔들리는 간격에서도 60Hz와 120Hz를 가른다', () => {
  const read = gaps => { const refresh = refreshTime(); for (let i = 0; i < 256; i++) refresh.seen(gaps[i % gaps.length]); return refresh.time; };
  assert.equal(read([17, 12, 22, 16, 18, 15]), 1000 / 60);
  assert.equal(read([33, 34, 17]), 1000 / 60);
  assert.ok(Math.abs(read([8.3, 8.4, 8.3, 16.7]) - 8.4) < .2);
  assert.equal(refreshTime().time, 1000 / 60);
});
