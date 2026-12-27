// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 부서진 적을 그리는 방법을 바꾸는 스위치를 모은다. 빼는 것이 없으므로 켜 둔 장마다 센다.
// 기종별로 묶어 그리는 코드는 게임의 유닛 쪽에 있다. 재기 전까지 게임에 넣지 않으므로, 그 코드가 없는 판에서는 wrecks.batch 가 없는 스위치로 나온다.
import { drawn } from '../../battle/scene.js';
import { openWreckRest } from './wreck-rest.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wreck-acts');
/** `acts` 는 지금 켠 일, `hide` 는 지금 그리지 않는 종류의 묶음이다. `unitShade` 는 움직이는 전투 물체의 그림자(battle/shadow.js)다. */
export function openWreckActs({ acts, hide, count, unitShade }) {
  // 묶음은 창구가 열려 있는 동안에만 그릴 목록과 그림자에 끼어든다. 유닛은 게임이 검사용으로 내놓은 `__battle.units` 다.
  const units = globalThis.__battle?.units, grouping = units?.grouping, undo = units?.drawWith?.(drawn, unitShade), rests = openWreckRest(unitShade);
  function changed() {
    const batch = Boolean(undo) && acts.has('wrecksBatch'), rest = acts.has('wrecksRest');
    if (grouping) {
      grouping.wrecks = batch;
      grouping.rest = rest;
      for (const kind of Object.keys(grouping.hidden)) grouping.hidden[kind] = hide.has(kind);
    }
    // 묶은 잔해의 그림자는 묶음이 스스로 쉬게 한다.
    if (!rest || batch) rests.close();
  }
  return {
    /** 이 판에서 켤 수 있는 일인가. 여기 일이 아니면 undefined. */
    has: name => name === 'wrecksBatch' ? Boolean(undo) : undefined,
    ready() {},
    changed,
    /** 그릴 목록을 만든 뒤 한 장에 한 번 부른다. */
    step() {
      const batch = grouping?.wrecks;
      if (acts.has('wrecksRest')) count('wrecksRest', batch ? grouping.resting : rests.step());
      if (batch) count('wrecksBatch');
    },
    close() {
      rests.close();
      if (grouping) {
        Object.assign(grouping, { wrecks: false, rest: false });
        for (const kind of Object.keys(grouping.hidden)) grouping.hidden[kind] = false;
      }
      undo?.();
    },
  };
}
