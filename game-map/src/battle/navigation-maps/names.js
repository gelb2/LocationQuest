// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도에 적는 이름의 자리와 그림. 전차가 있는 곳, 다음 목적지, 최종 목적지, 나머지 경유지, 고르지 않은 장소, 명소, 강과 구, 다리, 동의 차례로 자리를 잡고, 자리가 없는 이름은 적지 않는다.
import { finalColor } from '../argos-plans.js';
import { bold, mapWords, pinColor } from '../navigation-map-labels.js';
import { headSize, mapSeats } from './seats.js';

/** 적는 이름의 반 높이와 옆으로 띄우는 거리(px). */
const tall = 9, side = 3;

export function mapNames(ctx, places, presets, visited) {
  const words = mapWords(ctx, places, presets), seats = mapSeats(), chosen = [], dots = [], symbols = [], rest = [], selected = new Set();
  let own = false, hereX = 0, hereY = 0, width = 1, height = 1;
  /** 자리가 비었으면 그 이름을 놓고 참을 준다. */
  function seat(item, a, b) {
    const half = item.size / 2 + side;
    if (a < half || a > width - half || b < tall || b > height - tall || !seats.free(a, b, half, tall)) return false;
    item.a = a; item.b = b; item.seated = true;
    seats.take(a, b, half, tall);
    return true;
  }
  const inside = (item, x, z, scale) => {
    item.dotX = (item.x - x) * scale; item.dotY = (item.z - z) * scale;
    return item.dotX >= 0 && item.dotX <= width && item.dotY >= 0 && item.dotY <= height;
  };
  function seatOwn(tankX, tankY, mark) {
    own = false;
    if (!words.name || tankX < 0 || tankX > width || tankY < 0 || tankY > height) return;
    const half = words.nameWidth / 2, beside = mark / 2 + 4 + half, right = tankX + beside * 2 - mark / 2 < width ? 1 : -1;
    // 표식의 옆, 아래, 위, 네 귀퉁이의 차례로 찾는다. 모두 막혔으면 한 줄씩 더 떨어진 곳을 본다.
    for (let line = 0; line < 4 && !own; line++) {
      const over = mark / 2 + tall + 1 + line * 12;
      for (let i = line ? 2 : 0; i < 8 && !own; i++) {
        hereX = tankX + (i === 2 || i === 3 ? 0 : i % 2 ? -right : right) * beside;
        hereY = i < 2 ? Math.max(tall, Math.min(height - tall, tankY)) : tankY + (i === 2 || i === 4 || i === 5 ? over : -over);
        if (i === 2 || i === 3) hereX = Math.max(half + side, Math.min(width - half - side, hereX));
        own = hereX >= half && hereX <= width - half && hereY >= tall && hereY <= height - tall && seats.free(hereX, hereY, half + side, tall);
      }
    }
    if (own) seats.take(hereX, hereY, half + side, tall);
  }
  /** 핀 머리의 위, 오른쪽, 왼쪽, 점의 아래, 비스듬한 위와 아래에서 빈 곳을 찾는다. 놓았거나 놓을 것이 없으면 참이다. */
  function seatStop({ label, shown, a, b, dotX, dotY }, tankX, tankY) {
    // 전차가 선 곳의 이름은 전차 옆에 적혀 있다.
    if (!shown || label.seated || !label.name || own && label.name === words.name && Math.hypot(dotX - tankX, dotY - tankY) < 48) return true;
    const half = label.size / 2 + side, beside = headSize + 1 + half, over = b - 18, below = dotY + 15;
    const middle = Math.max(half, Math.min(width - half, a)), under = Math.max(half, Math.min(width - half, dotX));
    return dotY < 48 && seat(label, under, below) || seat(label, middle, over) || seat(label, a + beside, b) || seat(label, a - beside, b) || seat(label, under, below)
      || seat(label, a + half - 4, over) || seat(label, a - half + 4, over) || seat(label, dotX + half - 4, below) || seat(label, dotX - half + 4, below);
  }
  /** 나머지 경유지. 자리를 못 찾은 이름은 맨 앞으로 옮겨 처음부터 다시 놓는다. */
  function seatRest(heads, count, tankX, tankY) {
    const kept = seats.count;
    rest.length = 0;
    for (let i = 0; i < count; i++) if (!heads[i].label.seated) rest.push(heads[i]);
    for (let tries = 0; tries < 24; tries++) {
      const missed = rest.findIndex(head => !seatStop(head, tankX, tankY));
      if (missed < 0) return;
      if (tries === 23) { for (let i = missed + 1; i < rest.length; i++) seatStop(rest[i], tankX, tankY); return; }
      seats.clear(kept);
      for (const { label } of rest) label.seated = false;
      rest.unshift(...rest.splice(missed, 1));
    }
  }
  return {
    words,
    selected(stops) {
      selected.clear();
      for (const stop of stops) if (stop.id) selected.add(stop.id);
      words.version++;
    },
    /** `heads` 앞의 `count` 개는 갈 곳의 핀(pins.js)이고 달리는 차례다. `mark` 는 전차 표식의 한 변이다. */
    lay(view, heads, count, tankX, tankY, mark) {
      const { x, z, scale, zoom, compact } = view;
      ({ width, height } = view);
      seats.clear(); chosen.length = dots.length = symbols.length = 0;
      seats.take(tankX, tankY, mark / 2 - 2, mark / 2 - 2);
      for (let i = 0; i < count; i++) if (heads[i].shown) seats.take(heads[i].a, heads[i].b, headSize + 1, headSize + 1);
      for (const item of words.fixed) if (inside(item, x, z, scale)) { dots.push(item); seats.take(item.dotX, item.dotY, 5, 5); }
      seatOwn(tankX, tankY, mark);
      let next = 0;
      while (next < count && (own && heads[next].label.name === words.name || visited?.(heads[next].id))) next++;
      if (next < count) seatStop(heads[next], tankX, tankY);
      for (let i = 0; i < count; i++) if (heads[i].final) seatStop(heads[i], tankX, tankY);
      seatRest(heads, count, tankX, tankY);
      const put = item => { if (seat(item, item.dotX, item.dotY)) chosen.push(item); };
      for (const item of dots) {
        if (selected.has(item.id) || item.tier === 'PASS_THROUGH' && zoom < 1.15) continue;
        const half = item.size / 2 + side;
        if (seat(item, item.dotX, item.dotY - 16) || compact && (seat(item, item.dotX, item.dotY + 15) || seat(item, item.dotX + 7 + half, item.dotY) || seat(item, item.dotX - 7 - half, item.dotY))) chosen.push(item);
      }
      const known = item => dots.some(dot => dot.name === item.name);
      /** 그림이 있는 이름. 휴대폰에서는 이름과 그림이 함께 놓일 때만 그린다. */
      const pictured = (item, drop) => {
        if (!inside(item, x, z, scale) || known(item)) return;
        const free = seats.free(item.dotX, item.dotY, 6, 6), named = (free || !compact) && seat(item, item.dotX, item.dotY + drop);
        if (named) chosen.push(item);
        if (free && (named || !compact)) { symbols.push(item); seats.take(item.dotX, item.dotY, 6, 6); }
      };
      for (const item of words.points) if (item.icon) pictured(item, 12);
      for (const item of words.points) if ((item.kind === 'river' || item.kind === 'district' && zoom < 3.4) && inside(item, x, z, scale)) put(item);
      if (zoom >= 2.2) for (const item of words.bridges) if (item.span * scale >= 12) pictured(item, -10);
      if (zoom >= 1.65) for (const item of words.dongs) if (item.id !== words.current && item.span * scale >= Math.max(18, item.size * .78) && inside(item, x, z, scale) && !known(item)) put(item);
    },
    draw() {
      for (const item of chosen) words.text(item.name, item.a, item.b, item.font, item.kind === 'preset' ? pinColor(visited, item.id, item.final, item.color) : item.color);
      for (const item of symbols) words.icon(item);
    },
    markers() {
      for (const { dotX: x, dotY: y, id, tier, final } of dots) {
        const color = pinColor(visited, id, final, '#ffb267');
        ctx.beginPath();
        ctx.fillStyle = ctx.strokeStyle = color;
        if (tier === 'TRANSIT') {
          ctx.moveTo(x - 7, y + 1); ctx.quadraticCurveTo(x - 4, y - 4, x, y);
          ctx.quadraticCurveTo(x + 4, y + 4, x + 7, y - 1);
          ctx.lineWidth = 4; ctx.strokeStyle = '#131b1a'; ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
          continue;
        }
        if (tier === 'CORE') {
          ctx.moveTo(x - 7, y); ctx.lineTo(x, y - 6); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 6); ctx.closePath();
        } else ctx.arc(x, y, tier ? 3.2 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = final && visited ? finalColor : '#131b1a';
        ctx.lineWidth = final && visited ? 2.5 : 1.25;
        ctx.stroke();
      }
    },
    /** 갈 곳의 이름. 끌고 있는 핀의 이름은 손가락을 따라간다. */
    stops(heads, count, carried, handX, handY) {
      for (let i = 0; i < count; i++) {
        const { id, final, label: { name, a, b, size, seated } } = heads[i], color = pinColor(visited, id, final, '#ffe0b9');
        if (i === carried && name) words.text(name, Math.max(size / 2 + 4, Math.min(width - size / 2 - 4, handX)), handY < 48 ? handY + 15 : handY - 35, bold, color);
        else if (seated) words.text(name, a, b, bold, color);
      }
    },
    tank() { if (own) words.text(words.name, hereX, hereY, bold, '#fff'); },
    point(value, a, b) { words.text(value, a, b, bold, '#fff'); },
  };
}
