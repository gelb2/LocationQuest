// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량) · [신호와 차량](../../../design/GRAPHICS-RENDERING-CANON.md#신호와-차량)
// 앞차와의 간격으로 속도를 정한다(IDM). 탐색의 교통과 전투의 민간 차량이 함께 쓴다.

/** 멈춘 간격(m), 시간 간격(초), 가속, 편한 감속(m/s²). 속도 지수는 4다. */
export const following = Object.freeze({ gap: 2.5, headway: 1.2, accel: 2.4, brake: 3.5 });

/** 앞차까지의 간격 `gap`, 앞차보다 빠른 만큼 `closing` 에서 낼 가속도. */
export function idm(v, want, gap, closing, rules = following) {
  const { accel, brake } = rules, hold = rules.gap + Math.max(0, v * rules.headway + v * closing / (2 * Math.sqrt(accel * brake)));
  return Math.max(-9, accel * (1 - (v / want) ** 4 - (hold / Math.max(.1, gap)) ** 2));
}
