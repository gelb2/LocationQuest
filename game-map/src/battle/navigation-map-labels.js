// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
// 지도에 적는 이름: 동, 다리, 구, 강, 명소, 추천 장소. 글꼴과 색, 그림, 고른 언어의 글자 너비를 갖는다. 작전 지도의 이름 자리도 여기서 정한다.
import { finalColor } from './argos-plans.js';
import { language, placeName } from '../shared/copy/index.js';

export const bold = '750 13px system-ui';
const styles = {
  district: ['650 15px system-ui', '#b2c6bcbd'],
  river: ['650 15px system-ui', '#a3cdef'],
  dong: ['600 12px system-ui', '#b8c0bac0'],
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

/** 들른 장소는 회색, 마지막 목적지는 청록, 나머지는 `color` 로 적는다. */
export const pinColor = (visited, id, final, color) => visited ? (visited(id) ? '#a0aaa3' : '#ffb267') : final ? finalColor : color;

/** 이름마다 `size` 는 고른 언어로 적은 너비(px)다. 이름이나 언어가 바뀌면 `version` 이 오른다. */
export function mapWords(ctx, places = [], presets = [], readable = false) {
  const glyphs = new Map(places.length ? Object.entries(icons).map(([kind, shape]) => [kind, new Path2D(shape)]) : []);
  let spoken = language(), rawDongs = [], rawBridges = [], rawName = '';
  const measure = (text, font) => { ctx.font = font; return ctx.measureText(text).width; };
  const set = (value, kind) => value.map(item => {
    const [base, color] = styles[kind ?? (Object.hasOwn(styles, item.kind) ? item.kind : 'site')];
    const font = readable ? base.replace(/\d+px/, size => Math.max(13, parseInt(size) + 1) + 'px') : base, name = placeName(item.name);
    return { ...item, name, kind: kind ?? item.kind, font, color, icon: glyphs.get(item.kind), size: measure(name, font) };
  });
  const words = {
    points: [], fixed: [], dongs: [], bridges: [], current: 0, name: '', nameWidth: 0, version: 0, measure,
    setDongs(value) { rawDongs = value; words.dongs = set(value, 'dong').sort((a, b) => b.span - a.span); words.version++; },
    setBridges(value) { rawBridges = value; words.bridges = set(value, 'bridge'); words.version++; },
    /** 전차가 있는 동. */
    setCurrent(id, value) { words.current = id; rawName = value; words.name = placeName(value); words.nameWidth = words.name ? measure(words.name, bold) : 0; words.version++; },
    /** 언어가 바뀌었으면 이름을 다시 적고 너비를 다시 잰다. */
    fresh() { if (spoken !== language()) translate(); },
    text(value, a, b, font, color) {
      ctx.font = font; ctx.fillStyle = color; ctx.strokeStyle = '#131b1a'; ctx.lineWidth = 3;
      ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText(value, a, b); ctx.fillText(value, a, b);
    },
    icon(item) {
      ctx.save(); ctx.translate(item.dotX, item.dotY);
      ctx.strokeStyle = '#131b1a'; ctx.lineWidth = 3; ctx.stroke(item.icon);
      ctx.strokeStyle = item.color; ctx.lineWidth = 1.2; ctx.stroke(item.icon); ctx.restore();
    },
  };
  function translate() {
    spoken = language();
    words.points = set(places, undefined).sort((a, b) => (b.span ?? 0) - (a.span ?? 0));
    words.fixed = set(presets.map(({ id, name, at: [x, z], tier, final }) => ({ id, name, x, z, tier, final })), 'preset');
    words.setDongs(rawDongs); words.setBridges(rawBridges); words.setCurrent(words.current, rawName);
  }
  translate();
  return words;
}

/** 작전 지도의 이름. 점은 화면 단추라 이름 위에 놓인다. 점, 출발점 표식, 먼저 적은 이름과 그림을 모두 피해 자리를 찾는다. */
export function mapDongLabels(ctx, places = [], presets = [], visited, readable = false) {
  const words = mapWords(ctx, places, presets, readable), chosen = [], dots = [], symbols = [];
  let pin = 0, mark, blocks = [], lastX, lastZ, lastScale, lastWidth, lastHeight, lastMark, lastVersion;
  const clear = (a, b, half, tall, item) => !dots.some(dot => {
    const reach = pin / 2 + (dot.final ? 3 : 1), dx = Math.max(0, Math.abs(a - dot.dotX) - half), dy = Math.max(0, Math.abs(b - dot.dotY) - tall);
    return dx * dx + dy * dy < reach * reach;
  }) && !(mark && Math.abs(a - mark[0]) < half + 15 && Math.abs(b - mark[1]) < tall + 15)
    && !blocks.some(box => a + half > box.left && a - half < box.right && b + tall > box.top && b - tall < box.bottom)
    && !chosen.some(other => Math.abs(a - other.a) < half + other.size / 2 + 3 && Math.abs(b - other.b) < tall + 8)
    && !symbols.some(other => other !== item && Math.abs(a - other.dotX) < half + 7 && Math.abs(b - other.dotY) < tall + 7);
  const layout = (x, z, scale, width, height, zoom, at) => {
    chosen.length = 0; dots.length = 0; symbols.length = 0;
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
    for (const item of words.fixed) if (inside(item)) dots.push(item);
    // 자리를 못 찾은 이름은 맨 앞으로 옮겨 처음부터 다시 놓는다.
    const order = [...dots];
    for (let tries = 0; tries < 24; tries++) {
      chosen.length = 0;
      const missed = order.findIndex(item => !seat(item, mark && Math.hypot(item.dotX - mark[0], item.dotY - mark[1]) < 4 ? 23 : pin / 2 + (item.final ? 11 : 9)));
      if (missed < 0) break;
      if (tries < 23) order.unshift(...order.splice(missed, 1));
      else for (const item of order.slice(missed + 1)) seat(item, pin / 2 + (item.final ? 11 : 9));
    }
    for (const kind of ['river', 'district']) if (kind === 'river' || zoom < 3.4) for (const item of words.points) if (item.kind === kind && inside(item)) seat(item, 0);
    // 장소와 이름이 같은 명소는 한 번만 적는다.
    for (const item of words.points) if (item.icon && inside(item) && !dots.some(dot => dot.name === item.name) && clear(item.dotX, item.dotY, 6, 6, item)) { symbols.push(item); seat(item, 14); }
  };
  return {
    /** `size` 는 이름 위에 화면 단추로 놓일 점의 지름(px), `at` 은 출발점 표식의 자리, `over` 는 지도 위 확대 단추와 작전 기록의 자리다. */
    draw(x, z, scale, width, height, zoom, size, at, over) {
      words.fresh();
      if (x !== lastX || z !== lastZ || scale !== lastScale || width !== lastWidth || height !== lastHeight || size !== pin || at !== lastMark || over !== blocks || words.version !== lastVersion) {
        lastX = x; lastZ = z; lastScale = scale; lastWidth = width; lastHeight = height; lastMark = at; lastVersion = words.version; pin = size; blocks = over;
        layout(x, z, scale, width, height, zoom, at);
      }
      for (const item of chosen) words.text(item.name, item.a, item.b, item.font, item.kind === 'preset' ? pinColor(visited, item.id, item.final, item.color) : item.color);
      for (const item of symbols) words.icon(item);
    },
  };
}
