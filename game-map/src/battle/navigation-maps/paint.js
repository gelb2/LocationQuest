// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도 한 장을 아래에서 위로 그린다: 도시, 동 이름, 길, 적, 장소, 핀, 가리킨 곳의 이름, 전차.
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { placeName } from '../../shared/copy/index.js';
import { bold } from '../navigation-map-labels.js';
import { tankMark, tankMarkSize } from '../tank-mark.js';
import { headSize } from './seats.js';
import { route, track } from './strokes.js';

/** 휴대폰에서 전차 표식의 한 변(px). 옆 장소의 번호를 덮지 않는다. */
const smallMark = 28;

export function mapPainter({ ctx, view, names, contacts, draft, pins, name }) {
  const mark = tankMark(), p = tankRoot.position, { words } = names, laid = new Array(11).fill();
  /** 지도, 전차, 갈 곳, 이름 가운데 하나라도 바뀌었으면 번호와 이름의 자리를 다시 정한다. */
  function lay(tankX, tankY, size, carried) {
    const { x, z, scale, width, height } = view, { stops } = draft;
    words.fresh();
    let same = true;
    const now = (i, value) => { if (laid[i] !== value) { laid[i] = value; same = false; } };
    now(0, x); now(1, z); now(2, scale); now(3, width); now(4, height); now(5, Math.round(tankX)); now(6, Math.round(tankY));
    now(7, stops); now(8, stops.length); now(9, carried); now(10, words.version);
    if (same) return;
    pins.lay(stops, carried, tankX, tankY, size / 2 + headSize);
    names.lay(view, pins.heads, pins.count, tankX, tankY, size);
  }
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
    const half = words.measure(label, bold) / 2;
    const middle = a + 10 + half <= width - half ? a + 10 + half : a - 10 - half;
    names.point(label, Math.max(half + 4, Math.min(width - half - 4, middle)), b < 26 ? b + 18 : b - 12);
  }
  /** `hand` 는 손가락이나 마우스의 자리다. */
  return (now, hand) => {
    const { x, z, scale, width, height, compact } = view, tankX = (p.x - x) * scale, tankY = (p.z - z) * scale;
    const size = compact ? smallMark : tankMarkSize, { carried } = hand;
    view.background(ctx);
    lay(tankX, tankY, size, carried);
    names.draw();
    drawRoute(x, z, scale, tankX, tankY);
    contacts.map(ctx, x, z, scale, width, height, 5, now);
    names.markers();
    pins.draw(carried, hand.x, hand.y);
    names.stops(pins.heads, pins.count, carried, hand.x, hand.y);
    names.tank();
    if (hand.hover) drawPointed(view, hand.x, hand.y);
    // 목적지 표식과 글씨보다 위에 둔다.
    mark.draw(ctx, tankX, tankY, tankRoot.rotation.y, size);
  };
}
