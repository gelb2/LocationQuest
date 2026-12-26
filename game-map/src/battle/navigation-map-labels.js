import { finalColor } from './argos-plans.js';
import { tankMarkSize } from './tank-mark.js';
import { language, placeName } from '../shared/copy/index.js';

const overlap = (ax, ay, aw, bx, by, bw) => Math.abs(ax - bx) < (aw + bw) / 2 + 6 && Math.abs(ay - by) < 18;
const dongFont = '600 12px system-ui', bold = '750 13px system-ui';
const styles = {
  district: ['650 15px system-ui', '#b2c6bcbd'],
  river: ['650 15px system-ui', '#a3cdef'],
  dong: [dongFont, '#b8c0bac0'],
  bridge: ['600 11px system-ui', '#a2b8c0'],
  site: ['650 11px system-ui', '#d9e5de'],
  preset: ['750 12px system-ui', '#ffb267'],
};
const icons = {
  tower: 'M-3 4L0-5 3 4M-3-1H3M-5 4H5',
  gate: 'M-5-1L0-5 5-1M-4 0H4M-3 0V4M3 0V4M-5 4H5',
  station: 'M-4-4H4V2H-4ZM-4-1H4M-2 2L-4 5M2 2L4 5',
  stadium: 'M-5-3Q0-5 5-3V3Q0 5-5 3ZM-3 0H3',
  hall: 'M-5 4V-2L2-4 5-1V4ZM-2 4V0M1 4V-1',
  park: 'M-4 2L0-5 4 2ZM0 2V5',
  bridge: 'M-5 2H5M-4 2Q0-5 4 2M-5 4H5',
};

export function mapDongLabels(ctx, places = [], presets = [], visited, readable = false) {
  const glyphs = new Map(places.length ? Object.entries(icons).map(([kind, shape]) => [kind, new Path2D(shape)]) : []);
  let labels = [], bridges = [], current = 0, name = '', nameWidth = 0;
  let spoken = language(), rawLabels = [], rawBridges = [], rawName = '';
  const chosen = [], dots = [], symbols = [];
  let own, ownX, ownY, hereX, hereY, pin = 0, mark, blocks = [];
  let lastX, lastZ, lastScale, lastWidth, lastHeight, lastMark;
  const set = (value, kind) => value.map(item => {
    const [base, color] = styles[kind ?? (Object.hasOwn(styles, item.kind) ? item.kind : 'site')];
    const font = readable ? base.replace(/\d+px/, size => Math.max(13, parseInt(size) + 1) + 'px') : base;
    ctx.font = font;
    const icon = glyphs.get(item.kind), name = placeName(item.name), size = ctx.measureText(name).width;
    return { ...item, name, kind: kind ?? item.kind, font, color, icon, size };
  });
  const placed = () => set(places, undefined).sort((a, b) => (b.span ?? 0) - (a.span ?? 0));
  const pinned = () => set(presets.map(({ id, name, at: [x, z], tier, final }) => ({ id, name, x, z, tier, final })), 'preset');
  let points = placed(), fixed = pinned();
  const selected = new Set();
  const pinColor = (id, final, color) => visited ? (visited(id) ? '#a0aaa3' : '#ffb267') : final ? finalColor : color;
  // 작전 지도의 점은 화면 단추라 이름 위에 놓인다. 점, 출발점 표식, 먼저 적은 이름과 그림을 모두 피해 자리를 찾는다.
  const clear = (a, b, half, tall, item) => !dots.some(dot => {
    const reach = pin / 2 + (dot.final ? 3 : 1), dx = Math.max(0, Math.abs(a - dot.dotX) - half), dy = Math.max(0, Math.abs(b - dot.dotY) - tall);
    return dx * dx + dy * dy < reach * reach;
  }) && !(mark && Math.abs(a - mark[0]) < half + 15 && Math.abs(b - mark[1]) < tall + 15)
    && !blocks.some(box => a + half > box.left && a - half < box.right && b + tall > box.top && b - tall < box.bottom)
    && !chosen.some(other => Math.abs(a - other.a) < half + other.size / 2 + 3 && Math.abs(b - other.b) < tall + 8)
    && !symbols.some(other => other !== item && Math.abs(a - other.dotX) < half + 7 && Math.abs(b - other.dotY) < tall + 7);
  const layoutPins = (x, z, scale, width, height, zoom, at) => {
    mark = at && [(at[0] - x) * scale, (at[1] - z) * scale];
    const inside = item => {
      item.dotX = (item.x - x) * scale; item.dotY = (item.z - z) * scale;
      return item.dotX >= 0 && item.dotX <= width && item.dotY >= 0 && item.dotY <= height;
    };
    const seat = (item, gap) => {
      const half = item.size / 2, side = gap + half - 5;
      for (const [dx, dy] of gap ? [[0, -gap], [0, gap], [side, 0], [-side, 0], [half, -gap], [-half, -gap], [half, gap], [-half, gap]] : [[0, 0]]) {
        const a = item.dotX + dx, b = item.dotY + dy;
        if (a < half + 3 || a > width - half - 3 || b < 9 || b > height - 9 || !clear(a, b, half, 7, item)) continue;
        item.a = a; item.b = b; chosen.push(item);
        return true;
      }
      return false;
    };
    for (const item of fixed) if (inside(item)) dots.push(item);
    // 자리를 못 찾은 이름은 맨 앞으로 옮겨 처음부터 다시 놓는다.
    const order = [...dots];
    for (let tries = 0; tries < 24; tries++) {
      chosen.length = 0;
      const missed = order.findIndex(item => !seat(item, mark && Math.hypot(item.dotX - mark[0], item.dotY - mark[1]) < 4 ? 23 : pin / 2 + (item.final ? 11 : 9)));
      if (missed < 0) break;
      if (tries < 23) order.unshift(...order.splice(missed, 1));
      else for (const item of order.slice(missed + 1)) seat(item, pin / 2 + (item.final ? 11 : 9));
    }
    for (const kind of ['river', 'district']) if (kind === 'river' || zoom < 3.4) for (const item of points) if (item.kind === kind && inside(item)) seat(item, 0);
    for (const item of points) if (item.icon && inside(item) && clear(item.dotX, item.dotY, 6, 6, item)) { symbols.push(item); seat(item, 14); }
  };
  const layout = (x, z, scale, width, height, zoom, at) => {
    lastX = x; lastZ = z; lastScale = scale; lastWidth = width; lastHeight = height;
    chosen.length = 0; dots.length = 0; symbols.length = 0;
    if (pin) return layoutPins(x, z, scale, width, height, zoom, at);
    const put = (item, dy = 0) => {
      const a = (item.x - x) * scale, dotY = (item.z - z) * scale, b = dotY + dy, { size } = item;
      if (a >= 0 && a <= width && dotY >= 0 && dotY <= height) {
        item.dotX = a; item.dotY = dotY;
        if (item.kind === 'preset') dots.push(item);
        if (item.icon && !dots.some(dot => Math.hypot(a - dot.dotX, dotY - dot.dotY) < 9)) symbols.push(item);
      }
      if (item.id && (selected.has(item.id) || item.tier === 'PASS_THROUGH' && zoom < 1.15)) return;
      if (a < size / 2 + 3 || a > width - size / 2 - 3 || b < 9 || b > height - 9 ||
          chosen.some(other => overlap(a, b, size, other.a, other.b, other.size))) return;
      item.a = a; item.b = b; chosen.push(item);
    };
    for (const item of fixed) put(item, -16);
    for (const item of points) if (item.kind === 'river') put(item);
    if (zoom < 3.4) for (const item of points) if (item.kind === 'district') put(item);
    for (const item of points) if (item.kind !== 'district' && item.kind !== 'river') put(item, 12);
    if (zoom >= 2.2) for (const item of bridges) if (item.span * scale >= 12) put(item, -10);
    if (zoom >= 1.65) for (const item of labels) if (item.id !== current && item.span * scale >= Math.max(18, item.size * .78)) put(item);
  };
  function text(value, a, b, font, color) {
    ctx.font = font; ctx.fillStyle = color; ctx.strokeStyle = '#131b1a'; ctx.lineWidth = 3;
    ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText(value, a, b); ctx.fillText(value, a, b);
  }
  const setDongs = () => { labels = set(rawLabels, 'dong').sort((a, b) => b.span - a.span); lastScale = undefined; };
  const setBridges = () => { bridges = set(rawBridges, 'bridge'); lastScale = undefined; };
  const setName = () => { name = placeName(rawName); ctx.font = bold; nameWidth = ctx.measureText(name).width; lastScale = undefined; };
  function translate() {
    spoken = language();
    points = placed(); fixed = pinned();
    setDongs(); setBridges(); setName();
  }
  return {
    selected(stops) {
      selected.clear();
      for (const stop of stops) if (stop.id) selected.add(stop.id);
      lastScale = undefined;
    },
    dongs(value) {
      rawLabels = value; setDongs();
    },
    bridges(value) {
      rawBridges = value; setBridges();
    },
    current(id, value) {
      current = id; rawName = value; setName();
    },
    /** 이름 위에 화면 단추로 놓일 점의 지름(px)과 출발점 표식의 자리, 지도 위 확대 단추와 작전 기록의 자리. 작전 지도에서만 쓴다. */
    draw(x, z, scale, width, height, tankX, tankY, zoom = 2, size = 0, at = undefined, over = blocks) {
      if (spoken !== language()) translate();
      if (x !== lastX || z !== lastZ || scale !== lastScale || width !== lastWidth || height !== lastHeight || size !== pin || at !== lastMark || over !== blocks) { pin = size; lastMark = at; blocks = over; layout(x, z, scale, width, height, zoom, at); }
      ownX = tankX; ownY = tankY;
      own = name && tankX >= 0 && tankX <= width && tankY >= 0 && tankY <= height;
      // 현재 동 이름은 전차 표식 바깥에 적는다.
      const beside = tankMarkSize / 2 + 4;
      hereX = tankX + (tankX + nameWidth + beside + 4 < width ? 1 : -1) * (beside + nameWidth / 2);
      hereY = Math.max(9, Math.min(height - 9, tankY));
      for (const item of chosen) {
        const { a, b, size, name: value, font, color } = item;
        if (own && overlap(a, b, size, hereX, hereY, nameWidth)) continue;
        text(value, a, b, font, item.kind === 'preset' ? pinColor(item.id, item.final, color) : color);
      }
      for (const item of symbols) {
        ctx.save(); ctx.translate(item.dotX, item.dotY);
        ctx.strokeStyle = '#131b1a'; ctx.lineWidth = 3; ctx.stroke(item.icon);
        ctx.strokeStyle = item.color; ctx.lineWidth = 1.2; ctx.stroke(item.icon); ctx.restore();
      }
    },
    markers() {
      for (const { dotX: x, dotY: y, id, tier, final } of dots) {
        ctx.beginPath();
        ctx.fillStyle = ctx.strokeStyle = pinColor(id, final, '#ffb267');
        if (tier === 'TRANSIT') {
          ctx.moveTo(x - 7, y + 1); ctx.quadraticCurveTo(x - 4, y - 4, x, y);
          ctx.quadraticCurveTo(x + 4, y + 4, x + 7, y - 1);
          ctx.lineWidth = 4; ctx.strokeStyle = '#131b1a'; ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = pinColor(id, final, '#ffb267'); ctx.stroke();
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
    tank() { if (own) text(name, hereX, hereY, bold, '#fff'); },
    pin(value, x, y, width, final, id) {
      // 전차가 선 곳의 이름은 전차 옆에 적혀 있다.
      if (own && value === name && Math.hypot(x - ownX, y - ownY) < 48) return;
      ctx.font = bold;
      const edge = ctx.measureText(value).width / 2 + 4;
      text(value, Math.max(edge, Math.min(width - edge, x)), y, bold, pinColor(id, final, '#ffe0b9'));
    },
    point(value, x, y) { text(value, x, y, bold, '#fff'); },
  };
}
