// 정본: [정밀공습](../../../design/BATTLE-CANON.md#정밀공습)
// AS-03 전용 저고도 소사 길. 타격선의 연직면 위에서 내려오며 쏘고, 낮게 지나 솟구친다. 적 전투기의 길과 따로다.

/** `start`·`end` 는 타격선 가운데에서 잰 진행 거리(m), `speed` 는 m/초다. `low` 는 가장 낮을 때 땅 위 높이,
 * `enter`·`climb` 은 두 끝에서 `low` 위로 더 높은 값, `pull` 은 솟구치기 시작하는 자리다. `bank` 는 가장 크게 기우는 각(rad)이다.
 * 길 아래 지붕은 `over` 만큼 띄워 넘고, `step` 마다 반지름 `wide` 안을 본다. `wide` 는 반날개 9.42m 와 여유, 표본 사이의 반을 담는다. */
export const flight = { start: -245, end: 255, speed: 72, low: 14, enter: 130, pull: 20, climb: 160, bank: .42, over: 4, wide: 10.8, step: 8 };
/** 기체가 사라지는 시각(초). */
export const gone = (flight.end - flight.start) / flight.speed;

/** `p` m 에서 가장 낮은 높이보다 얼마나 위인지(m). */
export function riseAt(p) {
  const { start, end, enter, pull, climb } = flight;
  if (p < 0) return enter * (p / start) ** 2;
  return p > pull ? climb * ((p - pull) / (end - pull)) ** 2 : 0;
}
/** `riseAt` 의 기울기. 내려갈 때 음수다. */
export function slopeAt(p) {
  const { start, end, enter, pull, climb } = flight;
  if (p < 0) return 2 * enter * p / (start * start);
  return p > pull ? 2 * climb * (p - pull) / (end - pull) ** 2 : 0;
}
/** 길 위에서 가장 빠를 때의 속도(m/초). 건물 가림 판정의 여유에 쓴다. */
export const fastest = flight.speed * Math.hypot(1, Math.max(-slopeAt(flight.start), slopeAt(flight.end)));

/** 길 위 `p` m 의 높이와 자세를 `out` 에 적는다. `base` 는 가장 낮은 높이, `side` 는 기우는 쪽(-1, 1)이다.
 * 앞머리를 숙이면 `pitch` 가 양수다. 사격하는 구간에서는 기울지 않아 총구가 타격선의 연직면에 남는다. */
export function flightPose(p, base, side, out) {
  const { end, pull, bank } = flight;
  out.y = base + riseAt(p);
  out.pitch = -Math.atan(slopeAt(p));
  out.bank = p <= pull ? 0 : side * bank * Math.sin(Math.min(1, (p - pull) / (end - pull) * 1.8) * Math.PI);
  return out;
}
