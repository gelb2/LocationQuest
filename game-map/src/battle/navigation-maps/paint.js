// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도 한 장을 아래에서 위로 그린다: 도시, 동 이름, 길, 적, 장소, 핀, 가리킨 곳의 이름, 전차.
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { placeName } from '../../shared/copy/index.js';
import { tankMark } from '../tank-mark.js';
import { route, track } from './strokes.js';

export function mapPainter({ ctx, view, dongs, contacts, draft, pins, name }) {
  const mark = tankMark(), p = tankRoot.position;
  function drawRoute(x, z, scale, tankX, tankY) {
    ctx.beginPath(); ctx.strokeStyle = route; ctx.lineWidth = 2.5;
    ctx.moveTo(tankX, tankY);
    const { paths: lines, passed } = draft;
    for (let i = 0; i < lines.length; i++) track(ctx, lines[i], i ? 0 : passed, x, z, scale, true);
    ctx.stroke();
  }
  function drawPointed({ x, z, scale, width, height }, a, b) {
    const label = placeName(name(x + a / scale, z + b / scale));
    if (!label) return;
    ctx.font = '750 13px system-ui';
    const half = ctx.measureText(label).width / 2;
    const middle = a + 10 + half <= width - half ? a + 10 + half : a - 10 - half;
    dongs.point(label, Math.max(half + 4, Math.min(width - half - 4, middle)), b < 26 ? b + 18 : b - 12);
  }
  /** `hand` 는 손가락이나 마우스의 자리다. */
  return (now, hand) => {
    const { x, z, scale, width, height } = view, tankX = (p.x - x) * scale, tankY = (p.z - z) * scale;
    view.background(ctx);
    dongs.draw(x, z, scale, width, height, tankX, tankY, view.zoom);
    drawRoute(x, z, scale, tankX, tankY);
    contacts.map(ctx, x, z, scale, width, height, 5, now);
    dongs.markers();
    pins.draw(draft.stops, hand.carried, hand.x, hand.y);
    dongs.tank();
    if (hand.hover) drawPointed(view, hand.x, hand.y);
    // 목적지 표식과 글씨보다 위에 둔다.
    mark.draw(ctx, tankX, tankY, tankRoot.rotation.y);
  };
}
