// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 바꾸는 스위치의 목록. 켜고 끄는 코드는 gate/lod-acts.js 다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod');

export const lodListed = [
  { id: 'units.eye', name: '적과 부서진 적의 LOD를 카메라와의 거리로 고르기', acts: ['unitEye'], apart: ['enemies', 'wrecks'] },
  { id: 'wrecks.lowest', name: '부서진 적을 늘 가장 단순한 LOD로 그리기', acts: ['wreckLowest'], apart: ['wrecks', 'act unitEye', 'act wreckHalf'] },
  { id: 'wrecks.half', name: '부서진 적의 LOD가 바뀌는 거리를 절반으로', acts: ['wreckHalf'], apart: ['wrecks', 'act unitEye'] },
  { id: 'enemies.lowest', name: '살아 있는 적을 늘 가장 단순한 LOD로 그리기', acts: ['foeLowest'], apart: ['enemies', 'act unitEye', 'act foeHalf'] },
  { id: 'enemies.half', name: '살아 있는 적의 LOD가 바뀌는 거리를 절반으로', acts: ['foeHalf'], apart: ['enemies', 'act unitEye'] },
];
