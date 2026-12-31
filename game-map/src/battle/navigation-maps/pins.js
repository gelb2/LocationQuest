// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 갈 곳의 핀: 번호의 자리, 그리기, 손가락에 닿은 핀 찾기.
import { finalColor } from '../argos-plans.js';
import { bold } from '../navigation-map-labels.js';
import { placeName } from '../../shared/copy/index.js';
import { headSize, spread } from './seats.js';
import { ground, route } from './strokes.js';

/** 점에서 핀 머리의 가운데까지(px). */
const stem = 17;

export function mapPins({ ctx, view, words, name, visited, numbered }) {
  const heads = [];
  let count = 0;
  const pins = {
    /** 앞의 `count` 개가 갈 곳이고 달리는 차례다. `a`, `b` 는 머리의 가운데, `dotX`, `dotY` 는 그 장소다. */
    heads, get count() { return count; },
    /** 번호의 자리를 정한다. 겹친 번호끼리 벌리고 전차 표식에서 `reach` 밖으로 옮긴다. 끌고 있는 핀은 손가락을 따라가므로 뺀다. */
    lay(stops, carried, tankX, tankY, reach) {
      const { x, z, scale, width, height } = view;
      count = stops.length;
      for (let i = 0; i < count; i++) {
        const { at, id, final, name: fallback } = stops[i], head = heads[i] ??= { label: {} };
        head.id = id; head.final = final;
        head.a = head.dotX = (at[0] - x) * scale; head.dotY = (at[1] - z) * scale; head.b = head.dotY - stem;
        head.shown = i !== carried && head.dotX >= 0 && head.dotX <= width && head.dotY >= 0 && head.dotY <= height;
        const label = placeName(id ? fallback : name(...at) || fallback) || '';
        if (head.label.name !== label) { head.label.name = label; head.label.size = words.measure(label, bold); }
        head.label.seated = false;
      }
      spread(heads, count, tankX, tankY, reach, width, height);
    },
    /** `carried` 는 끌고 있는 핀의 번호이고 없으면 -1이다. 그 핀은 (handX, handY)에 그린다. */
    draw(carried, handX, handY) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // 옮긴 번호에서 원래 자리까지 짧은 선을 긋는다.
      ctx.beginPath(); ctx.strokeStyle = route; ctx.lineWidth = 1.5;
      for (let i = 0; i < count; i++) if (heads[i].shown && moved(heads[i])) { ctx.moveTo(heads[i].dotX, heads[i].dotY); ctx.lineTo(heads[i].a, heads[i].b); }
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        const head = heads[i], { id, final } = head, dragging = carried === i;
        if (!dragging && !head.shown) continue;
        const a = dragging ? handX : head.a, b = dragging ? handY - stem : head.b;
        ctx.fillStyle = visited ? (visited(id) ? '#a0aaa3' : route) : final ? finalColor : route;
        ctx.beginPath();
        if (id || !dragging && moved(head)) ctx.arc(a, b, headSize, 0, Math.PI * 2);
        else {
          ctx.moveTo(a, b + 17); ctx.lineTo(a - 8, b + 5); ctx.quadraticCurveTo(a - 12, b - 10, a, b - 10);
          ctx.quadraticCurveTo(a + 12, b - 10, a + 8, b + 5);
        }
        ctx.fill();
        if (final && visited) {
          ctx.strokeStyle = finalColor; ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        if (i || numbered) { ctx.font = '700 11px system-ui'; ctx.fillStyle = ground; ctx.fillText(numbered ? i + 1 : i, a, b - (id ? 0 : 1)); }
      }
    },
    /** 화면의 (a, b)에서 22px 안에 있는 가장 가까운 핀의 번호. 없으면 -1이다. */
    at(a, b, skip = -1) {
      let best = -1, nearest = 22;
      for (let i = 0; i < count; i++) {
        if (i === skip || !heads[i].shown) continue;
        const head = heads[i], distance = Math.min(Math.hypot(a - head.dotX, b - head.dotY), Math.hypot(a - head.a, b - head.b));
        if (distance < nearest) { best = i; nearest = distance; }
      }
      return best;
    },
  };
  return pins;
}
const moved = head => Math.abs(head.a - head.dotX) > .5 || Math.abs(head.dotY - stem - head.b) > .5;
