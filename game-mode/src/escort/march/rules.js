// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 이동의 값과 각도 계산.
export const march = Object.freeze({
  ring: [16, 22], hold: [11, 28],     // 십자 자리의 거리(m)와 그 자리를 그대로 지키는 범위
  // 교전 중에는 산개와 집결을 번갈아 한다. 한 대마다 거리(m), 십자 방향에서 벗어나는 각도(도), 속도 배율을 따로 뽑고, `again` 초마다 다시 뽑는다. `lasts` 는 그 대형이 이어지는 시간(초)이다.
  spread: Object.freeze({ reach: [18, 26], aside: 40, gait: [.6, 1], again: [3, 7], lasts: [9, 14] }),
  gather: Object.freeze({ reach: [14, 17], aside: 12, gait: [.75, 1], again: [3, 5], lasts: [4, 7] }),
  chaseFrom: 45, chaseTo: 28,         // 이보다 멀면 빨라지고, 이 안에 들면 원래 속도로 돌아온다
  chase: 1.5,                          // 빨라졌을 때 우리 전차 최고 속도의 배율
  lead: 1.2, keepUp: [4, 20, 1.5],     // 우리 전차가 달릴 때 앞질러 잡는 시간(초). 자리에서 4~20m 뒤처지면 속도를 1.5배까지 올린다
  convoy: 3, coast: .5,                // 우리 전차가 1.2초에 이만큼(m) 넘게 갈 때, 뒤쪽 자리로는 돌아가지 않고 우리 전차의 이 배율 속도로 앞을 보고 가며 기다린다
  turn: 1.2, gain: 6, brake: 12,      // 도는 빠르기(rad/초), 가속과 감속(m/초²)
  think: .5, stuckFor: 4, forceFor: 6, // 길을 다시 정하는 간격, 막혔다고 보는 시간, 그 뒤 곧장 밀고 가는 시간(초)
  close: 10,                           // 자리가 찼을 때 우리 전차 앞 이만큼(m)까지 곧장 갈 수 있으면 도로로 돌지 않고 기다린다
  rejoin: 30, direct: 160,             // 지나온 길로 되돌아가는 거리와, 우리 전차까지 곧장 갈 수 있는지 살피는 거리(m)
  lost: 4, land: 30,                   // 곧장 갈 수 없을 만큼 멀어진 채 화면 밖에 있으면 이 시간(초) 뒤 우리 전차가 지나온 길로 옮긴다. 우리 전차에서 떨어질 거리(m)
  half: 1.62,                          // 궤도 사이 거리의 절반(m)
  floor: 2.4, step: 1.4,               // 이보다 높이가 다르면 다른 층으로 보고, 마른땅에서 이보다 큰 단차는 넘지 않는다(m)
  detour: 60,                          // 아래층의 우리 전차까지 발자국을 따라가는 길이 곧은 거리보다 이만큼 넘게 길면 그 자리에서 내려선다(m)
});
/** 앞뒤 두 원으로 본 차체. 두 원을 합친 길이 8m, 폭 4.8m 다. */
export const body = Object.freeze({ at: 1.6, r: 2.4, round: 3.2, tank: 6.2 });
/** 물과 물가의 땅을 재는 궤도 네 끝. 땅의 기울기를 재는 자리(roads.js 의 seat)와 같은 길이다. */
export const feet = [[march.half, 2.6], [-march.half, 2.6], [march.half, -2.6], [-march.half, -2.6]];
export const sides = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180].map(degrees => degrees * Math.PI / 180);
export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const between = ([low, high]) => low + Math.random() * (high - low);
