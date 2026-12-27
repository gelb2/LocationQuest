// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 유닛을 그리는 방법만 바꾸는 스위치의 목록. 끄고 켜는 코드는 gate/wreck-acts.js 가 모은다. 화면은 같고, 켜면 게임이 아끼던 것을 다시 그린다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wrecks');

export const wreckListed = [
  { id: 'wrecks.loose', name: '부서진 적을 묶지 않고 부품마다 그리기, 화면 같음', acts: ['wreckLoose'], apart: ['wrecks', 'act wreckCard'] },
  { id: 'enemies.loose', name: '살아 있는 적을 묶지 않고 부품마다 그리기, 화면 같음', acts: ['foeLoose'], apart: ['enemies', 'act foeCard'] },
  { id: 'wrecks.recast', name: '멈춘 잔해의 그림자를 매 장 다시 그리기, 화면 같음', acts: ['wreckRecast'], apart: ['wrecks', 'act wreckShadow'] },
  { id: 'units.shadeAll', name: '화면에 닿지 않는 적과 잔해의 그림자도 그리기, 화면 같음', acts: ['shadeAll'], apart: ['unitShade'] },
];
