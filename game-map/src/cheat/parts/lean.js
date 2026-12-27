// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화면은 그대로 두고 일만 줄이는 스위치의 목록. 끄고 켜는 코드는 gate/lean-acts.js 가 모은다. `apart` 는 kinds.js 와 같은 뜻이다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lean');

export const leanListed = [
  { id: 'sky.last', name: '하늘을 불투명한 것 뒤에 그리기, 화면 같음', acts: ['skyLast'], apart: ['sky'] },
  { id: 'glow.mips', name: '번짐의 줄인 그림을 셋만 직접 그리기, 홀수 크기에서 색 끝자리가 다름', acts: ['glowMips'], apart: ['act glowGone', 'act glowJoined', 'act bloom', 'act finish'] },
  { id: 'edges.flat', name: '가장자리 다듬기에서 평평한 화소는 네 번 덜 읽기(MSAA 없는 화면만), 색 끝자리가 다름', acts: ['edgesFlat'], apart: ['act glowGone', 'act glowJoined', 'act finish', 'act edges'] },
  { id: 'shadow.dirty', name: '유닛이 멈춘 장은 그림자를 다시 얹지 않기, 3cm 안의 떨림은 멈춘 것으로 봄', acts: ['shadowDirty'], apart: ['act shadow'] },
  { id: 'idle.lists', name: '멈춘 잔해와 쓰지 않는 절단 자리를 매 장 훑지 않기, 화면 같음', acts: ['idleLists'], apart: ['act effectSync'] },
  { id: 'desk.span', name: '맥에서도 1화소보다 좁은 면을 빼기(휴대폰의 첫 화면과 같은 규칙), 가는 선이 조금 달라짐', acts: ['deskSpan'] },
  { id: 'draw.first', name: '그림을 먼저 보내고 전투를 그 뒤에 셈하기, 화면이 한 장 늦음', acts: ['drawFirst'] },
  { id: 'wall.pow', name: '벽 색의 거듭제곱을 화소 대신 꼭짓점에서 셈하기, 화면 같음', acts: ['wallPow'], apart: ['walls'] },
  { id: 'cloud.core', name: '신의 지팡이 구름의 불투명한 가운데를 깊이에 먼저 적기, 화면 같음', acts: ['cloudCore'], apart: ['rodCloud'] },
  { id: 'ground.dry', name: '물에서 8m 넘게 떨어진 땅을 화소를 버리는 명령 없이 그리기, 화면 같음', acts: ['groundDry'], apart: ['ground', 'act cutEdge', 'act cutBoth'] },
  { id: 'walls.skip', name: '벽에서 0이 곱해지는 창과 커튼, 때와 결의 셈을 하지 않기, 화면 같음', acts: ['wallSkip'], apart: ['walls'] },
  { id: 'cover.skip', name: '옅어질 수 없는 자리의 무너진 조각과 남은 벽을 화소를 버리는 명령 없이 그리기, 화면 같음', acts: ['coverSkip'], apart: ['ruins', 'act cover'] },
];
