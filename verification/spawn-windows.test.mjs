// 정본: [등장 전후의 시간](../design/BATTLE-CANON.md#웨이브)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnWindows } from './spawn-windows.mjs';

function trace(events, times = {}) {
  return {
    fields: ['at', 'ms', 'bufferData', 'linkProgram'],
    windows: events.map(frame => {
      const from = Math.max(0, frame - 30);
      return { wave: 1, group: 1, frame, from,
        frames: Array.from({ length: frame + 61 - from }, (_, i) =>
          [1000 + (from + i) * 17, times[from + i] ?? 16.7, 28, 2]) };
    }),
  };
}

test('전투 첫 무리는 0번부터 세고 겹치는 시간은 한 번만 센다', () => {
  const result = spawnWindows(trace([4, 21], { 0: 116.7, 6: 116.7 }));
  assert.equal(result.measured, 82);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.late.map(x => [x.at, x.offset, x.work.linkProgram]), [[0, -4, 2], [6, 2, 2]]);
});

test('등장 순간과 양끝을 포함하고 가까운 등장에 지연을 기록한다', () => {
  const result = spawnWindows(trace([40, 65], { 10: 50.1, 40: 25, 48: 25.1, 49: 25.1, 62: 51, 65: 25.1, 125: 51 }));
  assert.deepEqual(result.late.map(x => [x.at, x.offset]), [[10, -30], [49, 9], [62, -3], [65, 0], [125, 60]]);
  assert.deepEqual(spawnWindows(trace([40], { 10: 50, 40: 25, 100: 50 })).late, []);
});

test('첫 구간 유실도 허용하지 않고 겹치는 기록의 불일치를 찾는다', () => {
  const entry = trace([40, 65]);
  entry.windows[0].from++;
  entry.windows[0].frames.shift();
  entry.windows[1].frames[0][1] = 17;
  assert.equal(spawnWindows(entry).missing.length, 2);
  assert.equal(spawnWindows(trace([])).missing.length, 1);
  assert.equal(spawnWindows(trace([4], { 1: 0 })).missing.length, 1);
});
