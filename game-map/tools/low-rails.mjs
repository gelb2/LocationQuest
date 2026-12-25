// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 고가 선로 밑의 틈이 전차보다 낮은 길을 찾는다. 자동 조종이 그 밑으로 가면 전차 위쪽이 상판을 뚫고 지나간다.
import { boxIndex, boxOf } from '../src/mapped/area-index.js';
import { containsPoint } from '../src/mapped/polygon-coverage.js';
import { deckDepth, sections } from '../src/mapped/viaducts.js';

/** 전차의 높이(m). */
export const tankHeight = 8.9;
// 상판 윗면이 길보다 이만큼(m)도 높지 않으면 건널목이고, 낮으면 길이 그 위를 지난다.
const crossing = 1.3, step = 3;

/** `strips` 는 고가 선로의 단면 목록이다. 돌려준 함수는 `a` 에서 `b` 까지 곧은 길이 전차보다 낮은 상판 밑을 지나는지 답한다. `footAt(x, z, t)` 는 그 길에서 전차가 밟는 높이다. */
export function lowRails(strips) {
  const decks = strips.flatMap(strip => sections(strip).flatMap((b, i, rows) => {
    if (!i) return [];
    const a = rows[i - 1], ring = [a.l, b.l, b.r, a.r, a.l];
    return [[...boxOf({ ring }), { ring, holes: [], under: Math.min(a.y, b.y) - deckDepth[strip.kind] }]];
  }));
  if (!decks.length) return () => false;
  const near = boxIndex(decks), open = crossing - deckDepth.viaduct;
  return ([ax, az], [bx, bz], footAt) => {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let i = 0; i <= count; i++) {
      const t = i / count, x = ax + (bx - ax) * t, z = az + (bz - az) * t, above = near(x, z).filter(([, , , , deck]) => containsPoint(deck, [x, z]));
      if (!above.length) continue;
      const foot = footAt(x, z, t);
      if (above.some(([, , , , { under }]) => under - foot < tankHeight && under - foot > open)) return true;
    }
    return false;
  };
}
