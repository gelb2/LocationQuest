// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

/** 등장도 격파도 없이 이만큼 지나면 웨이브가 끊긴 것이다(게임 시각 초). */
export const quietLimit = 150;

const sides = { ground: '지상', air: '공중' };

/** 표본을 차례로 받아 지상과 공중마다 마지막 등장·격파 뒤 흐른 게임 시각을 잰다. 가장 길었던 시간을 돌려준다. */
export function watchWaves() {
  const last = {};
  let longest = 0;
  return ({ clock, ground, air, alive, wave }) => {
    for (const [side, name] of Object.entries(sides)) {
      const { spawned, kills } = { ground, air }[side] ?? {};
      assert.ok([clock, spawned, kills].every(Number.isFinite), name + ' 등장·격파 수 누락');
      const seen = last[side];
      if (!seen || spawned !== seen.spawned || kills !== seen.kills) last[side] = { clock, spawned, kills };
      const quiet = clock - last[side].clock;
      longest = Math.max(longest, quiet);
      assert.ok(quiet <= quietLimit, name + ' 등장·격파가 ' + Math.round(quiet) + '초 동안 없음: ' +
        JSON.stringify({ clock: Math.round(clock), wave, spawned, kills, alive }));
    }
    return longest;
  };
}
