// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#치수와-사진)
import { ShapeUtils, Vector2 } from 'three';
import { front } from '../mason.js';
import { chillers, crate, deck } from '../curtain.js';
import { block, inset, matt, plain, sides, steel, wall, wind } from './parts-hotel.js';

export const rect = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

/** 낮은 옥탑이나 기단의 외벽과 윗면. 바닥의 오목한 부분도 그대로 따른다. */
export function plinth(m, plan, low, high, wall, cap = wall, gaps = []) {
  for (const f of sides(plan)) plain(m, f, 0, f.L, low, high, wall);
  if (cap) surface(m, plan, high, cap, gaps);
}

/** 항공 사진에 이음매가 보이는 덮개. 판의 수는 가로·세로로 따로 센다. */
export function panels(m, x0, x1, z0, z1, y, nx, nz, color, joint = '#777e7d', gap = .055, support = 0) {
  if (support) crate(m, x0, x1, y - support, y, z0, z1, joint, matt, null);
  if (!m.fine) {
    deck(m, front, x0, x1, y, z0, z1, color);
    return;
  }
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, r = gap / 2;
  // 줄눈과 판을 포개면 멀리서 볼 때 판 전체가 줄눈 색으로 덮인다.
  const cut = (a, b, c, d) => deck(m, front, a, b, y, c, d, joint);
  for (let i = 0; i <= nx; i++) {
    const x = x0 + i * dx;
    cut(i ? x - r : x, i === nx ? x : x + r, z0, z1);
    if (i === nx) break;
    for (let j = 0; j <= nz; j++) {
      const z = z0 + j * dz;
      cut(x + r, x + dx - r, j ? z - r : z, j === nz ? z : z + r);
      if (j < nz) deck(m, front, x + r, x + dx - r, y, z + r, z + dz - r, color, steel);
    }
  }
}

/** 직사각형 실외기 위로 드러난 송풍구. 테두리와 중심축은 케이스보다 높여 그린다. */
export function coolers(m, x0, x1, z0, z1, y, h, count = 1) {
  const along = x1 - x0 > z1 - z0, step = (along ? x1 - x0 : z1 - z0) / count;
  const r = Math.min(step, along ? z1 - z0 : x1 - x0) * .4, top = y + h;
  chillers(m, x0, x1, z0, z1, y, h, step);
  if (!m.fine) return;
  for (let i = 0; i < count; i++) {
    const x = along ? x0 + (i + .5) * step : (x0 + x1) / 2, z = along ? (z0 + z1) / 2 : z0 + (i + .5) * step;
    const point = (a, d, dy) => m.place([x + r * d * Math.cos(a), top + dy, z + r * d * Math.sin(a)]);
    const rim = [], vents = [];
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8, b = a + Math.PI / 8;
      const A = point(a, 1.05, .13), B = point(b, 1.05, .13), C = point(b, .87, .13), D = point(a, .87, .13);
      rim.push(...A, ...D, ...C, ...A, ...C, ...B);
      if (!(j % 2)) vents.push(...point(a, .82, .09), ...point(a, .11, .09), ...point(b, .72, .09));
    }
    m.parts.flat(rim, '#c5c6bc', steel);
    m.parts.flat(vents, '#747974', matt);
    crate(m, x - r * .13, x + r * .13, top + .06, top + .16, z - r * .13, z + r * .13, '#c2c2bb');
  }
}

/** 해밀턴 호텔과 같이 수면을 턱보다 낮추고, 수면과 석재 둘레를 각각 그린다. */
export function pool(m, x0, x1, z0, z1, y, water, stone = '#d4d1c3', width = .38) {
  const w = width;
  crate(m, x0, x1, y, y + .42, z0, z1, stone, matt, null);
  const shine = { rough: .11, metal: .38 };
  const pattern = Array.isArray(water);
  if (m.fine) {
    // 테두리와 만나는 네 변은 수평이다. 안쪽의 약한 물결은 빛을 받는 면의 방향만 바꾼다.
    const wide = x1 - x0 - 2 * w, deep = z1 - z0 - 2 * w;
    const nx = Math.ceil(wide / (pattern ? .313 : .73)), nz = Math.ceil(deep / (pattern ? .255 : .73));
    const rows = [];
    for (let k = 0; k <= nz; k++) {
      const row = [], v = k * deep / nz;
      for (let i = 0; i <= nx; i++) {
        const u = i * wide / nx;
        const edge = Math.min(1, u, v, wide - u, deep - v);
        const wave = .012 * Math.sin(2.24 * v + .97 * u) + .007 * Math.cos(2.5 * u - 1.86 * v);
        row.push(m.place([x0 + w + u, y + .29 + edge * wave, z1 - w - v]));
      }
      rows.push(row);
    }
    if (pattern) {
      // 타일 색이 비치는 물도 같은 정점에서 이웃 칸과 만난다. 바닥 무늬는 따로 겹치지 않는다.
      const panes = water.map(() => []);
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        const [a, b] = [rows[k], rows[k + 1]];
        const n = (k * 43 + i * 37 + i * k * 11) % 67;
        const j = n % 7 === 0 ? 0 : 1 + n % (water.length - 1);
        panes[j].push(...a[i], ...a[i + 1], ...b[i + 1], ...a[i], ...b[i + 1], ...b[i]);
      }
      for (const [j, points] of panes.entries()) if (points.length) m.parts.flat(points, water[j], shine);
    } else m.parts.skin(rows, water, shine);
  } else {
    deck(m, front, x0 + w, x1 - w, y + .29, z0 + w, z1 - w, pattern ? water[1] : water, shine);
  }
  for (const x of [x0, x1 - w]) deck(m, front, x, x + w, y + .42, z0 + w, z1 - w, stone);
  for (const z of [z0, z1 - w]) deck(m, front, x0, x1, y + .42, z, z + w, stone);
  for (const f of sides(rect(x0 + w, x1 - w, z0 + w, z1 - w))) {
    const inside = { ...f, ox: f.ox + f.tx * f.L, oz: f.oz + f.tz * f.L, tx: -f.tx, tz: -f.tz, nx: -f.nx, nz: -f.nz };
    m.leaf(inside, [[0, y + .29, 0], [f.L, y + .29, 0], [f.L, y + .42, 0], [0, y + .42, 0]], stone, matt);
  }
}

/** 옥상 화분의 줄기·잎도 같은 부품 메시에 넣는다. 잎은 가지 끝에서 솟고 아래쪽은 짙게 한다. */
export function planter(m, x, y, z, h, r = .76, seed = 1) {
  crate(m, x - r, x + r, y, y + .48, z - r, z + r, '#877968');
  if (!m.fine) return;
  const point = (a, d, v) => m.place([x + d * Math.cos(a), y + .5 + v * h, z + d * Math.sin(a)]);
  crate(m, x - r + .1, x + r - .1, y + .47, y + .52, z - r + .1, z + r - .1, '#504532');
  m.parts.bar(point(0, 0, 0), point(0, 0, .56), h * .043, '#5c4835', { sides: 6, end: h * .029 });
  const colors = ['#455b38', '#566d41', '#6f854e', '#8d975b'], leaves = colors.map(() => []);
  for (let j = 0; j <= 9; j++) {
    const az = j * 2.4 + seed, cy = j === 9 ? .84 : .46 + .04 * j;
    const arm = j === 9 ? 0 : .17 + Math.sin(az) * .026;
    const base = point(az, arm * h, cy - .19);
    const top = point(az, arm * h, cy + .2);
    m.parts.bar(point(0, 0, .27 + j * .026), base, h * .016, '#594837', { end: h * .008, sides: 4 });
    const leaf = (k, tier) => {
      const a = (k % 7) * (2 * Math.PI / 7) + az + .32 * tier;
      const u = arm * Math.cos(az), v = arm * Math.sin(az), d = .167 + .04 * Math.sin(a * 4 + seed);
      const y0 = cy + (tier ? .072 : -.083) + .013 * Math.cos(a * 3);
      return m.place([x + h * (u + d * Math.cos(a)), y + .5 + h * y0, z + h * (v + d * Math.sin(a))]);
    };
    for (let k = 0; k < 7; k++) {
      const a = leaf(k, 0), b = leaf(k + 1, 0), c = leaf(k, 1), d = leaf(k + 1, 1);
      const shade = Math.min(1, Math.floor((j + 2) / 10 + .35 + .35 * Math.sin(k * 9 + j)));
      leaves[shade].push(...base, ...a, ...b);
      leaves[shade + 1].push(...a, ...c, ...b, ...b, ...c, ...d);
      leaves[shade + 2].push(...c, ...top, ...d);
    }
  }
  colors.forEach((c, j) => m.parts.flat(leaves[j], c, matt));
}

/** 현관과 보행로의 꺾인 차양. 바닥에서도 판 안쪽과 기둥이 보인다. */
export function awning(m, plan, low, high, wall, posts, r = .14, foot = -.55, color = '#969791') {
  plinth(m, plan, low, high, wall);
  for (const [x, z] of posts) {
    m.parts.bar(m.place([x, foot, z]), m.place([x, low, z]), r, color, { sides: m.fine ? 10 : 4, ...steel });
  }
  soffit(m, plan, low, wall);
}

/** 골목에서 올려다보이는 천장. 멀리서도 돌출부 안으로 하늘이 새지 않게 한다. */
export function soffit(m, plan, low, wall) {
  const contour = plan.map(([x, z]) => new Vector2(x, z));
  for (const t of ShapeUtils.triangulateShape(contour, [])) {
    m.poly(t.map(i => [plan[i][0], low, plan[i][1]]), wall, [0, -1, 0], { shade: .68 });
  }
}

/** 외벽과 중정 둘레의 두께가 있는 난간. 모서리를 맞대고 안쪽 면도 그린다. */
export function rim(m, ring, y, high, stone, width, floor) {
  const path = wind(ring), edge = inset(path, width);
  if (floor) m.floor(edge, y, floor);
  if (high <= y) return;
  for (let i = 0; i < path.length; i++) {
    const j = (i + 1) % path.length, p = path[i], q = path[j], a = edge[i], b = edge[j];
    const outside = wall(p, q), toward = -Math.sign(width);
    m.poly([p, q, b, a].map(([x, z]) => [x, high, z]), stone, [0, 1, 0]);
    m.poly([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], high, b[1]], [a[0], high, a[1]]],
      stone, [toward * outside.nx, 0, toward * outside.nz]);
  }
}

/** 먼 모형에도 안쪽 벽을 남겨 높은 곳에서 내려다볼 때 옥상과 난간 사이가 뚫리지 않게 한다. */
export function roof(m, ring, y, high, stone, floor, width = .35) {
  rim(m, ring, y, high, stone, width, floor);
}

/** 판 안쪽을 비우고 같은 높이에 페인트 영역을 잇는다. 망원 구도에서도 글자가 바닥과 겹치지 않는다. */
function partition(out, holes, triangle) {
  const xy = loop => loop.map(([x, z]) => new Vector2(x, z));
  const points = [...out, ...holes.flat()];
  for (const t of ShapeUtils.triangulateShape(xy(out), holes.map(xy))) triangle(t.map(i => points[i]));
}

export function surface(m, outline, y, finish, gaps = []) {
  if (!gaps.length) return m.floor(outline, y, finish);
  partition(outline, gaps, tri => m.poly(tri.map(([x, z]) => [x, y, z]), finish, [0, 1, 0]));
}

/** 항공 사진에 따라 원의 크기와 H 방향, 흰 사각 테두리의 유무를 고른다. 반환하는 네 꼭짓점이 지붕에 낼 자리다. */
export function pad(m, x, z, y, size, { base, turn = 0, border = true, mark = '#edf0e8', ring = .38, inset = false } = {}) {
  const s = Math.sin(turn), c = Math.cos(turn), line = .32 / size, h = inset ? y : y + .078;
  const local = ([a, b]) => [x + (a * c - b * s) * size, z + (a * s + b * c) * size];
  const square = r => rect(-r, r, -r, r);
  const full = square(.5), paint = [], ground = [];
  const flat = (group, outer, cuts = []) => partition(outer, cuts, tri => {
    const [a, b, c] = tri.map(local);
    for (const [x, z] of [a, c, b]) group.push(...m.place([x, h, z]));
  });
  if (!m.fine) flat(ground, full);
  else {
    const field = border ? square(.5 - line) : full;
    const circle = radius => Array.from({ length: 32 }, (_, i) =>
      [Math.cos(i * Math.PI / 16) * radius, Math.sin(i * Math.PI / 16) * radius]);
    const outer = circle(ring), inner = circle(ring - .04);
    const letter = [[-.15, -.18], [-.096, -.18], [-.096, -.027], [.096, -.027], [.096, -.18], [.15, -.18],
      [.15, .18], [.096, .18], [.096, .027], [-.096, .027], [-.096, .18], [-.15, .18]];
    if (border) flat(paint, full, [field]);
    flat(ground, field, [outer]);
    flat(paint, outer, [inner]);
    flat(ground, inner, [letter]);
    flat(paint, letter);
    m.parts.flat(paint, mark, matt);
  }
  m.parts.flat(ground, base, matt);
  return full.map(local);
}

/** 벽을 들인 자리의 옆면과 천장, 창턱. 홈을 바라보는 쪽으로 면을 세운다. */
export function reveal(m, f, a, b, low, high, back, face, material, edges = 'lrtu') {
  if (edges.includes('l')) m.slab(f, a, a, low, high, back, face, material, 'r');
  if (edges.includes('r')) m.slab(f, b, b, low, high, back, face, material, 'l');
  if (edges.includes('t')) m.slab(f, a, b, high, high, back, face, material, 'u');
  if (edges.includes('u')) m.slab(f, a, b, low, low, back, face, material, 't');
}

/** 회전문. 원통 바깥의 입구를 비우고 회전축에서 바깥쪽으로 유리 날을 놓는다. */
export function drum(m, f, u, foot, w, radius, h, { color = '#b4b3ac', glass = '#48535a', count = 4, opening = .7, crown = .32 } = {}) {
  const at = (a, y, r) => [u + r * Math.sin(a), foot + y, w + r * Math.cos(a)];
  const xyz = point => m.place(m.on(f, ...point));
  const pane = (points, glow) => {
    const p = points.map(xyz);
    const front = [0, 1, 2, 0, 2, 3], back = [0, 2, 1, 0, 3, 2];
    m.parts.flat(front.concat(back).flatMap(i => p[i]), glass, { metal: .28, rough: .13, glow });
  };
  const pole = (a, b, r) => m.parts.bar(xyz(a), xyz(b), r, color, { sides: m.fine ? 8 : 6, ...steel });
  const top = h - crown;
  m.parts.bar(xyz(at(0, top, 0)), xyz(at(0, h, 0)), radius + .075, color, { sides: m.fine ? 32 : 10, ...steel });
  const n = m.fine ? 10 : 3, step = (Math.PI - 2 * opening) / n;
  for (const sign of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = sign * (opening + step * i), b = sign * (opening + step * (i + 1));
    const points = [at(a, 0, radius), at(b, 0, radius), at(b, top, radius), at(a, top, radius)];
    pane(points, -.42);
    if (i === 0 || i === n / 2) pole(at(a, 0, radius), at(a, top, radius), .04);
  }
  if (!m.fine) return;
  pole(at(0, 0, 0), at(0, top, 0), .07);
  for (let i = 0; i < count; i++) {
    const a = Math.PI * 2 * i / count + .38, r = radius - .065;
    const pts = [at(a, .102, 0), at(a, .102, r), at(a, top - .045, r), at(a, top - .045, 0)];
    pane(pts, -.64);
    pole(at(a, 0, r), at(a, top, r), .026);
    pole(at(a, .05, 0), at(a, .05, r), .05);
  }
}

/** 한 쌍의 유리문. 미닫이와 여닫이의 문틀, 손잡이를 사진에 맞춰 고른다. */
export function doors(m, f, u, foot, w, width, height, {
  frame = '#635e58', trim = '#b7b1a5', glass = ['#37434b', '#465054'], handles = false, lip = .12,
} = {}) {
  const a = u - width / 2, b = u + width / 2, head = foot + height, face = w + lip;
  const pane = (a, b, color) => m.leaf(f, [[a, foot + .1, face], [b, foot + .1, face],
    [b, head - .16, face], [a, head - .16, face]], color, { rough: .14, metal: .34, glow: -.6 });
  if (!m.fine) {
    block(m, f, a, b, foot, head, w, face, glass[0], { rough: .2, metal: .35 }, 'flrt');
    return;
  }
  block(m, f, a, b, head - .16, head, w, face + .07, trim, steel, 'flrtu');
  block(m, f, a, b, foot, foot + .1, w, face + .045, trim, steel, 'flrt');
  for (const [x0, x1] of [[a, a + .095], [u - .042, u + .042], [b - .095, b]]) {
    block(m, f, x0, x1, foot + .1, head - .16, w, face + .032, frame, steel, 'flr');
  }
  pane(a + .095, u - .042, glass[0]);
  pane(u + .042, b - .095, glass[1]);
  if (!handles) return;
  for (const x of [u - .15, u + .15]) {
    const at = (y, offset) => m.place(m.on(f, x, foot + y, face + offset));
    m.parts.bar(at(.62, .105), at(1.48, .105), .024, trim, { ...steel, sides: 6 });
    for (const y of [.72, 1.38]) m.parts.bar(at(y, .002), at(y, .105), .018, trim, { ...steel, sides: 5 });
  }
}

/** 확인한 판의 줄눈만 모서리 너머로 잇는다. 창과 장식은 해당 면 사진에 있을 때 따로 그린다. */
export function joints(m, f, low, high, rows, cols, color, { line = .042, plane = 0, depth = .018 } = {}) {
  if (!m.fine) return;
  for (let j = 1; j < rows; j++) {
    const y = low + (high - low) * j / rows;
    block(m, f, 0, f.L, y - line / 2, y + line / 2, plane, plane + depth, color, matt, 'f');
  }
  for (let i = 1; i < cols; i++) {
    const x = f.L * i / cols;
    block(m, f, x - line / 2, x + line / 2, low, high, plane, plane + depth + .01, color, matt, 'f');
  }
}

/** 이어진 벽의 가로띠. 모서리에서 양쪽 벽의 법선을 더해 맞댄다. */
export function wrapBand(m, faces, bottom, top, out, finish, closed = false) {
  const adjust = (f, g) => {
    if (!g) return 0;
    const dot = 1 + f.nx * g.nx + f.nz * g.nz;
    return dot > .1 ? out * (f.tx * g.nx + f.tz * g.nz) / dot : 0;
  };
  for (const [i, f] of faces.entries()) {
    const prev = faces[i - 1] ?? (closed ? faces.at(-1) : null);
    const next = faces[i + 1] ?? (closed ? faces[0] : null);
    const a = adjust(f, prev), b = f.L + adjust(f, next);
    plain(m, f, a, b, bottom, top, finish, out);
    if (!m.fine) continue;
    const cross = y => [[0, y, 0], [f.L, y, 0], [b, y, out], [a, y, out]];
    m.sheet(f, cross(top), finish, [0, 1, 0]);
    m.sheet(f, cross(bottom), finish, [0, -1, 0], { shade: .74 });
    if (!prev) m.slab(f, 0, f.L, bottom, top, 0, out, finish, 'l');
    if (!next) m.slab(f, 0, f.L, bottom, top, 0, out, finish, 'r');
  }
}
