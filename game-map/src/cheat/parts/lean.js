// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화면은 그대로 두고 일만 줄이는 스위치의 목록. 끄고 켜는 코드는 gate/lean-acts.js 가 모은다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lean');

export const leanListed = [
  { id: 'sky.last', name: '하늘을 불투명한 것 뒤에 그리기, 화면 같음', acts: ['skyLast'], apart: ['sky'] },
];
