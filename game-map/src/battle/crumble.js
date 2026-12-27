// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 건물 하나의 파괴가 지나는 길: 멀쩡함 → 떼어짐 → 금 감 → 기움 → 무너짐 → 잔해 → 가루. 포탄과 밀기는 이 길을 앞으로만 민다.
// 전투가 부르는 이름은 여기서만 field 에 적는다. 밀기(crumble-push), 무너짐(crumble-fall), 갈기(crumble-grind)는 서로 부르지 않고 먼지(crumble-dust)와 윤곽(crumble-outline)만 쓴다.
import { field } from '../../../game-mode/src/field/hook.js';
import { armorChipper, chip, floorDust, wreckDust } from './crumble-dust.js';
import { buildingFalls } from './crumble-fall.js';
import { grind } from './crumble-grind.js';
import { buildingPush } from './crumble-push.js';

export function wireCrumble() {
  const falls = buildingFalls(), push = buildingPush();
  Object.assign(field, {
    ram: push.ram, breakInto: push.breakInto, chip, floorDust, wreckDust, armorChips: armorChipper(),
    crash: falls.crash, fallCounts: falls.counts, fallingNow: falls.falling, endFall: falls.endOne, endFalls: falls.endAll,
    updateCrumble(dt) { falls.settle(dt); if (field.tick % 2 === 0) grind(); },
    clearCrumble() { falls.clear(); push.clear(); },
  });
}
