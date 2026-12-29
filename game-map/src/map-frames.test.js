// 정본: [느린 기기](../../design/RENDERING-STRATEGY-CANON.md#느린-기기) · [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapFrames } from './world-real/map/frames.js';
import { refreshTime } from './world-real/map/refresh.js';

/** 탐색이나 전투 지도를 그리면서 빛·그림자 차례와 조각 마감을 기록한다. */
function play({ gap, count = 240, work = 0, battle = true, roadPending = false }) {
  const real = performance.now, log = [];
  let time = 1000, frame;
  performance.now = () => time;
  try {
    const step = () => { time += work; };
    const session = battle ? { step, camera: {} } : undefined, off = { now: undefined };
    const frames = mapFrames({
      world: {
        grow(until, surely) {
          frame.build = until - frame.began;
          frame.spare = until - time;
          frame.surely = surely;
          return true;
        },
        nextFlightTile() {},
        roadPending,
      },
      tiles: {}, cameras: { flying: false, update: step }, flight: off, hover: off, warm: { busy: false }, gate: { mark() {} }, reduced: false, marks: {},
      light: { flowing: true, flow() { frame.light = true; } }, picture: { draw(now, marks, casting) { frame.shadow = casting; } }, mode: () => ({ now: session }),
    });
    for (let i = 0; i < count; i++) {
      log.push(frame = { began: time });
      const at = time;
      frames.frame(time);
      time = at + (typeof gap === 'function' ? gap(i) : gap);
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

function expectMs(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < .01, `${label} 예상 ${expected}ms, 실제 ${actual}ms`);
}

test('탐색과 전투는 화면 갱신 간격에 맞춰 조각 마감을 줄인다', () => {
  const budgets = [[60, 7.70], [90, 5.13], [120, 3.85], [144, 3.21]];
  for (const battle of [false, true]) {
    for (const [hz, budget] of budgets) {
      const label = `${battle ? '전투' : '탐색'} ${hz}Hz`;
      const frames = play({ gap: 1000 / hz, count: 66, work: 2, battle });
      expectMs(frames[63].build, 7.70, label + ' 간격 63개');
      expectMs(frames[64].build, budget, label + ' 간격 64개');
      expectMs(frames[64].spare, budget - 2, label + ' 화면 계산 뒤');
    }
  }
});

test('빠른 화면에서 늦은 장이 나오면 조각 몫을 줄이고 제때 나오면 되돌린다', () => {
  const period = 1000 / 120;
  const frames = play({ gap: index => (index === 69 ? 2 * period : period), count: 251, work: 2 });
  expectMs(frames[69].build, 3.85, '늦기 전');
  expectMs(frames[70].build, 3.10, '늦은 장');
  expectMs(frames[129].build, 3.10, '제때 나온 장 59개');
  expectMs(frames[130].build, 3.35, '제때 나온 장 60개');
  expectMs(frames[250].build, 3.85, '기본 몫 복귀');
  assert.ok(play({ gap: 33, work: 2 }).at(-1).build <= 7.7, '늦은 장이 이어지면 더 짓지 않는다');
});

test('여유가 없는 장이 두 번 이어지면 전투의 앞길에만 1.25ms를 준다', () => {
  const timing = { gap: 1000 / 120, count: 67, work: 4 };
  const battle = play({ ...timing, roadPending: true });
  expectMs(battle[64].spare, -.15, '앞길을 기다린 첫 장');
  expectMs(battle[65].spare, 1.25, '앞길을 기다린 두 번째 장');
  expectMs(battle[66].spare, -.15, '앞길에 몫을 준 다음 장');
  expectMs(play(timing)[65].spare, -.15, '앞길 준비가 끝난 전투');
  expectMs(play({ ...timing, battle: false, roadPending: true })[65].spare, -.15, '탐색');
});

test('화면이 갱신되는 시간은 흔들리는 간격에서도 60Hz와 120Hz를 가른다', () => {
  const read = gaps => { const refresh = refreshTime(); for (let i = 0; i < 256; i++) refresh.seen(gaps[i % gaps.length]); return refresh.time; };
  assert.equal(read([17, 12, 22, 16, 18, 15]), 1000 / 60);
  assert.equal(read([33, 34, 17]), 1000 / 60);
  assert.ok(Math.abs(read([8.3, 8.4, 8.3, 16.7]) - 8.4) < .2);
  assert.equal(refreshTime().time, 1000 / 60);
});

test('갱신 간격은 64개마다 바뀌며 240Hz보다 빠르게 잡지 않는다', () => {
  const refresh = refreshTime();
  const see = (count, hz) => {
    for (let i = 0; i < count; i++) refresh.seen(1000 / hz);
  };
  see(63, 120);
  assert.equal(refresh.time, 1000 / 60);
  see(1, 120);
  expectMs(refresh.time, 1000 / 120, '120Hz 간격 64개');
  see(63, 60);
  expectMs(refresh.time, 1000 / 120, '60Hz로 바뀐 뒤 간격 63개');
  see(1, 60);
  assert.equal(refresh.time, 1000 / 60);
  see(64, 480);
  assert.equal(refresh.time, 1000 / 240);
});
