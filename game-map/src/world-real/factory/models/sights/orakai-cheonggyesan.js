// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 안뜰 두 곳을 가로지르는 지붕은 없다. 작은 안뜰에만 청색 유리 천창을 씌운다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, inset, matt, plain, shine, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, panels, planter, plinth, rect, reveal, rim } from './parts-hotel4.js';

const main = [[0, 0], [89.15, 0], [89.15, -10.8], [88.1, -10.8], [88.1, -22.25], [89.15, -22.25], [89.15, -32.95],
  [0, -32.95], [0, -22.25], [1, -22.25], [1, -10.75], [0, -10.75]];
const small = [[18, -10.44], [29.01, -10.5], [29.05, -22.39], [17.97, -22.43]];
const large = [[35.64, -10.37], [69.89, -10.54], [70.22, -22.3], [35.61, -22.46]];
export const footprint = [main];

const head = 5.547, roofline = 24.27, level = [8.461, 11.812, 15.584, 18.759];
const windowTones = ['#503e2e', '#855d3a', '#b48b56', '#63564c', '#392f29'];
const tint = ['#1b2224', '#292c2a', '#26302e', '#443e30'];
const trim = '#332c27', night = { rough: .205, metal: .272, glow: -.413 };
function limestone(m, f, start, end, lower, top) {
  if (!m.fine) return;
  const swatch = ['#aca39b', '#c4bbb5', '#b1aba8', '#c5c0b8'];
  for (let j = 0; j < Math.floor((top - lower) / .767); j++) {
    let x = start;
    for (let i = 0; x < end; i++) {
      const k = i * 13 + j * 3 + j * j * 5, y = lower + .767 * j;
      const right = Math.min(x + 1.226 + k % 9 * .167, end);
      if (k % 5 < 2 && right > x + .112) {
        block(m, f, x + .019, right - .009, y + .007, y + .752, 0, .025,
          swatch[(i * j + j + i) % 4], matt, 'f');
      }
      x = right;
    }
  }
}

const eaves = { rough: .3, metal: .35, glow: 1.49 };
const oval = (x, y, rx, ry) => Array.from({ length: 17 }, (_, i) => {
  const t = (i % 16) * Math.PI / 8;
  return [x + rx * Math.cos(t), y + ry * Math.sin(t)];
});
const lettering = [4.276, oval(.632, .514, .447, .476), [[.018, .522], [.569, .522]],
  [[1.305, .036], [1.305, .62]], [[1.317, .386], [1.403, .567], [1.499, .624], [1.601, .625]],
  oval(1.964, .329, .246, .296), [[2.223, .045], [2.223, .623]],
  [[2.501, .035], [2.501, .989]], [[2.514, .288], [2.87, .633]], [[2.611, .395], [2.947, .047]],
  oval(3.377, .329, .246, .296), [[3.635, .045], [3.635, .623]],
  [[3.953, .048], [3.953, .617]], [[3.953, .843], [3.953, .885]]];

function name(m, f, u, y, w, size) {
  wordmark(m, f, 'Orakai', u, y, w, size, '#fffcf2', {
    drawing: lettering, stretch: .903, thick: .096, edge: '#777470', depth: .097, finish: eaves,
  });
}

// 기둥 두께와 창 사이 간격을 유지한다. 통창과 맞닿은 칸은 반 칸씩 끊는다.
function panes(m, f, a, b, low, high, stone, centers, r, width = 1.656, lift = 0) {
  const y = level[r] + lift, h = r === 3 ? 1.863 : 1.761;
  grid(m, f, a, b, low, high, { cols: centers.length, rows: 1, w: width, h, storey: high - low,
    ends: [centers[0] - a - width / 2, b - centers.at(-1) - width / 2], sill: y - low, wall: stone,
    depth: .229, line: .081, seed: 7 * r + Math.floor(13 * a), frame: trim,
    tones: windowTones, finish: night, sheer: .141 });
  if (!m.fine) return;
  for (const mid of centers) {
    const x = mid - .158 * width;
    block(m, f, x - .033, x + .033, y + .08, y + h - .08, -.204, -.083, trim, steel, 'flr');
    block(m, f, mid - width / 2, x + .032, y + h * .688, y + h * .688 + .076, -.203, -.095, trim, steel, 'ftu');
    block(m, f, mid - width / 2 - .025, mid + width / 2 + .025, y - .066, y + .028, -.219, .051, '#ada495', steel, 'flrtu');
  }
}

function screen(m, f, a, b, low, high, rows, stone, d = -.323) {
  reveal(m, f, a, b, low, high, d, 0, stone);
  glazed(m, f, a, b, low, high, { cols: Math.max(2, Math.round((b - a) / 1.345)),
    rows, spandrel: .671, plane: d, frame: '#151d21', line: .096, fin: .122, finWide: .106,
    tones: tint, finish: night, seed: 21 });
}

const gaps = [
  [[20.92, 28.83, 6.244, 13.681], [61.372, 70.024, 6.244, 13.681]],
  [[20.92, 28.83, 6.244, 13.681], [34.14, 39.291, 11.647, 24.258], [61.372, 70.024, 6.244, 13.681]],
  [[8.133, 9.314, 14.619, 22.856], [34.14, 39.291, 11.647, 24.258], [47.644, 52.623, 15.223, 24.256]],
  [[8.133, 9.314, 14.619, 22.856], [34.14, 39.291, 11.647, 24.258], [47.644, 52.623, 15.223, 24.256],
    [75.48, 77.34, 18.707, 24.242]],
];
const centers = Array.from({ length: 25 }, (_, i) => 1.979 + i * 3.5418);

function longWall(m, f, stone) {
  const rows = [head, 11.012, 14.619, 18.093, roofline];
  for (let j = 0; j < 4; j++) {
    const y = rows[j], h = rows[j + 1];
    let x = 0;
    for (const [a, b, low, high] of [...gaps[j], [f.L, f.L, y, h]]) {
      const set = centers.filter(u => u > x + .902 && u < a - .902);
      const cuts = [x];
      for (let k = 1; k < set.length; k++) cuts.push((set[k - 1] + set[k]) / 2);
      cuts.push(a);
      for (let i = 0; i < set.length; i++) panes(m, f, cuts[i], cuts[i + 1], y, h, stone, [set[i]], j);
      if (!set.length) plain(m, f, x, a, y, h, stone);
      if (a !== b) {
        if (low > y) plain(m, f, a, b, y, low, stone);
        if (high < h) plain(m, f, a, b, high, h, stone);
        if (low >= y && low < h) screen(m, f, a, b, low, high, Math.max(2, Math.round((high - low) / 3.59)), stone);
      }
      x = b;
    }
  }
}

// 모서리에서 본 짧은 면의 긴 창. 난간 뒤로 두 칸의 발코니가 물러난다.
function balconies(m, f, stone) {
  const low = [head, 11.028, 14.624, 18.074, 23.2];
  for (let j = 0; j < 4; j++) {
    const y = level[j] + .154, top = y + 1.423;
    plain(m, f, 0, f.L, low[j], y, stone);
    plain(m, f, 0, f.L, top, low[j + 1], stone);
    for (const [a, b] of [[0, .373], [4.487, 5.384], [10.493, f.L]]) {
      plain(m, f, a, b, y, top, stone);
    }
    for (const [a, b] of [[.373, 4.487], [5.384, 10.493]]) {
      const w = -1.402;
      reveal(m, f, a, b, y, top, w, 0, stone);
      glazed(m, f, a, b, y, top, { rows: 1, cols: 2, spandrel: .082, plane: w, line: .064,
        tones: windowTones, frame: trim, finish: night, seed: j + a });
      if (!m.fine) continue;
      const glass = { rough: .16, metal: .361, glow: -.31 };
      block(m, f, a, b, y + .017, y + .432, -.308, -.275, '#4c5150', glass, 'ft');
      block(m, f, a, b, y + .418, y + .479, -.357, -.244, '#817565', steel, 'ft');
      block(m, f, a, a + .186, top - .1, top, -.432, -.231, '#f2cc8d', eaves, 'fu');
    }
  }
}
function shortEnd(m, sides, stone) {
  for (const i of [1, 5]) {
    const f = sides[i], at = i === 1 ? 9.253 : 1.271;
    const y = [head, 11.016, 14.619, 18.078, roofline];
    for (let j = 0; j < 4; j++) panes(m, f, 0, f.L, y[j], y[j + 1], stone, [at], j, 1.054, .026);
  }
  limestone(m, sides[1], .064, 8.301, 5.761, 21.983);
  limestone(m, sides[5], 2.16, 10.481, 5.761, 24.072);
  name(m, sides[1], 5.593, 22.372, .006, 1.031);
  for (const i of [2, 4]) plain(m, sides[i], 0, sides[i].L, head, roofline, stone);
  balconies(m, sides[3], stone);
}

// 큰길을 따라 오르는 바닥. 통로를 둘러싼 벽이 정면보다 뒤에 있다.
function lobby(m, faces, stone) {
  const f = faces[0], grey = m.finish('concrete', '#817a70');
  const store = (g, a, b, foot, w, cols, door = 0) => {
    plain(m, g, a, b, -2.1, foot, stone);
    reveal(m, g, a, b, foot, head, w, 0, stone);
    glazed(m, g, a, b, foot, head, { cols, rows: 2, spandrel: .126, plane: w, line: .092,
      tones: ['#846c47', '#6b624e', '#3e4338', '#353f35'], frame: '#353839', seed: 9 + a, finish: night });
    if (door) doors(m, g, door, foot, w, 2.236, 2.675, { frame: trim, handles: true, trim: '#b8ab8d' });
  };
  plain(m, f, 0, 4.54, -2.1, head, stone);
  plain(m, f, 4.54, 21.065, -2.1, 1.19, stone);
  plain(m, f, 4.54, 21.065, 1.19, head, grey, -5.88);
  reveal(m, f, 4.54, 21.065, 1.19, head, -5.88, 0, stone);
  block(m, f, 11.815, 17.63, 1.19, head, -5.88, -.638, '#988e80', matt, 'flr');
  name(m, f, 14.688, 3.967, -.629, .862);
  store(f, 21.065, 28.542, .805, -1.926, 4, 26.607);
  for (const [a, b, h] of [[30.217, 39.236, .719], [41.115, 50.047, .552]]) {
    plain(m, f, a, b, -2.1, h, stone);
    reveal(m, f, a, b, h, head, -3.67, 0, stone);
    plain(m, f, a, b, h, head, grey, -3.67);
    block(m, f, a, b, h, h + .214, -3.565, -.11, '#51473a', matt, 'ft');
    if (m.fine) {
      for (let i = 0; i < 5; i++) {
        const x = a + 1.023 + i * 1.711, y = h + .219;
        const bottom = m.place([x, y, -1.424]), top = m.place([x, y + [.924, 1.372, 2.657, 1.736, 3.013][i], -1.424]);
        m.parts.bar(bottom, top, .78, i % 2 ? '#405537' : '#33452e', { sides: 8, end: .035 });
      }
    }
  }
  for (const [a, b] of [[28.542, 30.217], [39.236, 41.115], [50.047, 55.874],
    [60.311, 64.192], [81.732, 89.15]]) plain(m, f, a, b, -2.1, head, stone);
  store(f, 55.874, 60.311, .273, -1.706, 3, 58.16);
  store(f, 64.192, 70.379, .046, -2.974, 4, 67.33);
  store(f, 70.379, 81.732, -.054, -.297, 6, 75.031);
  block(m, f, 70.423, 75.295, 3.241, 5.532, -.294, .097, '#21242a', steel, 'flrtu');
  if (m.fine) {
    block(m, f, 50.397, 52.286, 2.416, 4.695, .004, .185, '#93241e', steel, 'flrtu');
    block(m, f, 50.73, 51.992, 3.138, 3.537, .173, .198, '#f7e5cb', eaves, 'f');
  }
  const end = faces[1];
  store(end, 0, 8.392, .851, -.837, 5);
  plain(m, end, 8.392, end.L, -2.1, head, stone);
  plain(m, faces[2], 0, faces[2].L, -2.1, head, stone);
  store(faces[3], 0, faces[3].L, .96, -.535, 7);
  for (const g of faces.slice(4, 6)) plain(m, g, 0, g.L, -2.1, head, stone);
}

function louvres(m, stone) {
  const plan = rect(84.116, 88.848, -10.774, -.362);
  const base = 23.2, high = 28.033;
  for (let i = 0; i < 4; i++) {
    const f = wall(plan[i], plan[(i + 1) % 4]);
    plain(m, f, 0, f.L, base, high, stone, -.133);
    if (!m.fine) continue;
    const n = Math.ceil(f.L / 1.547);
    for (let j = 0; j < n; j++) {
      const x = j * f.L / n;
      block(m, f, x, x + .148, base, high, -.141, .061, '#141e26', steel, 'flrt');
    }
    for (let j = 0; j < 19; j++) {
      const y = 24.223 + j * .202;
      block(m, f, .15, f.L - .15, y, y + .102, -.144, .027, '#313a41', steel, 'ftu');
    }
  }
}
function parapets(m, y, stone) {
  const edge = inset(main, .32);
  for (const [i, p] of main.entries()) {
    if (i === 3) continue;
    const j = (i + 1) % main.length, q = main[j];
    const back = wall(edge[j], edge[i]);
    plain(m, back, 0, back.L, y, roofline, stone);
    m.poly([p, q, edge[j], edge[i]].map(([x, z]) => [x, roofline, z]), stone, [0, 1, 0]);
  }
  for (const [p, q] of [[main[3], edge[3]], [edge[4], main[4]]]) {
    const f = wall(p, q);
    plain(m, f, 0, f.L, y, roofline, stone);
  }
}

function court(m, plan, y, stone, under) {
  m.floor(plan, y, under);
  for (const [i, p] of plan.entries()) {
    const f = wall(plan[(i + 1) % plan.length], p);
    plain(m, f, 0, f.L, y, 24.27, stone);
  }
  rim(m, plan, 23.2, 24.27, stone, -.35);
}

function ridged(m) {
  const x = [17.86, 23.99, 29.18], z0 = -22.54, z1 = -10.32;
  const frame = m.finish('metal-cassette', '#34464b', .15, .13);
  for (let k = 0; k < 2; k++) {
    const h = t => 24.29 + 1.22 * (k === 0 ? t : 1 - t);
    const p = (s, t, up = 0) => [x[k] + s * (x[k + 1] - x[k]), h(s) + up, z1 + t * (z0 - z1)];
    const tri = [p(0, 0), p(1, 0), p(1, 1), p(0, 1)];
    m.poly(tri, frame, [0, 1, 0]);
    for (const t of [0, 1]) {
      const g = [x[1], 24.26, t ? z0 : z1];
      m.poly([p(0, t), p(1, t), g], frame, [0, 0, t ? -1 : 1]);
    }
    const cols = m.fine ? 5 : 1, rows = m.fine ? 8 : 1;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const a = (i + .037) / cols, b = (i + .963) / cols, c = (j + .032) / rows, d = (j + .968) / rows;
      const q = [p(a, c, .046), p(b, c, .046), p(b, d, .046), p(a, d, .046)];
      const color = j >= 6 ? '#254049' : k ? '#365f65' : '#426e7a';
      m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(l => m.place(q[l])), color, shine);
    }
  }
  if (m.fine) m.parts.bar(m.place([x[1], 25.56, z0]), m.place([x[1], 25.56, z1]), .067, '#8eaaaa', { sides: 6 });
}

function skyline(m, stone) {
  const y = 23.2, pale = m.finish('concrete', '#bcb7a3');
  for (const area of [
    [main[0], main[1], main[2], main[3], large[1], large[0], small[1], small[0], main[10], main[11]],
    [main[8], main[9], small[3], small[2], large[3], large[2], main[4], main[5], main[6], main[7]],
    [main[10], small[0], small[3], main[9]], [small[1], large[0], large[3], small[2]],
    [large[1], main[3], main[4], large[2]],
  ]) m.floor(area, y, pale);
  parapets(m, y, stone);
  for (const [a, b, c, d] of [[3.6, 84.03, -9.85, -1.5], [3.6, 84.3, -30.05, -23.4],
    [2.5, 8.65, -23.4, -9.85], [81.1, 86.6, -23.4, -9.85]]) deck(m, front, a, b, y + .06, c, d, '#637156');
  panels(m, 25.75, 65.63, -9.44, -5.3, y + .21, 24, 3, '#334451', '#777e7d', .055, .21);
  panels(m, 16.4, 49.51, -27.92, -23.33, y + .22, 20, 3, '#364553', '#777e7d', .055, .22);
  panels(m, 50.1, 61.45, -29.15, -26.26, y + .46, 5, 1, '#8aa6a7', '#586061', .07, .46);
  plinth(m, [[71.2, -24.05], [79.1, -24.05], [79.1, -29.5], [76, -29.5], [76, -26.75], [71.2, -26.75]],
    y, y + 1.04, pale);
  ridged(m);
  coolers(m, 73.58, 79.74, -18.95, -13.76, y, 1.65, 2);
  if (m.fine) {
    coolers(m, 9.5, 17.4, -21.96, -10.89, y, 1.45, 3);
    for (const [i, [a, b]] of [[4.45, -23.7], [6.57, -25.2], [4.9, -17.2], [7.68, -8.33],
      [12.1, -6.1], [80.8, -4.75], [84.6, -7.4]].entries()) planter(m, a, y + .06, b, 2.45, 1.02, i);
  }
}

export function orakaiCheonggyesan(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b4adab', .239, .274);
  const faces = sides(main);
  lobby(m, faces, stone);
  longWall(m, faces[0], stone);
  limestone(m, faces[0], 81.784, 89.122, -.064, 5.442);
  limestone(m, faces[0], 52.761, 75.181, 20.911, 24.194);
  limestone(m, faces[0], 77.494, 89.114, 20.911, 24.194);
  shortEnd(m, faces, stone);
  for (const f of faces.slice(6)) plain(m, f, 0, f.L, -2.1, 24.27, stone);
  louvres(m, m.finish('metal-cassette', '#253239', .164, .241));
  court(m, small, 0, stone, m.finish('stone-large', '#877762'));
  court(m, large, .2, stone, m.finish('concrete', '#637056'));
  if (m.fine) for (const x of [53.15, 56.7, 59.75, 64.65]) planter(m, x, .2, -18.5, 3.4, 1.44, x);
  skyline(m, stone);
  return m.build('오라카이 청계산 호텔');
}
