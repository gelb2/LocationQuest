// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 계산 나누기가 감쌀 함수의 목록. 게임이 이름으로 부르는 것만 고른다.
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { batches, sprites } from '../../battle/scene.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:jobs');

export { enemies };
/** [이름, 가진 쪽, 함수들]. 안에서 부른 다른 일의 시간은 그 일에만 센다. 게임이 읽기 창구(__battle)를 열지 않은 판에서는 그 안의 것이 "나머지"에 남는다. */
export function jobsOf({ battle, renderer, open = globalThis.__battle ?? {} }) {
  const { squad, escort, rods, boards, breach } = field;
  return [
    ['전투 걸음의 나머지', battle, ['step']], ['건카메라와 표시', battle, ['picture']], ['그리기 명령', renderer, ['render']],
    ['길과 출격', field, ['refreshRoads', 'gatheringRoads', 'prepareSpawns', 'assignAttackers']], ['상판', field, ['updateDecks']], ['거리 시설', field, ['updateStreets']], ['민간 차', field, ['updateDrivers']],
    ['무너짐', field, ['finishRuins', 'ruinView', 'updateRuins']], ['나무 보이기', field, ['showTrees']], ['정리와 상태', field, ['trim', 'watch', 'status', 'placeCamera']],
    ['호위전차 분대', squad, ['step']], ['호위전차 걸음', escort, ['step']], ['호위전차 옮기기', escort?.draw, ['sync']],
    ['전광판', boards, ['step']], ['신의 지팡이', rods, ['step', 'aim']], ['돌파', breach, ['step']], ['순항 미사일', open.salvo, ['update']],
    ['유닛의 거리 단계', open.units, ['roll']], ['유닛 거두기', open.units, ['collect']], ['묶음 옮기기', batches, ['sync']], ['그림판 옮기기', sprites, ['sync']], ['지도 표시', open.navigation, ['draw']],
  ].filter(([, owner]) => owner);
}
