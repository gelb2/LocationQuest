// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 바꾸는 스위치의 목록. 켜고 끄는 코드는 gate/lod-acts.js 가 연다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod');

export const lodListed = [
  { id: 'wrecks.lowest', name: '부서진 적을 늘 가장 단순한 LOD로 그리기', acts: ['wreckLowest'], apart: ['wrecks', 'act wreckHalf'] },
  { id: 'wrecks.half', name: '부서진 적의 LOD가 바뀌는 거리를 절반으로', acts: ['wreckHalf'], apart: ['wrecks'] },
  { id: 'wrecks.card', name: '멀리 있는 부서진 적을 미리 찍은 그림 한 장으로', acts: ['wreckCard'], apart: ['wrecks', 'act wreckLowest', 'act wreckHalf'] },
  { id: 'enemies.lowest', name: '살아 있는 적을 늘 가장 단순한 LOD로 그리기', acts: ['foeLowest'], apart: ['enemies', 'act foeHalf'] },
  { id: 'enemies.half', name: '살아 있는 적의 LOD가 바뀌는 거리를 절반으로', acts: ['foeHalf'], apart: ['enemies'] },
  { id: 'enemies.card', name: '멀리 있는 살아 있는 적을 미리 찍은 그림 한 장으로', acts: ['foeCard'], apart: ['enemies', 'act foeLowest', 'act foeHalf'] },
  { id: 'units.model', name: '멀리 있는 적과 잔해를 그림판 대신 가장 단순한 모형으로(게임의 임포스터 끄기)', acts: ['unitModel'], apart: ['enemies', 'wrecks', 'act foeLowest', 'act foeHalf', 'act foeCard', 'act wreckLowest', 'act wreckHalf', 'act wreckCard'] },
  { id: 'escorts.lowest', name: '호위전차를 늘 가장 단순한 모형으로 그리기', acts: ['escortLowest'], apart: ['escorts', 'act escortHalf'] },
  { id: 'escorts.half', name: '호위전차의 LOD와 그림판이 바뀌는 거리를 절반으로', acts: ['escortHalf'], apart: ['escorts'] },
  { id: 'escorts.card', name: '호위전차를 어느 거리에서나 그림판으로 그리기', acts: ['escortCard'], apart: ['escorts', 'act escortLowest', 'act escortHalf'] },
  // 아래는 60m보다 먼 화소의 셈을 줄이거나 건물에 가린 화소를 칠하지 않는 것이다(gate/repaint.js, gate/solid-order.js).
  { id: 'walls.far', name: '60m보다 먼 벽의 때와 얼룩, 결을 읽지 않고 평균값으로', acts: ['wallFar'], apart: ['walls'] },
  { id: 'walls.glass', name: '60m보다 먼 창에 비친 하늘을 읽지 않고 사방의 하늘빛으로', acts: ['wallGlass'], apart: ['walls'] },
  { id: 'solid.first', name: '건물의 깊이를 먼저 적어 가려진 땅과 벽을 칠하지 않기, 화면 같음', acts: ['solidFirst'], apart: ['walls', 'roofs', 'named', 'act solidNear'] },
  { id: 'solid.near', name: '건물을 맨 먼저, 가까운 것부터 그리기, 깊이가 같은 면은 앞뒤 차례가 바뀜', acts: ['solidNear'], apart: ['walls', 'roofs', 'named'] },
  { id: 'ground.fine', name: '42m보다 먼 땅도 가는 결과 잔디, 요철, 보도블록까지 읽기(먼 재질로 나누기 전)', acts: ['groundFine'], apart: ['ground'] },
  // 나무와 거리 소품(gate/tree-acts.js, gate/far-props.js).
  { id: 'trees.fold', name: '모형으로 바뀐 나무 자리에 남아 화소마다 버려지는 그림을 접기, 화면 같음', acts: ['treeFold'], apart: ['trees', 'act treeCard'] },
  { id: 'trees.half', name: '나무 모형을 그리는 거리를 절반으로', acts: ['treeHalf'], apart: ['trees'] },
  { id: 'trees.card', name: '나무를 모두 미리 찍은 그림 한 장으로', acts: ['treeCard'], apart: ['trees', 'act treeHalf'] },
  { id: 'trees.far', name: '60m보다 먼 나무의 그림을 네 번 대신 한 번만 읽기', acts: ['treeFar'], apart: ['trees'] },
  { id: 'props.half', name: '224m까지 그리는 거리 소품과 간판, 차, 난간을 112m까지만', acts: ['propHalf'], apart: ['props', 'signs', 'cars', 'walls', 'bridges', 'roads', 'rails'] },
];
