// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 전투기가 내리꽂았다가 솟구치는 길. 적 전투기(game-mode/src/enemies/jets.js)와 AS-03(precision-strike.js)이 함께 쓴다.

/** 목표를 0으로 두고 잰 처음과 끝(m), 빠르기(m/초). */
export const jetPath = { start: -245, end: 255, speed: 72 };
const clamp = value => Math.max(0, Math.min(1, value));

/** 솟구치기 시작하는 높이(m). `floor` 는 목표의 땅, `roofs` 는 길 아래 가장 높은 지붕이다. */
export const pulloutOver = (floor, roofs) => Math.max(floor + 29, 31, roofs + 8);

/** 길 위의 `p` m에서의 높이와 자세를 `out` 에 적는다. `bankSide` 는 솟구치며 기우는 쪽(-1, 1)이다. 앞머리를 숙이면 `pitch` 가 양수다. */
export function jetPose(p, pullout, bankSide, out) {
  if (p < -12) {
    const t = clamp((-12 - p) / 233);
    out.y = pullout + 104 * Math.pow(t, 1.35);
    out.pitch = .44 * Math.pow(t, .35);
    out.bank = 0;
    out.phase = p > -145 ? 'dive' : 'approach';
  } else {
    const t = clamp((p + 12) / 240);
    out.y = pullout + 135 * Math.pow(t, 1.48);
    out.pitch = -.64 * Math.min(1, t * 2.6);
    out.bank = bankSide * .42 * Math.sin(Math.min(1, t * 1.8) * Math.PI);
    out.phase = 'pullup';
  }
  return out;
}
