// 정본: [서대문형무소역사관](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소역사관)
// 9·10옥사의 회전창, 11·12옥사의 미서기창. 용마루에 걸친 작은 맞배지붕 아래에 각각 네 칸씩 들어간다.
import { Mason, face, front } from '../mason.js';
import { flag } from './flags-modern.js';
import { metal, sheet, wall } from './parts-modern.js';

const roof = '#787978', tiles = '#464a50';
const frame = '#82745e', iron = '#4d5757';
const pane = { rough: .2, metal: .3, glow: -.08 };

export function wingFrame(m, x, z, x1, z1) {
  const turn = Math.atan2(m.sin, m.cos) - Math.atan2(z1 - z, x1 - x);
  return new Mason(m.lib, { at: m.place([x, 0, z]), turn, fine: m.fine, wall: m.wall, parts: m.parts });
}

export function prisonMaterials(m) {
  return {
    brick: m.finish('brick', '#aa6552', .6, .51), dark: m.finish('brick', '#895340', .61, .55),
    cap: m.finish('concrete', '#afa898', .47, .51), sill: m.finish('stone', '#968c7f', .5, .46),
  };
}

// 제9옥사와 제10옥사가 마주 보는 마당 쪽에만 건다.
export function banner(m, f, centre, y, size) {
  const width = size * 1.5;
  const pt = (u, v, w) => {
    const s = u / width + .5, t = v / size + .5;
    const dip = Math.sin(s * Math.PI) * (.1 + .21 * Math.cos(2 * Math.PI * s) ** 2) * (.31 + t * t);
    const wave = m.fine ? .164 * Math.sin(s * Math.PI) * Math.cos(17 * s - t) + .092 * Math.sin(23 * s + t) : 0;
    return [centre + u, v + y - dip, w + wave];
  };
  const cols = m.fine ? 26 : 2, rows = m.fine ? 4 : 1;
  const knot = (i, j) => pt(width * (i / cols - .5), size * (j / rows - .5), .39);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    m.leaf(f, [knot(i, j), knot(i + 1, j), knot(i + 1, j + 1), knot(i, j + 1)], '#faf9f6', { rough: .89 });
  }
  if (m.fine) {
    for (const i of [0, cols]) for (const j of [0, rows]) {
      const [u, y, w] = knot(i, j);
      const a = m.place(m.on(f, u, y, w));
      const b = m.place(m.on(f, u + (i ? .66 : -.66), y + (j ? .47 : -.32), .013));
      m.parts.bar(a, b, .027, '#c7bdae', { sides: 4 });
    }
  }
  // 같은 천 표면에 무늬를 놓고, 먼 모형은 무늬가 사라지지 않도록 색 면을 앞으로 당긴다.
  const ink = {
    fine: m.fine,
    leaf: (f, pts, c, opt) => m.leaf(f, pts.map(([u, v]) => pt(u, v, m.fine ? .496 : .57)), c, opt),
  };
  flag(ink, f, 0, 0, 0, size, '#202127', { raised: '#d64048', inset: '#2d52a4' });
}

function monitor(m, x, z, base, top, slope, sliding) {
  const a = x - 2.03, b = x + 2.03, half = 2.12, y0 = base - slope * half, y1 = top - .65;
  for (const sign of [-1, 1]) {
    const w = z + sign * half, edge = w + sign * .21;
    const k = sign < 0 ? a : b;
    const f = face(x, w, 0, sign);
    sheet(m, [[a - .17, y1, edge], [b + .17, y1, edge], [b + .17, top, z], [a - .17, top, z]], '#b5b3a7', metal);
    m.leaf(f, [[-2.03, y0 - .04, 0], [2.03, y0 - .04, 0], [2.03, y1 + .09, 0], [-2.03, y1 + .09, 0]], '#a0a3a0', pane);
    const end = [[k, y0 - .04, z - half], [k, y0 - .04, z + half], [k, y1 + .06, z + half], [k, top, z], [k, y1 + .06, z - half]];
    sheet(m, end, '#af997f', metal, [sign, 0, 0]);
    if (!m.fine) continue;
    const band = (u, v, lo, hi, d) => m.leaf(f, [[u, lo, d], [v, lo, d], [v, hi, d], [u, hi, d]], frame, metal);
    band(-2.04, 2.04, y0 - .02, y1 - .68, .062);
    band(-2.04, 2.04, y1 - .08, y1 + .06, .071);
    for (let i = -2; i <= 2; i++) {
      const u = i * .973;
      band(u - .066, u + .066, y1 - .72, y1 + .09, .08);
      if (sliding && i < 2) band(u + .458, u + .515, y1 - .68, y1, .084);
    }
    if (!sliding) band(-2, 2, y1 - .46, y1 - .41, .077);
    for (const x of [a, b]) m.parts.bar(m.place([x, y1, edge]), m.place([x, top, z]), .11, frame, { sides: 4, ...metal });
    for (let i = 0; i <= 4; i++) {
      const u = a + (b - a) * i / 4;
      m.parts.bar(m.place([u, y1 + .02, edge]), m.place([u, top + .02, z]), .056, '#383b3b', { sides: 3, ...metal });
    }
  }
}

function ridge(m, length, depth, eave, top, vent, centres, sliding) {
  const z = -depth / 2, half = depth / 2 + .17, slope = (top - eave) / half;
  for (const sign of [-1, 1]) {
    const w = z + sign * half;
    sheet(m, [[-.2, eave, w], [length + .2, eave, w], [length + .2, top, z], [-.2, top, z]], roof, metal);
    if (!m.fine) continue;
    m.parts.bar(m.place([0, eave, w]), m.place([length, eave, w]), .135, tiles, { sides: 5, ...metal });
    for (let i = 1; i <= 7; i++) {
      const low = i / 8, point = (u, d) => [u, top + .018 - slope * half * d, z + sign * half * d];
      sheet(m, [point(0, low), point(length, low), point(length, low + .011), point(0, low + .011)], tiles, metal);
    }
  }
  if (m.fine) m.parts.bar(m.place([0, top, z]), m.place([length, top, z]), .18, tiles, { ...metal, sides: 5 });
  for (const x of centres) monitor(m, x, z, top, vent, slope, sliding);
}

export function doorSteps(m, f, a, b, y0, y1, n, tread, finish) {
  const k = m.fine ? n : 1;
  for (let i = 0; i < k; i++) {
    const w = n * tread / k;
    m.slab(f, a, b, -2.73, y1 + (y0 - y1) * i / k, i * w - .03, (i + 1) * w - .03, finish, 'flrt');
  }
}

function endWall(m, f, depth, eave, height, type, s, nine) {
  const { brick, dark, cap, sill } = s;
  const outside = type === 'yard', annex = type === 'annex', y = height + (nine ? .79 : .24), w = depth / 2;
  const heads = outside || annex ? [{ u0: -.61, u1: .61, y0: annex ? 6.04 : 5.44, y1: 8.47, arch: .65, bars: [6, 4] }] : [];
  if (outside) heads.push({ u0: -1.08, u1: 1.08, y0: .67, y1: 3.49, door: true, bars: [3, 2] });
  if (nine && outside) {
    for (const u of [-3.61, -2.2]) heads.push({ u0: u - .395, u1: u + .395, y0: 2.46, y1: 3.22, bars: [3, 0] });
  }
  wall(m, f, -w, w, -2.73, eave + .43, brick, heads, { glass: '#394749', frame: '#829092', depth: .24 });
  const base = eave + .43, mid = y - .57;
  m.plate(f, [[-w, base], [w, base], [0, mid]], [], 0, brick, { rim: .31, back: true });
  m.slab(f, -.72, .72, mid - .43, y - .13, -.41, .025, brick, 'flrt');
  if (m.fine) m.sheet(f, [[-.72, mid - .43, -.41], [.72, mid - .43, -.41], [.72, y - .13, -.41], [-.72, y - .13, -.41]], brick, [0, 0, -1]);
  m.slab(f, -.79, .79, y - .15, y, -.46, .08, cap, 'flrt');
  for (const x of [-w, w]) {
    const z = Math.sign(x) * .69, k = mid - (mid - base) * .69 / w;
    m.band(f, [[x, base - .07], [z, k - .06]], .07, [[x, base + .12], [z, k + .13]], .07, cap);
    if (m.fine) m.sheet(f, [[x, base + .12, .07], [z, k + .13, .07], [z, k + .13, -.41], [x, base + .12, -.41]], cap, [0, 1, 0]);
  }
  if (annex && m.fine) m.slab(f, -.64, .64, 6, 6.09, -.2, .11, sill, 'flrt');
  if (!outside) return;
  m.slab(f, -1.27, 1.27, 3.49, 3.83, -.04, .12, dark, 'flrtu');
  doorSteps(m, f, -1.24, 1.24, -.16, .68, 4, .31, sill);
  if (!m.fine) return;
  if (nine) {
    for (const u of [-3.64, -2.2]) {
      for (const a of [.29, .95]) m.slab(f, u - .126, u + .126, a, a + .23, 0, .013, dark, 'f');
      m.slab(f, u - .47, u + .47, 2.38, 2.46, -.22, .056, sill, 'flrt');
    }
  }
  m.slab(f, -.68, .68, 5.36, 5.45, -.22, .081, cap, 'flrtu');
  for (let i = -7; i <= 7; i++) {
    const u = i * .128;
    m.slab(f, u - .019, u + .019, 2.55, 3.47, -.183, -.136, cap, 'flr');
  }
  m.slab(f, -1.07, 1.07, 2.49, 2.56, -.23, -.075, cap, 'flrt');
  const arc = r => Array.from({ length: 13 }, (_, i) => [r * Math.cos(i * Math.PI / 12), 7.82 + r * Math.sin(i * Math.PI / 12)]);
  m.band(f, arc(.62), .044, arc(.84), .044, dark);
  for (const x of [-1.04, 0]) {
    m.leaf(f, [[x, .66, -.12], [x + 1.03, .66, -.12], [x + 1.03, 2.51, -.12], [x, 2.51, -.12]], '#acbec4', { rough: .53, metal: .21 });
    m.leaf(f, [[x + .62, 1.68, -.08], [x + .94, 1.68, -.08], [x + .94, 1.79, -.08], [x + .62, 1.79, -.08]], iron, metal);
  }
}

// 옥사 양 끝의 두 칸은 폭이 좁고 1층 창이 높다. 담장 쪽부터 안으로 센다.
function windows(length, count, ends) {
  const width = (length - 4 * ends) / (count - 4);
  const holes = [];
  for (let i = 0; i < count; i++) {
    const atEnd = i < 2 || i >= count - 2;
    const x = i < 2 ? (i + .5) * ends : atEnd ? length - (count - i - .5) * ends : 2 * ends + width * (i - 1.5);
    const u = atEnd ? .335 : .46;
    const y = atEnd ? 4.11 : 2.53;
    for (const lo of [y, 6.34]) holes.push({ u0: x - u, u1: x + u, y0: lo, y1: lo + 1.27, bars: [4, 2] });
  }
  return holes;
}

function farRows(m, f, length, eave, holes, brick) {
  // 600m에서도 창 사이의 벽을 남긴다. 두 층에 걸친 유리 앞을 가로띠와 벽기둥으로 가린다.
  m.leaf(f, [[.04, 2, -.26], [length - .04, 2, -.26], [length - .04, 8, -.26], [.04, 8, -.26]], '#414e54', pane);
  const wall = (a, b, y, h) => m.slab(f, a, b, y, h, -.04, 0, brick, 'f');
  const lower = holes.filter(h => h.y0 < 6);
  const a = (lower[1].u1 + lower[2].u0) / 2, b = length - a;
  // 창 위의 벽을 세 칸씩 나눠 벽기둥 윗변과 꼭짓점을 공유한다.
  const p = (u, y = 7.61) => [u, y, -.056];
  let tip = p(0, eave);
  for (const [u, v, y] of [[0, a, 4.11], [a, b, 2.53], [b, length, 4.11]]) {
    wall(u, v, -2.73, y);
    wall(u, v, y + 1.27, 6.34);
  }
  for (let i = 0; i <= lower.length; i++) {
    const u = i ? lower[i - 1].u1 : 0, v = lower[i]?.u0 ?? length;
    const next = lower[i]?.u1 ?? length;
    m.sheet(f, [p(u), p(v), tip], brick);
    if (v < next) m.sheet(f, [p(v), p(next), tip], brick);
    if (i % 3 === 2 || i === lower.length) {
      m.sheet(f, [p(next), p(next, eave), tip], brick);
      tip = p(next, eave);
    }
    m.slab(f, u, v, 2.18, 7.61, -.26, -.056, brick, i === 0 ? 'fr' : i === lower.length ? 'fl' : 'f');
  }
}

function row(m, f, length, count, eave, s, lowCell) {
  const holes = windows(length, count, count === 20 ? 1.35 : length / count);
  if (m.fine && lowCell) {
    holes.push({ u0: 1.67, u1: 2.4, y0: 1.46, y1: 2.47, bars: [3, 2] });
  }
  if (!m.fine) { farRows(m, f, length, eave, holes, s.brick); return; }
  wall(m, f, 0, length, -2.73, eave, s.brick, holes, { depth: .28, glass: '#455258', frame: '#899393' });
  for (const [i, h] of holes.entries()) {
    if (!(i % 2)) continue;
    const x = (h.u0 + h.u1) / 2;
    for (const y of [.89, i % 4 === 1 ? .35 : -1, i > 3 && i < holes.length - 4 ? 4.98 : -1]) {
      if (y < 0) continue;
      m.leaf(f, [[x - .13, y, .027], [x + .13, y, .027], [x + .13, y + .26, .027], [x - .13, y + .26, .027]], '#312324', metal);
    }
    m.slab(f, h.u0 - .08, h.u1 + .08, h.y1, h.y1 + .12, 0, .06, s.dark, 'ft');
  }
  for (let k = 0; k < count; k++) {
    const u = length * (k + .5) / count;
    for (const a of [u - .49, u, u + .49]) m.slab(f, a - .095, a + .095, eave - .47, eave - .26, .004, .1, s.dark, 'fu');
  }
  m.slab(f, 0, length, .77, .86, 0, .055, s.dark, 'ftu');
  m.slab(f, 0, length, eave - .27, eave, 0, .15, s.dark, 'ftu');
  for (const x of [.2, length * .332, length * .65, length - .2]) {
    const a = (y, w) => m.place(m.on(f, x, y, w));
    m.parts.bar(a(.36, .15), a(eave, .15), .133, '#493b37', { ...metal, sides: 5 });
    m.parts.bar(a(.36, .15), a(.22, .39), .14, '#493b37', { ...metal, sides: 5 });
  }
}

export function cellWing(m, { length, depth, centres, count, eave, top, vent, nine, reverse }, s) {
  row(m, front, length, count, eave, s);
  row(m, face(length, -depth, 0, -1), length, count, eave, s, nine);
  endWall(m, face(0, -depth / 2, -1, 0), depth, eave, top, reverse ? 'link' : 'yard', s, nine);
  endWall(m, face(length, -depth / 2, 1, 0), depth, eave, top, nine ? 'annex' : reverse ? 'yard' : 'link', s, nine);
  ridge(m, length, depth, eave, top, vent, centres, count !== 20);
}
