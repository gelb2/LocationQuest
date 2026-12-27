// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 바꾸는 스위치의 목록. 켜고 끄는 코드는 gate/lod-acts.js 다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod');

export const lodListed = [
  { id: 'units.eye', name: '적과 부서진 적의 LOD를 카메라와의 거리로 고르기', acts: ['unitEye'], apart: ['enemies', 'wrecks'] },
];
