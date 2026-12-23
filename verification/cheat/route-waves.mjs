// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

/** 등장도 격파도 없이 이만큼 지나면 웨이브가 끊긴 것이다(게임 시각 초). */
export const quietLimit = 150;

/** 표본을 차례로 받아 마지막 등장·격파 뒤 흐른 게임 시각을 잰다. 가장 길었던 시간을 돌려준다. */
export function watchWaves() {
  let last, longest = 0;
  return ({ clock, spawned, kills, alive, wave }) => {
    assert.ok([clock, spawned, kills].every(Number.isFinite), '등장·격파 수 누락');
    if (!last || spawned !== last.spawned || kills !== last.kills) last = { clock, spawned, kills };
    longest = Math.max(longest, clock - last.clock);
    assert.ok(clock - last.clock <= quietLimit, '등장·격파가 ' + Math.round(clock - last.clock) + '초 동안 없음: ' +
      JSON.stringify({ clock: Math.round(clock), wave, spawned, kills, alive }));
    return longest;
  };
}
