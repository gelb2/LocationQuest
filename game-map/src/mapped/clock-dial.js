// 정본: [타임랩스](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
// 회중시계 다이얼의 계산. 한 바퀴(360°)가 12시간이다.
const half = 720;

export const hourTurn = minute => minute % half / 2;
export const minuteTurn = minute => minute % 60 * 6;

/** 앞에서 잰 각도에서 `to` 까지 짧은 쪽으로 돈 각도. 시계 방향이 양수다. */
export const turned = (from, to) => ((to - from + 540) % 360 + 360) % 360 - 180;

/** 지금 보는 반나절에서 해가 떠 있는 구간을 12시부터 잰 분으로 `[시작, 길이]` 로 준다. */
export function sunSpan(minute, rise, set) {
  const from = minute < half ? 0 : half, start = Math.max(rise, from), end = Math.min(set, from + half);
  return [start - from, Math.max(0, end - start)];
}

/** 손가락 하나가 다이얼을 돌린 만큼을 분으로 센다. 잡은 순간과 가운데를 지나는 동안은 0이다. */
export function dialGrip() {
  let finger, angle, rest = 0, x = 0, y = 0, far = 0;
  // 가운데에서는 조금만 움직여도 각도가 크게 바뀌므로 반지름의 1/5 안은 재지 않는다.
  const angleAt = (px, py, radius) => Math.hypot(px, py) < radius * .2 ? undefined : Math.atan2(px, -py) * 180 / Math.PI;
  return {
    get held() { return finger !== undefined; },
    holds: id => finger !== undefined && id === finger,
    /** `px`·`py` 는 다이얼 가운데에서 잰 자리다. 이미 다른 손가락이 잡고 있으면 false 다. */
    take(id, px, py, radius) {
      if (finger !== undefined) return false;
      finger = id; angle = angleAt(px, py, radius); rest = 0; x = px; y = py; far = 0;
      return true;
    },
    /** 앞서 센 뒤로 간 분. 분이 안 되는 나머지는 다음에 더한다. */
    move(px, py, radius) {
      far = Math.max(far, Math.hypot(px - x, py - y));
      const next = angleAt(px, py, radius);
      if (next !== undefined && angle !== undefined) rest += turned(angle, next) * 2;
      angle = next;
      const whole = Math.trunc(rest);
      rest -= whole;
      return whole;
    },
    /** 놓는다. 돌리지 않고 눌렀다 뗐으면 true 다. */
    drop() { finger = undefined; return far < 8; },
  };
}
