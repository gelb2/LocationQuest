// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 부서진 적을 그리는 방법만 바꾸는 스위치의 목록. 끄고 켜는 코드는 gate/wreck-acts.js 가 모은다. 화면은 같고 게임의 기본은 꺼진 것이다. `apart` 는 kinds.js 와 같은 뜻이다.
// 묶어 그리기와 그림 한 장(wrecks.card)은 함께 켜지 않는다. 그림은 그릴 목록에서 원래 조각을 빼고 들어가는데, 묶으면 목록에 조각이 없어 같은 잔해를 묶음과 그림이 겹쳐 그린다.
// 잔해의 그림자만 빼는 5.wreckShadow 와도 함께 켜지 않는다. 묶음의 그림자는 적과 잔해가 한 메시라 잔해만 가려 뺄 수 없다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wrecks');

export const wreckListed = [
  // 켜면 멈춘 잔해의 그림자를 건물 조각처럼 사본에 한 번만 얹는다(gate/wreck-rest.js). 게임의 기본은 장마다 다시 그리는 것이다.
  { id: 'wrecks.rest', name: '멈춘 잔해의 그림자를 한 번만 그리기, 화면 같음', acts: ['wrecksRest'] },
  // 켜면 같은 기종의 잔해를 거리 단계마다 드로우콜 하나로 그린다. 게임의 기본은 부품마다 그리는 것이다.
  { id: 'wrecks.batch', name: '부서진 적을 기종별로 묶어 그리기, 화면 같음', acts: ['wrecksBatch'], apart: ['wrecks', 'act wreckCard', 'act wreckShadow'] },
];
