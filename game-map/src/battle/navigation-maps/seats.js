// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도 위의 자리. 먼저 놓은 것이 자리를 갖고, 나중 것은 빈 자리에만 놓인다.

/** 번호가 적힌 핀 머리의 반지름(px). */
export const headSize = 8;

export function mapSeats() {
  const boxes = [];
  let count = 0;
  return {
    get count() { return count; },
    /** 앞의 `kept` 만큼만 남기고 비운다. */
    clear(kept = 0) { count = kept; },
    /** 가운데가 (a, b)이고 반 너비 `half`, 반 높이 `tall` 인 네모를 차지한다. */
    take(a, b, half, tall) { boxes[count++] = a - half; boxes[count++] = b - tall; boxes[count++] = a + half; boxes[count++] = b + tall; },
    free(a, b, half, tall) {
      for (let i = 0; i < count; i += 4) if (a + half > boxes[i] && a - half < boxes[i + 2] && b + tall > boxes[i + 1] && b - tall < boxes[i + 3]) return false;
      return true;
    },
  };
}

/**
 * 겹친 번호를 서로 닿지 않을 때까지 조금씩 벌린다. 전차 표식에서 `reach` 안에 든 번호는 표식 밖으로 옮긴다.
 * `heads` 앞의 `count` 개 가운데 보이는 것(`shown`)의 `a`, `b` 를 고친다.
 */
export function spread(heads, count, tankX, tankY, reach, width, height) {
  const gap = headSize * 2 + 1, edge = headSize + 1;
  for (let tries = 0, moved = true; moved && tries < 60; tries++) {
    moved = false;
    for (let i = 0; i < count; i++) {
      const head = heads[i];
      if (!head.shown) continue;
      for (let j = i + 1; j < count; j++) {
        const other = heads[j], apart = other.shown ? Math.hypot(other.a - head.a, other.b - head.b) : gap;
        if (apart >= gap) continue;
        // 같은 자리에 겹쳤으면 좌우로 벌린다.
        const push = (gap - apart) / 2 + .05, dx = apart ? (other.a - head.a) / apart : 1, dy = apart ? (other.b - head.b) / apart : 0;
        head.a -= dx * push; head.b -= dy * push; other.a += dx * push; other.b += dy * push;
        moved = true;
      }
      const far = Math.hypot(head.a - tankX, head.b - tankY);
      if (far < reach) {
        const dx = far ? (head.a - tankX) / far : 0, dy = far ? (head.b - tankY) / far : -1;
        head.a = tankX + dx * (reach + .05); head.b = tankY + dy * (reach + .05);
        moved = true;
      }
      const a = Math.max(edge, Math.min(width - edge, head.a)), b = Math.max(edge, Math.min(height - edge, head.b));
      if (a !== head.a || b !== head.b) { head.a = a; head.b = b; moved = true; }
    }
  }
}
