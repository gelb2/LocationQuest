// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 이동 중의 기억. 정한 거리를 갈 때마다 아직 열지 않은 것 하나를 골라 둔다.
import rules from './rules.json' with { type: 'json' };
import { argosMemories } from '../copy/argos.js';

export function memoryWalk(state, random, persist, story = true) {
  const waiting = [];
  let distance = 0, last = state.recalled.at(-1);
  /** 아직 열지 않은 기억에서 하나를 고른다. 모두 열었으면 처음부터 돌고, 바로 앞의 것은 잇따라 내지 않는다. */
  function nextMemory() {
    const pool = argosMemories();
    if (pool.length && pool.every(item => state.recalled.includes(item.id))) state.recalled.length = 0;
    let left = 0;
    for (let i = 0; i < pool.length; i++) if (!state.recalled.includes(pool[i].id) && pool[i].id !== last) left++;
    let turn = Math.floor(random() * left);
    for (let i = 0; i < pool.length; i++) if (!state.recalled.includes(pool[i].id) && pool[i].id !== last && !turn--) return pool[i];
  }
  return {
    walk(metres) {
      if (!story) return;
      distance += metres;
      if (distance < rules.randomPoolIntervalM) return;
      distance %= rules.randomPoolIntervalM;
      // 말풍선이 밀려 있으면 새 기억을 쌓지 않는다. 지나간 자리의 기억이 한참 뒤에 나오지 않게 한다.
      if (waiting.length) return;
      const memory = nextMemory();
      if (memory) waiting.push(memory);
    },
    /** 골라 둔 기억을 연 것으로 적고 돌려준다. */
    take() {
      const memory = waiting.shift();
      if (memory) { state.recalled.push(last = memory.id); persist(); }
      return memory;
    },
    clear() { waiting.length = 0; },
  };
}
