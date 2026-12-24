// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 갈 곳의 핀: 그리기와 손가락에 닿은 핀 찾기.
import { finalColor } from '../argos-plans.js';
import { placeName } from '../../shared/copy/index.js';
import { ground, route } from './strokes.js';

export function mapPins({ ctx, view, dongs, name, visited, numbered }) {
  return {
    /** `carried` 는 끌고 있는 핀의 번호이고 없으면 -1이다. 그 핀은 (handX, handY)에 그린다. */
    draw(stops, carried, handX, handY) {
      const { x, z, scale, width, height } = view;
      ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      stops.forEach((stop, i) => {
        const { at, name: fallback, id, final } = stop;
        const dragging = carried === i, a = dragging ? handX : (at[0] - x) * scale, b = dragging ? handY : (at[1] - z) * scale;
        ctx.fillStyle = visited ? (visited(id) ? '#a0aaa3' : route) : final ? finalColor : route;
        ctx.beginPath();
        if (id) ctx.arc(a, b - 17, 8, 0, Math.PI * 2);
        else {
          ctx.moveTo(a, b); ctx.lineTo(a - 8, b - 12); ctx.quadraticCurveTo(a - 12, b - 27, a, b - 27);
          ctx.quadraticCurveTo(a + 12, b - 27, a + 8, b - 12);
        }
        ctx.fill();
        if (final && visited) {
          ctx.strokeStyle = finalColor; ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        if (i || numbered) {
          ctx.font = '700 11px system-ui'; ctx.fillStyle = ground; ctx.fillText(numbered ? i + 1 : i, a, b - (id ? 17 : 18));
        }
        const label = placeName(id ? fallback : name(...at) || fallback);
        if (label && a >= 0 && a <= width && b >= 0 && b <= height) dongs.pin(label, a, b < 48 ? b + 12 : b - 35, width, final, id);
      });
    },
    /** 화면의 (a, b)에서 22px 안에 있는 가장 가까운 핀의 번호. 없으면 -1이다. */
    at(stops, a, b, skip = -1) {
      const { x, z, scale } = view;
      let best = -1, nearest = 22;
      for (let i = 0; i < stops.length; i++) {
        if (i === skip) continue;
        const point = stops[i].at, dx = a - (point[0] - x) * scale, dy = b - (point[1] - z) * scale;
        const distance = Math.min(Math.hypot(dx, dy), Math.hypot(dx, dy + 17));
        if (distance < nearest) { best = i; nearest = distance; }
      }
      return best;
    },
  };
}
