// 정본: [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 땅의 32m 칸(world-real/part-spans.js `cellSpans`) 가운데 땅 셰이더가 물 자리를 버릴 수 있는 칸을 고른다.
import { boxOf } from '../../mapped/area-index.js';
import { containsAt } from '../../mapped/polygon-coverage.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wet-cells');
/** 물에서 이만큼 안에 든 칸은 물 칸이다(m). 땅 셰이더는 평면도의 물 그림(terrain-mask.js)이 .68을 넘는 자리만 버린다. 그림의 한 화소는 1.88m(960m를 512화소)이고 밉이 없다.
 * 물이 칠한 화소의 가운데는 물에서 반 화소, 이중선형으로 읽는 화소의 가운데는 읽는 자리에서 한 화소까지 떨어지므로, 물 그림이 0보다 큰 자리는 가로세로로 물에서 2.8m 안이다. 고운 평면도는 그 절반이다. */
export const wetReach = 8;

/** 선분이 네모에 닿는지. */
function meets(ax, az, bx, bz, west, north, east, south) {
  if (Math.max(ax, bx) < west || Math.min(ax, bx) > east || Math.max(az, bz) < north || Math.min(az, bz) > south) return false;
  const dx = bx - ax, dz = bz - az, side = (x, z) => dx * (z - az) - dz * (x - ax);
  const a = side(west, north), b = side(east, north), c = side(west, south), d = side(east, south);
  return !(a > 0 && b > 0 && c > 0 && d > 0 || a < 0 && b < 0 && c < 0 && d < 0);
}

function crosses(ring, west, north, east, south) {
  for (let i = 0, a = ring[ring.length - 1]; i < ring.length; i++) {
    const b = ring[i];
    if (meets(a[0], a[1], b[0], b[1], west, north, east, south)) return true;
    a = b;
  }
  return false;
}

/** 칸마다 물이 가까우면 1인 표. 외곽선이 넓힌 칸을 지나지 않으면 칸 전체가 물 안이거나 물 밖이므로 가운데 한 점만 본다. */
export function wetCells({ count, boxes }, water, reach = wetReach) {
  const wet = new Uint8Array(count);
  for (const item of water) {
    const [left, top, right, bottom] = boxOf(item, reach);
    for (let i = 0, b = 0; i < count; i++, b += 6) {
      if (wet[i] || boxes[b] > right || boxes[b + 3] < left || boxes[b + 2] > bottom || boxes[b + 5] < top) continue;
      const west = boxes[b] - reach, north = boxes[b + 2] - reach, east = boxes[b + 3] + reach, south = boxes[b + 5] + reach;
      if ([item.ring, ...item.holes].some(ring => crosses(ring, west, north, east, south)) || containsAt(item, (west + east) / 2, (north + south) / 2)) wet[i] = 1;
    }
  }
  return wet;
}
