// 정본: [명령 메뉴](../../../design/BATTLE-CANON.md#명령-메뉴)
/** 칸을 눌러 화면이 바뀐 뒤 이 시간(ms) 안에 짚은 누름은 앞 화면을 두 번 누른 것이다. */
export const SETTLE_MS = 350;
const strokePx = 48, restPx = 6, restMs = 150, startPx = 24;

export function tapGuard(now = () => performance.now()) {
  let changedAt = -Infinity, pressedAt;
  return {
    press() { pressedAt = now(); },
    changed() { changedAt = now(); },
    /** 짚은 때로 잰다. 짚은 기록이 없는 누름(키보드, 화면 읽기)은 지금으로 잰다. */
    accepts() {
      const at = pressedAt ?? now();
      pressedAt = undefined;
      return at - changedAt >= SETTLE_MS;
    },
  };
}

/** 민 방향. 한 번 고르면 손가락이 멈추거나 다른 쪽으로 48px 넘게 밀어야 다음 방향을 낸다. */
export function strokes() {
  let x, y, made, restX, restY, restAt;
  return {
    start(px, py, at) { x = restX = px; y = restY = py; restAt = at; made = undefined; },
    move(px, py, at) {
      const step = Math.hypot(px - restX, py - restY);
      if (step > restPx) {
        // 한 신호에 멀리 뛰었으면 멈춘 것이 아니라 화면이 밀려 신호가 늦게 온 것이다.
        if (made && at - restAt >= restMs && step <= startPx) { made = undefined; x = restX; y = restY; }
        restX = px; restY = py; restAt = at;
      }
      const dx = px - x, dy = py - y;
      const direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (direction !== made && Math.max(Math.abs(dx), Math.abs(dy)) <= strokePx) return;
      x = px; y = py;
      if (direction === made) return;
      return made = direction;
    },
  };
}
