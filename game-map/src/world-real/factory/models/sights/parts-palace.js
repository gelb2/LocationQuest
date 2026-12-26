// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
// 궁궐 전각의 부품: 기와 지붕(우진각·팔작·맞배·모임), 처마와 서까래, 공포, 기둥과 창방, 창호와 벽, 월대와 돌난간, 마루와 잡상.
// 전각마다 값만 넣는다. 돌과 기와, 회벽은 마감 배열(벽 메시), 나무와 단청은 꼭짓점 색(부품 메시)이라 모형 하나는 늘 메시 두 장이다.
import * as THREE from 'three';
import { face, Mason } from '../mason.js';
import { HANJA } from './hanja-palace.js';

/** 단청과 나무, 기와의 밑색. 전각마다 paint로 덮어쓴다. */
export const PAINT = {
  post: '#7e3428', beam: '#3f7a68', board: '#8c4030', soffit: '#6f3527', rafter: '#4a8571', tip: '#a9c4ae', flying: '#33695a', dot: '#d8d2bd',
  arm: '#4b8a74', arm2: '#a5503a', tongue: '#5d9a84', gold: '#c9a24a', blue: '#3d5f86', white: '#dcd6c4', red: '#a33f2e',
  door: '#5f8873', lattice: '#77a08b', paper: '#a79f8a', panel: '#4f7a66', eave: '#54585a', disc: '#8d9291', ridge: '#5d6163', beast: '#8a877e', iron: '#3c3a36',
};
/** 단청을 하지 않은 집(백골집)의 나무색. */
export const PLAIN = { post: '#6f5038', beam: '#7a5a40', board: '#a08c70', soffit: '#a59a86', rafter: '#7b5c42', tip: '#94775a', flying: '#6d4f38', dot: '#94775a', arm: '#7f5f45', arm2: '#735439', tongue: '#7f5f45', gold: '#7a5a40', blue: '#7a5a40', white: '#cfc8b8', red: '#6f5038', door: '#6d5038', lattice: '#7d5f45', paper: '#cbc4b2', panel: '#66492f' };

const lerp = (a, b, t) => a + (b - a) * t, mix = (p, q, t) => p.map((v, i) => lerp(v, q[i], t)), wood = { rough: .78 }, colors = new Map(), rgb = hex => colors.get(hex) ?? colors.set(hex, new THREE.Color(hex)).get(hex);
export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const sum = list => list.reduce((s, v) => s + v, 0);

/** 부품 재질의 볼록 다각형 한 장(모형 좌표). 재질이 양면이라 도는 방향을 따지지 않는다. 넓이가 없는 삼각형은 버린다. */
export function flat(m, points, hex, { rough = .78, metal = 0, glow = 0 } = wood) {
  const { parts } = m, p = points.map(q => m.place(q)), { r, g, b } = rgb(hex), start = parts.position.length / 3, tri = []; let n;
  for (let i = 2; i < p.length; i++) {
    const [a, c, d] = [p[0], p[i - 1], p[i]], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = Math.hypot(...k);
    if (s > 1e-5) { tri.push(i); n ??= k.map(q => q / s); }
  }
  if (!n) return;
  for (const q of p) { parts.position.push(q[0], q[1], q[2]); parts.normal.push(n[0], n[1], n[2]); parts.color.push(r, g, b); parts.finish.push(rough, metal, glow); }
  for (const i of tri) { parts.index.push(start); parts.index.push(start + i - 1); parts.index.push(start + i); }
}
/** 벽면 f의 사각형. */
const pane = (m, f, u0, u1, y0, y1, w, hex, finish) => flat(m, [m.on(f, u0, y0, w), m.on(f, u1, y0, w), m.on(f, u1, y1, w), m.on(f, u0, y1, w)], hex, finish);
/** 벽면 f의 각재. sides: f 앞, u 아래, t 위, l·r 옆. */
export function beam(m, f, u0, u1, y0, y1, w0, w1, hex, sides = 'fu', finish) {
  if (sides.includes('f')) pane(m, f, u0, u1, y0, y1, w1, hex, finish);
  if (sides.includes('u')) flat(m, [m.on(f, u0, y0, w0), m.on(f, u1, y0, w0), m.on(f, u1, y0, w1), m.on(f, u0, y0, w1)], hex, finish);
  if (sides.includes('t')) flat(m, [m.on(f, u0, y1, w0), m.on(f, u1, y1, w0), m.on(f, u1, y1, w1), m.on(f, u0, y1, w1)], hex, finish);
  if (sides.includes('l')) flat(m, [m.on(f, u0, y0, w0), m.on(f, u0, y0, w1), m.on(f, u0, y1, w1), m.on(f, u0, y1, w0)], hex, finish);
  if (sides.includes('r')) flat(m, [m.on(f, u1, y0, w0), m.on(f, u1, y0, w1), m.on(f, u1, y1, w1), m.on(f, u1, y1, w0)], hex, finish);
}

/** 둥근 기둥(sides 8)이나 모난 기둥(sides 4). 위아래 뚜껑이 없다. */
export function post(m, [x, z], y0, y1, r, hex, { sides = 8, top = r, turn = sides === 4 ? Math.PI / 4 : 0, finish = wood } = {}) {
  const { parts } = m, c = rgb(hex), flatSided = sides === 4, start = parts.position.length / 3, { rough = .78, metal = 0, glow = 0 } = finish;
  for (let i = 0; i < sides; i++) for (const k of flatSided ? [0, 1] : [0]) for (const [y, q] of [[y0, r], [y1, top]]) {
    const a = turn + (i + k) * 2 * Math.PI / sides, b = flatSided ? turn + (i + .5) * 2 * Math.PI / sides : a, p = m.place([x + Math.cos(a) * q, y, z + Math.sin(a) * q]), nx = Math.cos(b), nz = Math.sin(b);
    parts.position.push(p[0], p[1], p[2]); parts.normal.push(nx * m.cos + nz * m.sin, 0, nz * m.cos - nx * m.sin); parts.color.push(c.r, c.g, c.b); parts.finish.push(rough, metal, glow);
  }
  for (let i = 0; i < sides; i++) {
    const a = start + (flatSided ? i * 4 : i * 2), b = flatSided ? a + 2 : start + (i + 1) % sides * 2;
    for (const t of [a, a + 1, b, b, a + 1, b + 1]) parts.index.push(t);
  }
}

/** 마감 배열로 그리는 부드러운 겉면(기와 지붕). grid[줄][칸] = [x, y, z, 가로 m, 세로 m]. */
function skin(m, grid, finish) {
  const { wall } = m, rows = grid.length, cols = grid[0].length, [tw, th] = wall.tiles[finish.layer], P = grid.map(row => row.map(p => m.place(p))), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], start = wall.position.length / 3;
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    let u = sub(P[i][Math.min(cols - 1, k + 1)], P[i][Math.max(0, k - 1)]); const v = sub(P[Math.min(rows - 1, i + 1)][k], P[Math.max(0, i - 1)][k]);
    if (Math.hypot(...u) < 1e-4) u = sub(P[Math.max(0, i - 1)][Math.min(cols - 1, k + 1)], P[Math.max(0, i - 1)][Math.max(0, k - 1)]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const s = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1; n = n.map(q => q / s);
    wall.position.push(...P[i][k]); wall.normal.push(...n); wall.uv.push(grid[i][k][3] / tw, grid[i][k][4] / th / 6); wall.color.push(...finish.tint); wall.slot.push(finish.layer, finish.wear, finish.dirt, 40);
  }
  const stat = wall.parts.body ??= { tris: 0, area: 0 };
  for (let i = 1; i < rows; i++) for (let k = 1; k < cols; k++) {
    const at = (r, c) => start + r * cols + c, q = [[i - 1, k - 1], [i - 1, k], [i, k], [i, k - 1]];
    for (const t of [[0, 1, 2], [0, 2, 3]]) {
      const [a, b, c] = t.map(j => P[q[j][0]][q[j][1]]), u = sub(b, a), v = sub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], area = Math.hypot(...n) / 2;
      if (area < 1e-5) continue;
      const ids = t.map(j => at(...q[j])); wall.index.push(...(n[1] >= 0 ? ids : [ids[0], ids[2], ids[1]])); stat.tris++; stat.area += area;
    }
  }
}

/** 길을 따라 선 마루(용마루·내림마루·추녀마루). points는 바닥 가운데, width·height는 두께와 높이, across는 옆 방향 [x, z]. */
function ridge(m, points, width, height, finish, { ends = true, cap } = {}) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / L * width / 2, nz = (b[0] - a[0]) / L * width / 2, h0 = height[0] ?? height, h1 = height[1] ?? height, n = points.length - 1, ha = lerp(h0, h1, (i - 1) / n), hb = lerp(h0, h1, i / n), up = (p, s, h) => [p[0] + nx * s, p[1] + h, p[2] + nz * s];
    for (const s of [1, -1]) m.poly([up(a, s, -.25), up(b, s, -.25), up(b, s, hb), up(a, s, ha)], finish, [nx * s, 0, nz * s]);
    m.poly([up(a, 1, ha), up(b, 1, hb), up(b, -1, hb), up(a, -1, ha)], cap ?? finish, [0, 1, 0]);
    if (ends && (i === 1 || i === n)) for (const [p, h, d] of [i === 1 ? [a, ha, -1] : undefined, i === n ? [b, hb, 1] : undefined].filter(Boolean)) m.poly([up(p, 1, -.25), up(p, -1, -.25), up(p, -1, h), up(p, 1, h)], finish, [(b[0] - a[0]) * d, 0, (b[2] - a[2]) * d]);
  }
}

/** 얇은 조각상: 옆모습 외곽선(밖으로 가는 거리, 높이)을 두께만큼 세운다. 취두·용두·잡상에 쓴다. */
export function figure(m, [x, y, z], [dx, dz], outline, size, thick, hex) {
  const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, at = ([a, b], s) => [x + ux * a * size - uz * s * thick / 2, y + b * size, z + uz * a * size + ux * s * thick / 2], v = outline.map(p => new THREE.Vector2(...p));
  for (const t of THREE.ShapeUtils.triangulateShape(v, [])) for (const s of [1, -1]) flat(m, t.map(i => at(outline[i], s)), hex, { rough: .82 });
  outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; if (q[1] > .02 || p[1] > .02) flat(m, [at(p, 1), at(q, 1), at(q, -1), at(p, -1)], hex, { rough: .82 }); });
}
/** 취두: 용마루를 문 독수리 머리. 안쪽이 -a다. */
const EAGLE = [[-.5, 0], [.34, 0], [.42, .5], [.3, .95], [.46, 1.2], [.1, 1.42], [-.22, 1.3], [-.3, 1], [-.12, .8], [-.42, .62]];
const DRAGON = [[-.4, 0], [.42, 0], [.62, .28], [.5, .62], [.18, .6], [.05, .92], [-.22, .78], [-.4, .4]];
const BEAST = [[-.3, 0], [.32, 0], [.3, .34], [.2, .56], [.36, .72], [.26, 1], [-.02, 1.02], [-.1, .72], [-.26, .42]];

/**
 * 지붕의 꼴. 네모 지붕은 앞뒤와 양옆 네 면, 모임지붕은 sides개의 면이다.
 * X·Z = 처마 끝까지의 반폭과 반깊이, y = 처마 끝(가운데) 높이, rise = 처마에서 마루까지, run = 처마에서 마루까지의 수평 거리(기본 Z),
 * hip = 옆면이 안으로 드는 비율(1이면 추녀마루가 45도), gable = 합각이 시작되는 깊이(1이면 우진각), curl·sweep = 귀솟음과 안허리, bend = 용마루 양끝의 솟음, sag = 물매의 휘어짐.
 */
export function roofShape({ X, Z, y, rise, run = Z, hip = 1, gable = 1, curl = .6, sweep = .35, bend = .25, sag = .36, over = .45, sides, power = 2.4 }) {
  const fade = gable < 1 ? gable : 1, ease = d => (1 - Math.min(1, Math.max(0, d) / fade)) ** 2, climb = d => rise * ((1 - sag) * d + sag * d * d), k = sides ? Math.tan(Math.PI / sides) : 1;
  const make = (nx, nz, half, out, end, near) => {
    const f = face(0, 0, nx, nz), at = (t, d, free) => { const e = free ? 0 : ease(d), c = Math.abs(t) ** power, h = free ?? half(d); return [t * h + Math.sign(t) * c * sweep * k * e, y + climb(d) + curl * c * e + (free ? bend * t * t * Math.max(0, d - gable) / (1 - gable || 1) : 0), out(d) + c * sweep * e]; };
    return { f, at, half, out, end, near };
  };
  if (sides) return { faces: range(sides, i => { const a = Math.PI / 2 + i * 2 * Math.PI / sides; return make(Math.cos(a), Math.sin(a), d => (Z - run * d) * k, d => Z - run * d, 1, true); }), climb, X, Z, y, rise, run, gable: 1, sides, curl, top: y + rise };
  const wide = d => X - hip * run * d, deep = d => Z - run * d, free = gable < 1 ? wide(gable) + over : undefined;
  return { faces: [make(0, 1, wide, deep, 1, true), make(0, -1, wide, deep, 1, true), ...(gable > 0 ? [make(1, 0, deep, wide, gable, false), make(-1, 0, deep, wide, gable, false)] : [])], climb, X, Z, y, rise, run, gable, hip, free, over, curl, bend, top: y + rise, wide, deep };
}

/** 기와 면. d1까지만 덮으면 아래층 지붕이다. */
function tiles(m, R, finish, d1 = 1) {
  const cols = m.fine ? Math.max(6, Math.min(16, Math.round(R.X / 1.4))) : 4, rows = m.fine ? 7 : 3;
  const patch = (side, from, to, n, free) => {
    const line = []; let v = 0, last;
    for (let i = 0; i <= n; i++) {
      const d = lerp(from, to, i / n), mid = side.at(0, d, free); if (last) v += Math.hypot(mid[1] - last[1], mid[2] - last[2]); last = mid;
      line.push(range(cols + 1, c => { const t = Math.sin((c / cols * 2 - 1) * Math.PI / 2) * .35 + (c / cols * 2 - 1) * .65, p = side.at(t, d, free); return [...m.on(side.f, p[0], p[1], p[2]), p[0], v]; }));
    }
    skin(m, line, finish);
  };
  for (const side of R.faces) {
    const stop = Math.min(d1, side.end, R.gable || 1);
    if (R.gable > 0) patch(side, 0, stop, stop < .7 ? Math.max(2, Math.round(rows * .7)) : rows);
    if (side.near && R.gable < 1 && d1 === 1) patch(side, R.gable, 1, R.gable ? Math.max(2, Math.round(rows * .7)) : rows, R.free);
  }
}

/** 합각벽과 박공. 맞배지붕(gable 0)은 풍판이 된다. */
function gables(m, R, paint, { board = 'wood', set = .3, down = 0 } = {}) {
  if (R.sides || R.gable >= 1) return;
  const x0 = R.gable ? R.free - R.over : board === 'brick' ? R.X + .72 : R.free, y = d => R.y + R.climb(d), n = m.fine ? 5 : 2, fin = board === 'brick' ? m.finish('long-brick', '#8a6f5e', .3, .3) : undefined;
  for (const s of [1, -1]) {
    const x = s * (x0 - (R.gable ? 0 : set)), base = R.gable ? y(R.gable) - .1 : R.y - down;
    for (let i = 0; i < n; i++) for (const q of [1, -1]) {
      const a = lerp(R.gable, 1, i / n), b = lerp(R.gable, 1, (i + 1) / n), p = [[x, base, q * R.deep(a)], [x, base, q * R.deep(b)], [x, y(b), q * R.deep(b)], [x, y(a), q * R.deep(a)]];
      if (fin) m.poly(p, fin, [s, 0, 0]); else flat(m, p, paint.board);
      // 박공널: 지붕 끝 바로 안쪽에 물매를 따라 붙는 널.
      const w = s * (R.free - .06), h = .5, z0 = q * R.deep(a), z1 = q * R.deep(b); flat(m, [[w, y(a) - h, z0], [w, y(b) - h, z1], [w, y(b) - .04, z1], [w, y(a) - .04, z0]], paint.post);
      if (m.fine || !R.gable) flat(m, [[w, y(a) - h, z0], [w, y(b) - h, z1], [x, y(b) - h * .8, z1], [x, y(a) - h * .8, z0]], paint.soffit);
    }
    if (m.fine && !fin) for (let z = -R.deep(R.gable) * .85; z < R.deep(R.gable) * .86; z += .62) { const d = 1 - Math.abs(z) / R.run; if (y(d) - .5 > base) flat(m, [[x + s * .04, base, z - .05], [x + s * .04, base, z + .05], [x + s * .04, y(d) - .5, z + .05], [x + s * .04, y(d) - .5, z - .05]], paint.post); }
  }
}

/** 처마 끝의 기와 두께와 막새, 처마 밑 널과 서까래. body = 처마가 앉는 외목도리의 [반폭, 반깊이, 높이]. double이면 겹처마(부연)다. */
function eaves(m, R, body, paint, { double = true, pitch = .46, thick = .3, rafters = true } = {}) {
  const [bx, bz, by] = body;
  R.faces.forEach((side, index) => {
    const { f } = side, inHalf = R.sides ? bz * Math.tan(Math.PI / R.sides) : index < 2 ? bx : bz, inOut = R.sides || index < 2 ? bz : bx, outHalf = side.half(0), cols = m.fine ? Math.max(6, Math.round(outHalf / 1.5)) : 2;
    if (R.gable === 0 && index > 1) return;
    const edge = t => side.at(t, 0, R.gable === 0 ? R.free : undefined), inner = t => [t * (R.gable === 0 ? R.free : inHalf), by, inOut], drop = R.gable === 0 ? 0 : .1 * (outHalf - inHalf) / 4 + .12;
    const low = t => { const p = edge(t); return [p[0], p[1] - thick, p[2] - .08]; }, midway = t => { const p = mix(inner(t), low(t), double ? .62 : 1); return [p[0], p[1] - (double ? drop : 0), p[2]]; };
    const on = p => m.on(f, p[0], p[1], p[2]), strip = (a, b, hex) => { for (let i = 0; i < cols; i++) { const t0 = i / cols * 2 - 1, t1 = (i + 1) / cols * 2 - 1; flat(m, [on(a(t0)), on(a(t1)), on(b(t1)), on(b(t0))], hex); } };
    const face0 = t => { const p = edge(t); return [p[0], p[1] - thick * .55, p[2]]; };
    strip(edge, face0, paint.eave); strip(face0, low, paint.post); strip(inner, midway, paint.soffit); if (double) { const rim = t => { const p = midway(t); return [p[0], p[1] + .16, p[2]]; }; strip(midway, rim, paint.post); strip(rim, low, paint.soffit); }
    if (!m.fine || !rafters) return;
    const n = Math.round(outHalf * 2 / pitch), reach = outHalf - inHalf;
    for (let i = 0; i <= n; i++) {
      const u = (i / n * 2 - 1) * .985, tuck = (R.gable === 0 ? 1 : Math.min(1, inHalf * .86 / (Math.abs(u) * outHalf || 1))), foot = Math.abs(u) * outHalf < inHalf * .86 || R.gable === 0 ? u * outHalf : Math.sign(u) * (inHalf * .86 + (Math.abs(u) * outHalf - inHalf * .86) * .14 * inHalf / (reach + .14 * inHalf));
      const e = low(u), a = [foot, by - .02, inOut], c = midway(u), k = tuck < 1 ? lerp(foot, e[0], .62) : e[0], b = [double ? k : e[0], double ? c[1] - .02 : e[1], double ? c[2] : e[2]], r = Math.min(.1, pitch * .2);
      const vee = (p, q, wide, tall, hex) => { flat(m, [on([p[0] - wide, p[1], p[2]]), on([q[0] - wide, q[1], q[2]]), on([q[0], q[1] - tall, q[2]]), on([p[0], p[1] - tall, p[2]])], hex); flat(m, [on([p[0] + wide, p[1], p[2]]), on([q[0] + wide, q[1], q[2]]), on([q[0], q[1] - tall, q[2]]), on([p[0], p[1] - tall, p[2]])], hex); };
      vee(a, b, r, r * 1.7, paint.rafter); flat(m, [on([b[0] - r, b[1] + .02, b[2] + .02]), on([b[0] + r, b[1] + .02, b[2] + .02]), on([b[0], b[1] - r * 1.8, b[2] + .02])], paint.tip);
      if (double) { const g = [b[0], b[1] + .16, b[2] - .05], h = [e[0], e[1] + .02, e[2] - .02]; vee(g, h, .07, .13, paint.flying); flat(m, [on([h[0] - .07, h[1], h[2] + .02]), on([h[0] + .07, h[1], h[2] + .02]), on([h[0], h[1] - .14, h[2] + .02])], paint.dot); }
      const q = edge(u), o = pitch * .2; flat(m, [on([q[0] - o, q[1] + .03, q[2] + .025]), on([q[0] + o, q[1] + .03, q[2] + .025]), on([q[0], q[1] - o * 1.7, q[2] + .025])], paint.disc);
    }
  });
}

/** 마루와 장식. white면 양성바름, beasts = 추녀마루의 잡상 수, eagle = 취두 크기(없으면 0). */
function crests(m, R, paint, { white = true, beasts = 0, eagle = 1.5, d1 = 1, width = .42, height = .75, dragon = .9, bare = false } = {}) {
  const skinOf = white ? m.finish('stucco', '#cfcabd', .25, .35) : m.finish('stucco', '#6c7072', .4, .5), [front, back] = R.faces, n = m.fine ? 6 : 2;
  if (R.sides) {
    for (const side of R.faces) { const p = range(n + 1, i => { const q = side.at(1, i / n * .97); return m.on(side.f, q[0], q[1] - .05, q[2]); }); ridge(m, p, width * .7, height * .45, skinOf); if (beasts && m.fine) { const a = p[0]; for (let i = 0; i < beasts; i++) { const t = (i + .6) * .42 / Math.hypot(...a.map((v, k) => v - p[n][k])), q = mix(a, p[n], t); figure(m, [q[0], q[1] + height * .4, q[2]], [a[0] - p[n][0], a[2] - p[n][2]], BEAST, .5, .2, paint.beast); } } }
    return;
  }
  const hipTop = Math.min(d1, R.gable), topHalf = R.gable < 1 ? R.free : R.wide(1);
  if (d1 === 1) {
    if (bare) eagle = 0;
    const line = range(n + 1, i => { const t = i / n * 2 - 1; return [t * (topHalf - .1), R.top - .08 + (R.gable < 1 ? R.bend * t * t : R.bend * .4 * t * t), 0]; });
    if (bare) ridge(m, line.map(([x, y, z]) => [x, y - .12, z]), .9, .16, m.finish('stucco', '#5b6062', .4, .5)); else ridge(m, line, width * 1.05, height, skinOf);
    if (eagle && m.fine) for (const s of [1, -1]) figure(m, [s * (topHalf - eagle * .28), line[n][1] + (white ? .05 : 0), 0], [s, 0], EAGLE, eagle, width * 1.25, paint.ridge);
    else if (eagle) for (const s of [1, -1]) m.box(...[s * topHalf - .45, s * topHalf + .45], R.top, R.top + eagle * 1.25, -.25, .25, skinOf, 'fblr');
    if (R.gable < 1) for (const side of [front, back]) for (const s of [1, -1]) {
      const a = R.gable || 0, p = range(4, i => { const q = side.at(1, lerp(a + (a ? 0 : .06), .985, i / 3), R.free); return m.on(side.f, s * (q[0] - .28), q[1] - .05, q[2]); });
      ridge(m, m.fine ? p : [p[0], p[3]], width * .8, height * .6, skinOf);
      if (m.fine && dragon) figure(m, [p[0][0], p[0][1] + height * .3, p[0][2]], [p[0][0] - p[3][0], p[0][2] - p[3][2]], DRAGON, dragon, width, paint.ridge);
    }
  }
  if (R.gable > 0) for (const side of [front, back]) for (const s of [1, -1]) {
    const p = range(n + 1, i => { const q = side.at(1, lerp(.01, hipTop, i / n)); return m.on(side.f, s * q[0], q[1] - .05, q[2]); });
    ridge(m, p, width * .8, [height * .42, height * .6], skinOf);
    if (!m.fine) continue;
    const a = p[0], z = p[n], L = Math.hypot(z[0] - a[0], z[2] - a[2]), d = [a[0] - z[0], a[2] - z[2]];
    // 잡상은 추녀마루 끝에서부터 한 줄로 앉고, 그 뒤에 용두가 온다.
    const on = v => { const t = Math.min(.999, v / L) * n, i = Math.floor(t); return mix(p[i], p[i + 1], t - i); }, step = Math.min(.62, L * .62 / (beasts || 1));
    for (let i = 0; i < beasts; i++) { const q = on(.35 + i * step); figure(m, [q[0], q[1] + height * .46, q[2]], d, BEAST, i ? .56 : .66, .24, paint.beast); }
    if (dragon) { const q = on(.55 + beasts * step); figure(m, [q[0], q[1] + height * .45, q[2]], d, DRAGON, dragon, width * .9, paint.ridge); }
    // 추녀 끝의 토수.
    const q = side.at(1, 0), c = m.on(side.f, s * q[0], q[1] - .42, q[2]); figure(m, [c[0] - d[0] / L * .2, c[1], c[2] - d[1] / L * .2], d, DRAGON, .5, .26, paint.ridge);
  }
}

/** 공포 한 줄. us = 공포가 앉는 자리(벽면 u), out = 외목도리까지 나온 거리, tiers = 출목 수. */
function brackets(m, f, half, us, y, h, out, tiers, paint) {
  if (!m.fine) { flat(m, [m.on(f, -half, y, 0), m.on(f, half, y, 0), m.on(f, half + out, y + h, out), m.on(f, -half - out, y + h, out)], paint.arm); return; }
  pane(m, f, -half, half, y, y + h, .03, paint.board); flat(m, [m.on(f, -half, y + h, 0), m.on(f, half, y + h, 0), m.on(f, half + out, y + h, out), m.on(f, -half - out, y + h, out)], paint.soffit);
  const step = h / (tiers + .7);
  for (let i = 1; i <= tiers; i++) { const w = out * i / tiers, top = y + step * (i + .7); beam(m, f, -half - w, half + w, top - .1, top + .08, w - .1, w + .08, i === tiers ? paint.beam : paint.arm, 'fu'); }
  for (const u of us) {
    pane(m, f, u - .2, u + .2, y, y + step * .45, .24, paint.arm2);
    for (let i = 0; i <= tiers; i++) {
      const w = out * i / tiers + .1, y0 = y + step * (i + .12), y1 = y0 + step * .52, a = i % 2 ? .5 : .4, tone = i % 2 ? paint.arm2 : paint.arm;
      // 첨차: 밑이 둥글게 깎인 가로 팔. 양 끝의 소로를 흰 띠로 얹는다.
      flat(m, [m.on(f, u - a * .55, y0, w), m.on(f, u + a * .55, y0, w), m.on(f, u + a, y1, w), m.on(f, u - a, y1, w)], tone); flat(m, [m.on(f, u - a, y1, w - .14), m.on(f, u + a, y1, w - .14), m.on(f, u + a, y1, w), m.on(f, u - a, y1, w)], paint.white);
      if (i === tiers) continue;
      // 쇠서: 바깥으로 뻗으며 끝이 들린 혀.
      const e = out * (i + 1) / tiers + .34, v = [[.02, y0 - step * .1], [e * .8, y0], [e, y1 + step * .1], [.02, y1]];
      for (const s of [-.07, .07]) flat(m, v.map(([q, r]) => m.on(f, u + s, r, q)), paint.tongue);
      flat(m, [m.on(f, u - .07, v[1][1], v[1][0]), m.on(f, u + .07, v[1][1], v[1][0]), m.on(f, u + .07, v[2][1], v[2][0]), m.on(f, u - .07, v[2][1], v[2][0])], paint.gold); flat(m, [m.on(f, u - .07, v[0][1], .02), m.on(f, u + .07, v[0][1], .02), m.on(f, u + .07, v[1][1], v[1][0]), m.on(f, u - .07, v[1][1], v[1][0])], paint.tongue);
    }
  }
}
/** 익공: 기둥머리에서 뻗은 혀와 칸 사이의 화반. */
function wings(m, f, half, posts, y, h, out, tiers, paint) {
  if (!m.fine) { pane(m, f, -half, half, y, y + h, .02, paint.board); return; }
  pane(m, f, -half, half, y, y + h, .02, paint.board); beam(m, f, -half - out, half + out, y + h - .24, y + h, 0, out + .12, paint.beam, 'fut');
  for (const u of posts) for (let i = 0; i < tiers; i++) {
    const e = out + .5 - i * .12, y0 = y + h * (i / (tiers + .4)), y1 = y0 + h * .46;
    for (const s of [-.08, .08]) flat(m, [[.02, y0 - .1], [e * .7, y0], [e, y1], [.02, y1]].map(([q, r]) => m.on(f, u + s, r, q)), i % 2 ? paint.arm : paint.tongue);
    flat(m, [m.on(f, u - .08, y0, e * .7), m.on(f, u + .08, y0, e * .7), m.on(f, u + .08, y1, e), m.on(f, u - .08, y1, e)], paint.gold); pane(m, f, u - .24, u + .24, y1 - .1, y1 + .06, .2, paint.white);
  }
  for (let i = 1; i < posts.length; i++) { const a = posts[i - 1], b = posts[i], n = b - a > 3.6 ? 2 : 1; for (let k = 1; k <= n; k++) { const u = lerp(a, b, k / (n + 1)); flat(m, [m.on(f, u - .14, y, .08), m.on(f, u + .14, y, .08), m.on(f, u + .32, y + h * .72, .08), m.on(f, u - .32, y + h * .72, .08)], paint.arm); } }
}

/** 창방과 평방, 그 끝마다 머리초의 색띠. */
function lintel(m, f, half, posts, y, h, paint, { plate = .22, r = .3, decor = true } = {}) {
  beam(m, f, -half, half, y - h, y, -.05, r * .7, paint.beam, 'fu');
  if (plate) beam(m, f, -half - .25, half + .25, y, y + plate, -.1, r + .06, m.fine ? paint.arm2 : paint.beam, 'fut');
  if (!m.fine || !decor) return;
  for (let i = 1; i < posts.length; i++) for (const [a, s] of [[posts[i - 1] + r, 1], [posts[i] - r, -1]]) {
    let u = a; for (const [w, hex] of [[.14, paint.white], [.2, paint.red], [.08, paint.gold], [.22, paint.blue], [.07, paint.white]]) { pane(m, f, Math.min(u, u + w * s), Math.max(u, u + w * s), y - h + .03, y - .03, r * .7 + .015, hex); u += w * s; }
  }
}

/** 창호. style: comb 띠살, flower 꽃살(빗살), plank 판문. leaves = 문짝 수, sill = 궁판 높이의 비율, transom = 교창 높이. */
export function doors(m, f, u0, u1, y0, y1, w, paint, { leaves = 4, style = 'comb', sill = .27, transom = 0, glow = 0 } = {}) {
  if (!m.fine) { pane(m, f, u0, u1, y0, y1, w, style === 'plank' ? paint.post : paint.door); return; }
  const top = y1 - transom, wide = (u1 - u0) / leaves, line = (a, b, t, hex = paint.lattice) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = -(b[1] - a[1]) / L * t / 2, q = (b[0] - a[0]) / L * t / 2; flat(m, [m.on(f, a[0] - p, a[1] - q, w + .045), m.on(f, b[0] - p, b[1] - q, w + .045), m.on(f, b[0] + p, b[1] + q, w + .045), m.on(f, a[0] + p, a[1] + q, w + .045)], hex); };
  const cross = (a, b, c, d, n) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, W = b - a, H = d - c, k = Math.min(1, H / W); for (const s of [1, -1]) { const u = a + W * t, r = W * k / 2 * .98; let p = u - r, q = u + r; const lo = Math.max(a, p), hi = Math.min(b, q); if (hi - lo > .08) line([lo, s > 0 ? c + (lo - p) / (q - p) * H : d - (lo - p) / (q - p) * H], [hi, s > 0 ? c + (hi - p) / (q - p) * H : d - (hi - p) / (q - p) * H], .05); } } };
  if (style === 'plank') {
    for (let i = 0; i < leaves; i++) { const a = u0 + i * wide + .04, b = a + wide - .08; pane(m, f, a, b, y0 + .06, y1 - .06, w, paint.post); for (const v of [.18, .5, .82]) pane(m, f, a, b, lerp(y0, y1, v) - .06, lerp(y0, y1, v) + .06, w + .04, paint.board); }
    return;
  }
  pane(m, f, u0, u1, y0, y1, w, paint.paper, { rough: .9, glow });
  if (transom) { pane(m, f, u0, u1, top - .09, top + .05, w + .05, paint.door); cross(u0 + .05, u1 - .05, top + .08, y1 - .04, Math.max(3, Math.round((u1 - u0) / transom * 1.6))); }
  for (let i = 0; i < leaves; i++) {
    const a = u0 + i * wide + .02, b = a + wide - .04, s = .09, base = y0 + (top - y0) * sill;
    for (const [p, q, r, t] of [[a, a + s, y0, top - .1], [b - s, b, y0, top - .1], [a + s, b - s, top - .2, top - .1], [a + s, b - s, y0, y0 + .1]]) pane(m, f, p, q, r, t, w + .05, paint.door);
    if (sill > .05) { pane(m, f, a + s, b - s, y0 + .1, base, w + .03, paint.panel); pane(m, f, a + s, b - s, base - .05, base + .05, w + .05, paint.door); }
    const c = sill > .05 ? base + .05 : y0 + .1, d = top - .2;
    if (style === 'flower') cross(a + s, b - s, c, d, 5);
    else { const n = Math.max(3, Math.round((b - a) / .2)); for (let k = 1; k < n; k++) line([lerp(a, b, k / n), c], [lerp(a, b, k / n), d], .035); for (const v of [.06, .13, .46, .54, .87, .94]) line([a + s, lerp(c, d, v)], [b - s, lerp(c, d, v)], .035); }
  }
}

/** 기둥 사이 한 칸. kind: d 문, f 꽃살문, p 판문, w 벽 위의 창, s 회벽, b 화방벽(벽돌), o 트임. */
function infill(m, f, u0, u1, y0, y1, w, kind, paint, o) {
  if (kind === 'o') return;
  const plaster = () => m.finish('hanok', o.plaster ?? '#d9d2c0', .2, .3), frame = m.fine ? .16 : 0;
  if (frame) { pane(m, f, u0, u1, y0, y0 + frame, w + .06, paint.post); pane(m, f, u0, u1, y1 - frame, y1, w + .06, paint.post); }
  const a = y0 + frame, b = y1 - frame, leaves = o.leaves ?? Math.max(2, Math.round((u1 - u0) / 1.15 / 2) * 2);
  // 벽 마감은 바깥만 보이므로 트인 칸으로 들여다보이는 안쪽 면을 한 장 댄다.
  if (m.fine && 'sbw'.includes(kind)) pane(m, f, u0, u1, a, b, w - .08, '#b9b09c');
  if (kind === 'd' || kind === 'f') doors(m, f, u0, u1, a, b, w, paint, { leaves, style: kind === 'f' ? 'flower' : 'comb', sill: o.sill, transom: o.transom ?? 0, glow: o.glow ?? 0 });
  else if (kind === 'p') doors(m, f, u0, u1, a, b, w, paint, { leaves: 2, style: 'plank' });
  else if (kind === 's') { m.slab(f, u0, u1, a, b, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, lerp(a, b, .55) - .07, lerp(a, b, .55) + .07, w + .05, paint.post); }
  else if (kind === 'b') { const h = lerp(a, b, .52); m.slab(f, u0, u1, y0, h, 0, w + .14, m.finish('stone', o.stone ?? '#b9b3a6', .4, .5), 'flrt'); m.slab(f, u0, u1, h, b, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, h, h + .13, w + .16, paint.post); }
  else if (kind === 'w') { const h = lerp(a, b, .36); m.slab(f, u0, u1, a, h, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, h - .06, h + .08, w + .06, paint.post); doors(m, f, u0, u1, h + .08, b, w, paint, { leaves: o.leaves ?? 4, sill: 0, transom: 0 }); }
}

/** 모형 안의 다른 자리에 돌려 세울 작은 틀. 같은 메시에 쌓는다. */
export const nested = (m, x, y, z, turn = 0) => new Mason(m.lib, { at: m.place([x, y, z]), turn: Math.atan2(m.sin, m.cos) + turn, fine: m.fine, wall: m.wall, parts: m.parts, trees: m.trees });

/** 나무 난간(계자난간). 바닥 널과 난간대, 살대. */
export function railing(m, f, u0, u1, y, w, paint, { h = .85, pitch = 1.1, floor = .22 } = {}) {
  beam(m, f, u0, u1, y - floor, y, w - .5, w + .08, paint.post, 'fu'); if (!m.fine) { pane(m, f, u0, u1, y, y + h, w, paint.post); return; }
  pane(m, f, u0, u1, y + .1, y + h * .52, w, paint.panel); beam(m, f, u0, u1, y + h - .09, y + h, w - .02, w + .1, paint.post, 'fut'); beam(m, f, u0, u1, y + h * .52, y + h * .6, w, w + .05, paint.post, 'f');
  const n = Math.max(1, Math.round((u1 - u0) / pitch)); for (let i = 0; i <= n; i++) { const u = lerp(u0 + .05, u1 - .05, i / n); flat(m, [m.on(f, u - .05, y, w + .01), m.on(f, u + .05, y, w + .01), m.on(f, u + .05, y + h, w + .09), m.on(f, u - .05, y + h, w + .09)], paint.beam); }
}

/** 기둥 줄. 칸 너비 목록을 가운데를 0으로 하는 기둥 자리로. */
export const stations = bays => { const half = sum(bays) / 2; let u = -half; return [u, ...bays.map(b => u += b)]; };

/** 몸체 한 층: 기둥, 창방·평방, 칸마다 창호나 벽. bays = [앞면 칸, 옆면 칸], fill = 앞·뒤·오른쪽·왼쪽의 칸 글자. */
export function storey(m, { bays, y, h, r = .28, fill = ['d', 's', 's', 's'], paint, square = false, lintelH = .42, plate = .22, base = true, inset = 0, decor = true, transom, sill, plaster, stone, leaves, glow }) {
  const [front, side] = bays, X = sum(front) / 2, Z = sum(side) / 2, xs = stations(front), zs = stations(side), stoneOf = m.finish('stone', '#bdb7aa', .3, .4);
  const faces = [[face(0, Z, 0, 1), xs, X], [face(0, -Z, 0, -1), xs.map(v => -v).reverse(), X], [face(X, 0, 1, 0), zs.map(v => -v).reverse(), Z], [face(-X, 0, -1, 0), zs, Z]];
  faces.forEach(([f, us, half], i) => {
    const spec = fill[i] ?? fill[3] ?? fill[1], n = us.length - 1, kinds = spec.length >= n ? [...spec] : range(n, k => spec[Math.min(k, n - 1 - k, spec.length - 1)]);
    lintel(m, f, half, us, y + h, lintelH, paint, { plate, r, decor });
    for (let k = 0; k < n; k++) infill(m, f, us[k] + r * .7, us[k + 1] - r * .7, y, y + h - lintelH, -(inset[i] ?? inset), kinds[k], paint, { transom, sill, plaster, stone, leaves, glow });
    if (!m.fine) for (const u of us.slice(1)) pane(m, f, u - r, u + r, y, y + h, .05, paint.post);
  });
  if (!m.fine) return faces;
  const spots = [...xs.flatMap(x => [[x, Z], [x, -Z]]), ...zs.slice(1, -1).flatMap(z => [[X, z], [-X, z]])];
  for (const p of spots) { post(m, p, y, y + h, r, paint.post, { sides: square ? 4 : 8, top: r * .94 }); if (base) m.block([p[0] - r * 1.7, p[0] + r * 1.7, p[1] - r * 1.7, p[1] + r * 1.7], y - .02, [p[0] - r * 1.35, p[0] + r * 1.35, p[1] - r * 1.35, p[1] + r * 1.35], y + .2, stoneOf, 'fblrt'); }
  return faces;
}

/** 돌 기단이나 월대 한 단. rect = [x0, x1, z0, z1]. 위에 갑석을 얹는다. */
export function terrace(m, [x0, x1, z0, z1], y0, y1, { color = '#bdb7aa', kind = 'stone-large', cap = .2, lip = .1, floor = '#b3ac9e', top = true } = {}) {
  const body = m.finish(kind, color, .3, .5), slabs = m.finish('stone', color, .25, .4);
  m.box(x0, x1, y0, y1 - (m.fine ? cap : 0), z0, z1, body, 'fblr');
  if (m.fine) m.box(x0 - lip, x1 + lip, y1 - cap, y1, z0 - lip, z1 + lip, slabs, 'fblru');
  if (top) { const q = m.fine ? lip : 0; m.poly([[x0 - q, y1, z0 - q], [x1 + q, y1, z0 - q], [x1 + q, y1, z1 + q], [x0 - q, y1, z1 + q]], m.finish('stone', floor, .3, .4), [0, 1, 0]); }
}

/** 돌계단. f 앞으로 내려오고 u0~u1 폭, y1에서 y0까지. curb면 양옆에 소맷돌. path가 있으면 가운데를 막는 답도. */
export function stairs(m, f, u0, u1, y1, y0, { tread = .34, rise = .19, color = '#c2bcaf', curb = .4, path = 0 } = {}) {
  const n = Math.max(1, Math.round((y1 - y0) / rise)), h = (y1 - y0) / n, fin = m.finish('stone', color, .3, .4), run = n * tread;
  if (!m.fine) { m.sheet(f, [[u0, y0, run], [u1, y0, run], [u1, y1, 0], [u0, y1, 0]], fin, [0, 1, 1]); return; }
  for (let i = 0; i < n; i++) { const top = y1 - i * h, w = i * tread; m.sheet(f, [[u0, top - h, w + tread], [u1, top - h, w + tread], [u1, top, w + tread], [u0, top, w + tread]], fin); m.sheet(f, [[u0, top, w], [u1, top, w], [u1, top, w + tread], [u0, top, w + tread]], fin, [0, 1, 0]); }
  const slope = (a, b, up, down = -.4) => { const v = [[y0 + down, 0], [y0 + down, run + .25], [y0 + up, run + .25], [y1 + up, .1], [y1 + up, 0]]; for (const [u, s] of [[a, -1], [b, 1]]) m.sheet(f, v.map(([y, w]) => [u, y, w]), fin, [s, 0, 0]); m.sheet(f, [[a, y0 + up, run + .25], [b, y0 + up, run + .25], [b, y1 + up, .1], [a, y1 + up, .1]], fin, [0, 1, .6]); m.sheet(f, [[a, y0 + down, run + .25], [b, y0 + down, run + .25], [b, y0 + up, run + .25], [a, y0 + up, run + .25]], fin); };
  if (curb) { slope(u0 - curb, u0, .16); slope(u1, u1 + curb, .16); }
  if (path) { const c = (u0 + u1) / 2; slope(c - path / 2, c + path / 2, .1); }
}

/** 돌난간: 동자기둥과 연봉, 팔각 돌란대, 그 밑의 하엽. path = [x, z]의 열린 길 하나. */
export function balustrade(m, path, y, { pitch = 2.7, color = '#c4beb1', height = 1.05, post: half = .16 } = {}) {
  const fin = m.finish('stone', color, .25, .35);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, f = face(a[0], a[1], uz, -ux), n = Math.max(1, Math.round(L / pitch));
    const dir = f.tx * ux + f.tz * uz > 0 ? 1 : -1, U = v => v * dir;
    if (!m.fine) { m.sheet(f, [[U(0), y + height * .55, 0], [U(L), y + height * .55, 0], [U(L), y + height * .8, 0], [U(0), y + height * .8, 0]], fin); m.sheet(f, [[U(0), y + height * .55, 0], [U(L), y + height * .55, 0], [U(L), y + height * .8, 0], [U(0), y + height * .8, 0]], fin, [0, 0, -1]); continue; }
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const u = U(L * k / n), h = y + height; 
      const [cx, , cz] = m.on(f, u, 0, 0), box = [cx - half, cx + half, cz - half, cz + half], bud = half * .55; m.block(box, y, box, h - .28, fin, 'fblr'); m.block([cx - bud, cx + bud, cz - bud, cz + bud], h - .28, [cx - half, cx + half, cz - half, cz + half], h - .1, fin, 'fblr'); m.block([cx - half, cx + half, cz - half, cz + half], h - .1, [cx - .02, cx + .02, cz - .02, cz + .02], h + .12, fin, 'fblr');
    }
    const r = .1, rail = y + height * .62;
    for (const [w0, y0, w1, y1, out] of [[r, 0, 0, r, [0, 1, 1]], [r, 0, 0, -r, [0, -1, 1]], [-r, 0, 0, r, [0, 1, -1]], [-r, 0, 0, -r, [0, -1, -1]]]) m.sheet(f, [[U(0), rail + y0, w0], [U(L), rail + y0, w0], [U(L), rail + y1, w1], [U(0), rail + y1, w1]], fin, out);
    for (let k = 0; k < n; k++) { const u = U(L * (k + .5) / n); for (const s of [1, -1]) m.sheet(f, [[u - .11, y, s * .09], [u + .11, y, s * .09], [u + .2, rail - .05, s * .09], [u - .2, rail - .05, s * .09]], fin, [0, 0, s]); }
  }
}

/** 전각 하나: 층마다 몸체와 공포, 처마와 지붕을 쌓는다. 원점은 전각 평면의 가운데, y는 기단 윗면이다. 돌려주는 값은 마루 높이. */
export function hall(m, spec) {
  const { y = 0, levels, roof, paint: over = {} } = spec, paint = { ...PAINT, ...over }, tile = m.finish('roof-tile', spec.tile ?? '#5b6062', .35, .4); let top = y;
  levels.forEach((level, i) => {
    const last = i === levels.length - 1, { bays, h, r = .28, bracket = {}, eave = 2.2, drop = eave * .2 } = level, X = sum(bays[0]) / 2, Z = sum(bays[1]) / 2, base = level.y ?? top;
    const faces = storey(m, { ...level, y: base, paint, r, base: i === 0 && level.base !== false }), plate = level.plate ?? .22, by = base + h + plate, { kind = 'dapo', height = 1.1, out = .9, tiers = 2, between = 2 } = bracket;
    faces.forEach(([f, us, half], k) => {
      if (kind === 'ik') wings(m, f, half, us, by - plate, height + plate, out, tiers, paint);
      else { const list = us.flatMap((u, q) => { if (!q) return [u]; const n = Array.isArray(between) ? between[k > 1 ? 1 : 0][Math.min(q - 1, us.length - 1 - q)] ?? between[k > 1 ? 1 : 0].at(-1) : between; return [...range(n, t => lerp(us[q - 1], u, (t + 1) / (n + 1))), u]; }); brackets(m, f, half, list, by, height, out, tiers, paint); }
    });
    const yb = by + height, under = [X + out, Z + out, yb], shape = last ? roof : level.roof, thick = shape.thick ?? .3, flush = shape.gable === 0, R = roofShape({ X: flush ? X + .1 : X + out + eave, Z: Z + out + eave, y: yb - drop + thick, curl: .55, ...flush ? { over: 1 } : {}, ...shape });
    const d1 = last ? 1 : shape.stop ?? 1;
    tiles(m, R, tile, d1); eaves(m, R, under, paint, { double: spec.double ?? true, pitch: spec.pitch ?? .46, thick }); if (last) gables(m, R, paint, { board: roof.board, down: roof.down });
    crests(m, R, paint, { white: spec.white ?? true, beasts: spec.beasts ?? 0, eagle: roof.eagle ?? 1.5, d1, height: roof.crest ?? .75, width: roof.crestWide ?? .42, dragon: spec.dragon, bare: roof.bare });
    top = last ? R.top : R.y + R.climb(1) - .1; level.top = top; spec.roofShape = R;
  });
  return top;
}

/**
 * 행각: 길을 따라 도는 맞배 기와 회랑. nodes = [x, z, 땅 높이]의 꺾은 길, half = 가운데에서 처마 끝, 왼쪽(left)과 오른쪽(right)은 길을 따라 걸을 때의 벽면이다.
 * 칸 글자는 infill과 같고 o는 트인 회랑이라 안쪽 벽이 보인다. 땅이 기울면 0.5m 안쪽의 층으로 나눠 지붕이 계단지게 한다.
 */
export function cloister(m, nodes, { half = 4.8, eave = 1.15, h = 3, base = .5, rise = 2.5, bay = 3.9, left = 'b', right = 'o', paint: over = {}, r = .2, pitch = .85, tile = '#5b6062', closed = [true, true], step = .5, square = true, leaves, transom } = {}) {
  const paint = { ...PAINT, ...over }, roof = m.finish('roof-tile', tile, .35, .4), stone = m.finish('stone', '#bdb7aa', .3, .45), crest = m.finish('stucco', '#6c7072', .4, .5), n = nodes.length - 1;
  const dirs = range(n, i => { const [a, b] = [nodes[i], nodes[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }), normal = ([x, z]) => [-z, x];
  const corner = (i, off) => { const a = normal(dirs[Math.max(0, i - 1)]), b = normal(dirs[Math.min(n - 1, i)]), k = off / (1 + a[0] * b[0] + a[1] * b[1]); return [nodes[i][0] + (a[0] + b[0]) * k, nodes[i][1] + (a[1] + b[1]) * k]; };
  const wall = half - eave, climb = d => rise * (.72 * d + .28 * d * d), rows = m.fine ? [0, .3, .65, 1] : [0, 1];
  for (let i = 0; i < n; i++) {
    const g0 = nodes[i][2] ?? 0, g1 = nodes[i + 1][2] ?? 0, pieces = Math.max(1, Math.round(Math.abs(g1 - g0) / step)), at = (t, off) => { const a = corner(i, off), b = corner(i + 1, off); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; };
    for (let q = 0; q < pieces; q++) {
      const t0 = q / pieces, t1 = (q + 1) / pieces, ground = lerp(g0, g1, (q + .5) / pieces), y = ground + base, ye = y + h + .12, [nx, nz] = normal(dirs[i]), first = i === 0 && q === 0, last = i === n - 1 && q === pieces - 1;
      const pad = [at(t0, wall + .55), at(t1, wall + .55), at(t1, -wall - .55), at(t0, -wall - .55)]; m.poly(pad.map(([x, z]) => [x, y, z]), stone, [0, 1, 0]);
      for (const s of [1, -1]) {
        const pts = off => s > 0 ? [at(t0, off * s), at(t1, off * s)] : [at(t1, off * s), at(t0, off * s)], [A, B] = pts(wall), [C, D] = pts(half), L = Math.hypot(B[0] - A[0], B[1] - A[1]), f = face(A[0], A[1], nx * s, nz * s), own = s > 0 ? left : right, kinds = Array.isArray(own) ? own[i] : own, k = Math.max(1, Math.round(L / bay));
        const [P, Q] = pts(wall + .55); m.poly([[P[0], y - 1.6, P[1]], [Q[0], y - 1.6, Q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]]], stone, [nx * s, 0, nz * s], { eaves: y });
        let run = 0; skin(m, rows.map((d, j) => { const [a, b] = pts(half * (1 - d)); if (j) run += Math.hypot(half * (d - rows[j - 1]), climb(d) - climb(rows[j - 1])); const c = a[0] * f.tx + a[1] * f.tz, e = b[0] * f.tx + b[1] * f.tz; return [[a[0], ye + climb(d), a[1], c, run], [b[0], ye + climb(d), b[1], e, run]]; }), roof);
        const quad = (a, b, y0, y1, hex) => flat(m, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], hex);
        if (!m.fine) { quad(A, B, y, y + h, kinds.includes('o') ? '#6b4a3a' : kinds.includes('d') ? paint.door : '#cfc7b4'); continue; }
        quad(C, D, ye - .24, ye, paint.eave); flat(m, [[A[0], y + h + .14, A[1]], [B[0], y + h + .14, B[1]], [D[0], ye - .24, D[1]], [C[0], ye - .24, C[1]]], paint.soffit);
        lintelLine(m, f, L, y + h, paint, r);
        if (kinds.includes('o')) pane(m, f, 0, L, y, y + h, -wall * .9, '#a2977f');
        for (let j = 0; j < k; j++) infill(m, f, L * j / k + r * .7, L * (j + 1) / k - r * .7, y, y + h - .3, -.02, kinds[j % kinds.length], paint, { leaves, transom });
        for (let j = first || q || s < 0 ? 0 : 1; j <= k; j++) { if (j === k && !(last || s > 0)) continue; const [x, , z] = m.on(f, L * j / k, 0, 0); post(m, [x, z], y, y + h, r, paint.post, { sides: square ? 4 : 8, turn: Math.atan2(nz, nx) + (square ? Math.PI / 4 : 0) }); if (kinds.includes('o')) m.block([x - r * 1.3, x + r * 1.3, z - r * 1.3, z + r * 1.3], y, [x - r, x + r, z - r, z + r], y + .3, stone, 'fblr'); }
        const E = Math.hypot(D[0] - C[0], D[1] - C[1]), c = Math.round(E / pitch);
        for (let j = 0; j <= c; j++) { const t = (j + .5) / (c + 1), a = mix(A, B, t), b = mix(C, D, t), w = .09, v = o => [[a[0] + f.tx * o, y + h + .1, a[1] + f.tz * o], [b[0] + f.tx * o, ye - .25, b[1] + f.tz * o]], [l0, l1] = v(-w), [r0, r1] = v(w), [m0, m1] = v(0); m0[1] -= .16; m1[1] -= .16; flat(m, [l0, l1, m1, m0], paint.rafter); flat(m, [r0, r1, m1, m0], paint.rafter); flat(m, [l1, r1, m1], paint.tip); }
      }
      const top = ye + climb(1), line = [at(t0, 0), at(t1, 0)].map(([x, z]) => [x, top, z]); ridge(m, line, .34, .32, crest, { ends: m.fine });
      // 지붕이 끝나거나 층이 지는 자리의 박공.
      for (const [t, on, d] of [[t0, q || first && closed[0], -1], [t1, q < pieces - 1 || last && closed[1], 1]]) if (on) for (const s of [1, -1]) {
        const gable = first && d < 0 || last && d > 0;
        const e = rows.map(v => { const p = at(t, half * (1 - v) * s); return [p[0], ye + climb(v), p[1]]; });
        for (let j = 1; j < e.length; j++) flat(m, [[e[j - 1][0], ye - .1, e[j - 1][2]], [e[j][0], ye - .1, e[j][2]], e[j], e[j - 1]], gable ? paint.board : paint.eave);
        if (m.fine && gable) { const a = at(t, wall * s), b = at(t, 0); m.poly([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], ye, b[1]], [a[0], ye, a[1]]], m.finish('hanok', '#d9d2c0', .2, .3), [dirs[i][0] * d, 0, dirs[i][1] * d]); }
      }
    }
  }
}
const lintelLine = (m, f, L, y, paint, r) => { beam(m, f, 0, L, y - .3, y + .14, -.05, r * .8, paint.beam, 'fu'); };

/** 현판. 글자는 오른쪽에서 왼쪽으로 쓴다(ltr이면 왼쪽부터). */
export function plaque(m, f, u, y, w, wide, tall, text, { board = '#26211d', ink = '#c9a856', rim = '#4b8a74', tilt = .18, ltr = false, vertical = false, thick = .1 } = {}) {
  if (!m.fine) return;
  const at = (a, b, d = 0) => m.on(f, u + a, y + b, w + (b / tall + .5) * tilt + d), quad = (a, b, c, d, z, hex) => flat(m, [at(a, c, z), at(b, c, z), at(b, d, z), at(a, d, z)], hex), W = wide / 2, H = tall / 2, chars = [...text];
  quad(-W - .14, W + .14, -H - .14, H + .14, 0, rim); quad(-W, W, -H, H, .03, board);
  const n = chars.length, cell = vertical ? tall / n : wide / n, size = (vertical ? Math.min(cell, wide) : Math.min(cell, tall)) * .74;
  chars.forEach((char, i) => {
    const slot = ltr || vertical ? i : n - 1 - i, x0 = vertical ? -size / 2 : -W + cell * (slot + .5) - size / 2, y0 = vertical ? H - cell * (slot + .5) - size / 2 : -size / 2;
    for (const line of HANJA[char]?.split(' ') ?? []) for (let k = 2; k < line.length; k += 2) {
      const [ax, ay, bx, by] = [line[k - 2], line[k - 1], line[k], line[k + 1]].map(v => v / 9 * size), L = Math.hypot(bx - ax, by - ay) || 1, p = (bx - ax) / L * thick * size / 2, q = (by - ay) / L * thick * size / 2;
      flat(m, [[ax - p + q, ay - q - p], [bx + p + q, by + q - p], [bx + p - q, by + q + p], [ax - p - q, ay - q + p]].map(([a, b]) => at(x0 + a, y0 + b, .05)), ink, { rough: .5 });
    }
  });
}

/**
 * 전각 한 채: 기단, 계단, 몸체와 지붕, 현판. rim = 기단이 벽선보다 나간 폭 [옆, 앞, 뒤], steps = [면 s·n·e·w, 가운데, 반폭, 내려가는 바닥, 옵션],
 * porch = 앞이나 뒤의 트인 칸 안쪽에 물려 세운 문 [[면, 첫 칸, 끝 칸, 물린 깊이, 칸 글자], …], more(m, y, X, Z)는 그 집에만 있는 것.
 */
export const building = (name, spec) => (lib, place) => { const m = new Mason(lib, place); raise(m, spec); return m.build(name); };
export function raise(m, spec) {
  const { y = .9, ground = -1.2, rim = [1.3, 1.5, 1.3], steps = [], porch = [], plate, more, terrace: own } = spec, first = spec.levels[0], X = sum(first.bays[0]) / 2, Z = sum(first.bays[1]) / 2, rect = [-X - rim[0], X + rim[0], -Z - (rim[2] ?? rim[1]), Z + rim[1]];
  terrace(m, rect, ground, y, own);
  const edge = { s: face(0, rect[3], 0, 1), n: face(0, rect[2], 0, -1), e: face(rect[1], 0, 1, 0), w: face(rect[0], 0, -1, 0) };
  for (const [side, u, half, bottom = 0, o] of steps) { const f = edge[side]; stairs(m, f, u - half, u + half, y, bottom, o); }
  hall(m, { ...spec, y });
  if (m.fine) for (const [side, a, b, depth, kinds] of porch) {
    const f = side === 's' ? face(0, Z - depth, 0, 1) : side === 'n' ? face(0, -Z + depth, 0, -1) : side === 'e' ? face(X - depth, 0, 1, 0) : face(-X + depth, 0, -1, 0), us = stations(first.bays['sn'.includes(side) ? 0 : 1]), paint = { ...PAINT, ...spec.paint };
    for (let i = a; i < b; i++) infill(m, f, us[i] + .1, us[i + 1] - .1, y, y + first.h - .3, 0, kinds[(i - a) % kinds.length], paint, { leaves: first.leaves, transom: first.transom, sill: first.sill });
  }
  if (plate) { const [text, wide, tall, o = {}] = plate, k = o.level ?? 0, L = spec.levels[k], dapo = (L.bracket?.kind ?? 'dapo') === 'dapo', deep = sum(L.bays[1]) / 2; plaque(m, face(0, deep, 0, 1), o.u ?? 0, o.y ?? (k ? spec.levels[k - 1].top : y) + L.h + (dapo ? .75 : -.05), o.w ?? (dapo ? (L.bracket?.out ?? .9) + .2 : (L.bracket?.out ?? .3) + .12), wide, tall, text, o); }
  more?.(m, y, X, Z);
}

/** 모난 정자(네모·여섯모·여덟모). radius = 기둥이 선 다각형의 꼭짓점 반지름. levels의 floor가 있으면 난간을 두른다. */
export function pavilion(m, { sides = 6, radius, y = 0, levels, roof, paint: over = {}, double = true, pitch = .42, white = true, tile = '#5b6062', beasts = 0, finial = 1.4 }) {
  const paint = { ...PAINT, ...over }, tiled = m.finish('roof-tile', tile, .35, .4); let top = y;
  levels.forEach((level, k) => {
    const last = k === levels.length - 1, { h, r = .16, fill = 'o', floor, bracket = {}, eave = 1.3, drop = eave * .22, scale = 1, inset = 0, sill = .2, transom = 0, leaves = 2 } = level, R0 = radius * scale, a0 = R0 * Math.cos(Math.PI / sides), half = R0 * Math.sin(Math.PI / sides), base = level.y ?? top, { height = .5, out = .4, tiers = 2, kind = 'ik' } = bracket;
    const faces = range(sides, i => { const a = Math.PI / 2 + i * 2 * Math.PI / sides, nx = Math.cos(a), nz = Math.sin(a); return face(nx * a0, nz * a0, nx, nz); });
    faces.forEach((f, i) => {
      lintel(m, f, half, [-half, half], base + h, .3, paint, { plate: 0, r, decor: !last || levels.length === 1 });
      infill(m, f, -half + r * .7, half - r * .7, base, base + h - .3, -inset, fill.length > 1 ? fill[i % fill.length] : fill, paint, { sill, transom, leaves });
      if (floor) railing(m, f, -half - .25, half + .25, base + .02, floor, paint, { h: .7, pitch: .7 });
      if (level.roof || last) { if (kind === 'ik') wings(m, f, half, [-half, half], base + h, height, out, tiers, paint); else brackets(m, f, half, [-half, ...range(level.between ?? 1, q => lerp(-half, half, (q + 1) / ((level.between ?? 1) + 1))), half], base + h, height, out, tiers, paint); }
      if (!m.fine) return;
      const [x, , z] = m.on(f, -half, 0, 0); post(m, [x, z], base, base + h, r, paint.post, { sides: level.square ? 4 : 8 });
    });
    if (!level.roof && !last) { top = base + h; return; }
    const shape = last ? roof : level.roof, yb = base + h + height, thick = shape.thick ?? .24, R = roofShape({ X: a0 + out + eave, Z: a0 + out + eave, y: yb - drop + thick, sides, curl: .4, sweep: .2, power: 2, ...shape });
    tiles(m, R, tiled); eaves(m, R, [0, a0 + out, yb], paint, { double, pitch, thick }); crests(m, R, paint, { white, beasts, height: roof.crest ?? .6, width: .34 });
    top = last ? R.top : R.y + R.climb(1);
    if (last && finial) { const list = [[0, .34], [.18, .4], [.3, .22], [.5, .36], [.68, .26], [.8, .14], [1, .04]]; for (let i = 1; i < list.length; i++) post(m, [0, 0], top - .15 + list[i - 1][0] * finial, top - .15 + list[i][0] * finial, list[i - 1][1] * finial * .6, paint.ridge, { top: list[i][1] * finial * .6 }); }
  });
  return top;
}
