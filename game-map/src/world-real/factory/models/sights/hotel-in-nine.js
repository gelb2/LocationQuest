// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 영동대로를 따라 놓인 왼쪽이 좁아지는 길쭉한 동.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { block, glazed, plain, sides, wall } from './parts-hotel.js';
import { wordmark } from './parts-hotel4-type.js';
import { coolers, doors, joints, planter, plinth, rect, reveal, roof, soffit, wrapBand } from './parts-hotel4.js';

const main = [[0, -4.65], [6.42, -2.53], [11.03, -1.62], [36.73, 0], [36.73, -11.02], [3.35, -12.64]];
export const footprint = [main];

function skyline(m, stone) {
  const y = 76.4;
  roof(m, main, y, 77.6, stone, m.finish('concrete', '#7a8579'));
  deck(m, front, 3.95, 15, y + .07, -11.9, -3.95, '#516951');
  plinth(m, rect(22.1, 32.32, -10.78, -6.53), y, y + 2.2, stone, m.finish('concrete', '#bbbbb2'));
  coolers(m, 22.9, 27.55, -10.23, -6.89, y + 2.22, 1.1, 2);
}

const slate = '#33394a', dusk = '#797e85', cream = '#dfded7';
const blue = ['#618da9', '#2b5377'], silver = ['#a5adc0', '#98a6bc', '#a1acc7'];
const honey = ['#fe914a', '#e47938'], dark = ['#ee6c32', '#c44724'];
const matte = { rough: .38, metal: .38 }, pane = { rough: .18, metal: .27, glow: -.34 };
const curtains = ['#e3e8e3', '#c7cfd0', '#dae1dd', '#6a7788', '#d2d8d8', '#d3d6d1'];
const toe = 13.9, roofLine = 67.03;

// 1층마다 판의 높은 모서리가 바뀐다. 삼각형 두 장이 능선을 공유한다.
function fold(m, f, a, b, y, z, colors, reverse, base = .039) {
  if (!m.fine) {
    m.leaf(f, [[a, y, base], [b, y, base], [b, z, base], [a, z, base]], colors[0], matte);
    return;
  }
  const lift = base + .097, l = reverse ? b : a, r = reverse ? a : b;
  const p = [l, y, base], q = [r, y, lift], s = [r, z, base], t = [l, z, lift];
  m.leaf(f, [p, q, t], colors[1], matte);
  m.leaf(f, [t, q, s], colors[0], matte);
  for (const [end, mid, normal] of [[p, t, -1], [s, q, 1]]) {
    m.sheet(f, [end, mid, [mid[0], mid[1], base]], m.finish('metal-cassette', colors[1]),
      [reverse ? -normal : normal, 0, 0]);
  }
  const shade = m.finish('metal-cassette', colors[1]);
  m.sheet(f, [p, q, [r, y, base]], shade, [0, -1, 0]);
  m.sheet(f, [s, t, [l, z, base]], shade, [0, 1, 0]);
}

function bay(m, f, a, b, y, top, j, k) {
  const w = (b - a) * .246, l = a + w, r = b - w, end = top - .047;
  const lower = y + (top - y) * .34, change = j % 2 !== 0;
  const orange = j < 4 ? dark : honey;
  const v = j < 7 ? ['#497388', '#253c53'] : blue;
  const odd = k % 2 !== 0;
  fold(m, f, l, r, y, lower, v, odd);
  fold(m, f, change ? r : a, change ? b : l, y, top, orange, change, .048);
  const u = change ? a : r;
  fold(m, f, u, u + w, y, lower, orange, !change, .048);
  if (!m.fine) return;
  const rand = (k * 19 + 23 * j + j * k) % 31;
  const tint = curtains[rand % curtains.length];
  block(m, f, l + .017, r - .017, lower, end, 0, .028, tint, { ...pane, glow: rand % 5 ? -.28 : .92 }, 'f');
  const mid = lower + (end - lower) * .487;
  for (const [base, high] of [[lower, mid - .024], [mid + .019, end]]) {
    block(m, f, u + .034, u + w - .034, base, high, 0, .025, silver[(k + j) % 3], pane, 'f');
  }
  if (rand % 4 === 1) {
    block(m, f, u + .043, u + w - .043, mid - .124, mid + .025, .025, .19, '#1f2840', matte, 'frlu');
  }
  if (rand % 6 === 3) return;
  // 커튼 두 장의 중앙과 주름 끝을 달리한다.
  for (const scale of [.057, .154, .503, .843, .91]) {
    const x = l + scale * (r - l), line = scale === .503 ? .033 : .018;
    block(m, f, x, x + line, lower + .075, end, .02, .042, scale < .5 ? '#dde0db' : dusk, pane, 'f');
  }
}

// 간판 사진의 H에서 흘러나오는 가로획과 그 뒤의 이어 쓴 모양.
const hand = [5.73,
  [[.31, .25], [.17, .33], [.05, .28], [.01, .17], [.08, .06], [.23, .034],
    [.39, .086], [.52, .23], [.89, .933], [.68, .91], [.53, .82], [.46, .746]],
  [[.31, .49], [.47, .476], [1.14, .544]],
  [[1.337, .96], [.871, .094], [.9, .024], [1.01, .056], [1.226, .24]],
  [[1.675, .565], [1.554, .59], [1.391, .54], [1.244, .38], [1.154, .15],
    [1.225, .035], [1.372, .056], [1.523, .18], [1.654, .42], [1.675, .565]],
  [[1.65, .39], [1.773, .35], [1.939, .436]],
  [[2.18, .817], [1.79, .14], [1.803, .053], [1.93, .053], [2.136, .213]],
  [[1.865, .536], [2.318, .56]],
  [[2.166, .228], [2.373, .277], [2.56, .395], [2.596, .526], [2.505, .587],
    [2.346, .529], [2.198, .366], [2.124, .18], [2.186, .053], [2.354, .043], [2.65, .19]],
  [[3.131, .939], [2.676, .164], [2.681, .062], [2.798, .025], [3.05, .211]],
  [[3.722, .549], [3.474, .164], [3.495, .055], [3.603, .048], [3.9, .268]],
  [[3.831, .804], [3.84, .843]],
  [[4.057, .55], [3.767, .035]],
  [[3.93, .295], [4.217, .52], [4.355, .556], [4.413, .492], [4.225, .134],
    [4.273, .043], [4.433, .078], [4.563, .237]],
  [[5.618, .798], [5.586, .943], [5.421, .981], [5.215, .93], [5.057, .761],
    [5.025, .587], [5.104, .49], [5.271, .513], [5.456, .65], [5.613, .852],
    [5.557, .59], [5.226, .006], [5.292, -.112]],
];

function sign(m, f, u, y, w, size, color, depth) {
  wordmark(m, f, 'Hotel in 9', u, y, w, size, color, {
    drawing: hand, stretch: 1.05, thick: .107, depth, edge: '#93634f', finish: { glow: 1.33, metal: .46, rough: .27 },
  });
}

function rooms(m, f, first, count, offset) {
  const panel = f.L / count, step = (roofLine - toe) / 15;
  const tint = m.fine ? '#313646' : '#abb6be';
  block(m, f, 0, f.L, toe, roofLine, -.076, .003, tint, pane, 'flr');
  if (first < toe) {
    block(m, f, panel, f.L, first, toe, -.076, .003, tint, pane, 'fr');
    block(m, f, panel - .193, panel, first, toe, -1.196, .018, '#e0dbd0', matte, 'flr');
  }
  for (let i = 0; i < count; i++) {
    const a = i * panel, b = a + panel;
    if (first < toe && i > 0) bay(m, f, a, b, first, toe, 1, i + offset);
    for (let j = 0; j < 15; j++) {
      const y = toe + step * j;
      bay(m, f, a, b, y, y + step, j, i + offset);
    }
  }
}

function tables(m, f, count, offset) {
  const a = 73.77, b = 76.03, limit = offset === 3 ? 8.79 : f.L;
  const w = f.L / count;
  block(m, f, 0, f.L, roofLine, a, -.031, .003, slate, pane, 'flr');
  for (let j = 0; j < count; j++) {
    const u = j * w, l = u + .247 * w, r = u + w * .755;
    const t = a - 1.118;
    fold(m, f, u, l, roofLine, a, honey, true, .039);
    fold(m, f, l, r, t, a, blue, !((j + offset) % 2));
    fold(m, f, r, u + w, t, a, honey, false, .039);
    const tones = ['#c0bdb8', '#c5c5c5', '#afb4b9', '#bbb5b3'];
    glazed(m, f, l + .023, r - .011, roofLine, t - .09,
      { rows: 3, cols: 1, spandrel: 0, tones, plane: .026, line: .061, seed: offset + j, frame: slate, finish: pane });
    glazed(m, f, r + .019, u + w - .015, roofLine, t - .09,
      { rows: 3, cols: 1, spandrel: 0, tones: silver, plane: .026, line: .051, frame: slate });
  }
  glazed(m, f, 0, limit, a, b, { cols: offset < 3 ? count * 2 : 5, spandrel: 0,
    tones: ['#a29eb4', '#999cb0', '#9495a2'], frame: '#77777f', line: .063 });
  if (limit < f.L) {
    block(m, f, limit, f.L, a, b, -.1, .023, '#5c5450', matte, 'fl');
    if (m.fine) for (let i = 0; i < 13; i++) {
      const y = a + .083 + i * .173;
      block(m, f, limit, f.L, y, y + .085, 0, .074, '#3f4045', matte, 'fu');
    }
    sign(m, f, 20.67, 74.059, m.fine ? .066 : .012, 1.406, '#f6ae6b', .157);
  }
  block(m, f, 0, f.L, b, 77.176, -.32, 0, '#1c2330', matte, 'flr');
}

function west(m, f) {
  // 19층 옆은 왼쪽 끝까지 유리가 돌아간다. 객실층은 모서리에만 폭이 좁은 창이 있다.
  const end = f.L, hollow = end - 2.19;
  block(m, f, 0, hollow, 11.14, 66.21, -.086, 0, '#344461', matte, 'fr');
  glazed(m, f, hollow, end, 11.14, 66.21,
    { cols: 2, rows: 16, tones: ['#475d87', '#455987', '#456180'], dark: ['#2d3650'], spandrel: 1.11, frame: slate });
  glazed(m, f, 0, end, 66.21, 76.03, { cols: 5, rows: 4, tones: ['#5a7298', '#374d69', '#4c6a8c'],
    spandrel: .11, frame: '#28334c', line: .091, fin: .087 });
  block(m, f, 0, end, 76.03, 77.176, -.32, 0, '#1c2330', matte, 'lfr');
}

function entry(m, f, stone) {
  const start = 3.543, head = 4.398, lintel = 9.812, edge = f.L - 1.219;
  const t = ['#61706e', '#616b68', '#384345', '#525b5a'];
  const pale = ['#b6c5bd', '#a7b6b7', '#b2c2be'], black = '#3d4143';
  plain(m, f, edge, f.L, -2.1, 11.14, stone);
  plain(m, f, start, edge, lintel, 11.14, stone);
  reveal(m, f, start, edge, -1.735, lintel, -.407, 0, stone, 'rt');
  const inset = -.396;
  glazed(m, f, start, edge, -2.1, head,
    { cols: 13, rows: 1, spandrel: 1.63, tones: t, frame: black, line: .087, plane: inset });
  for (const u of [start + .45, 11.31, 18.23]) {
    m.slab(f, u - .45, u + .45, -1.834, head, inset - .013, -.039, stone, 'flr');
  }
  const bottom = head + 1.53;
  glazed(m, f, start, edge, head, bottom, { cols: 13, rows: 1, spandrel: 0, tones: pale, line: .089, frame: black });
  glazed(m, f, start, edge, bottom, lintel, { cols: 13, rows: 1, spandrel: 0, tones: t,
    line: .073, frame: black, seed: 139, finish: pane });
  for (const y of [head, bottom, lintel - .097]) {
    block(m, f, start, edge, y - .079, y + .057, -.08, .076, black, matte, 'ftu');
  }
  block(m, f, start, edge, head - .138, head - .086, inset, .084, '#5f625f', matte, 'fru');
  const foot = .137;
  doors(m, f, 6.05, foot, inset + .016, 3.486, 3.157,
    { handles: true, trim: '#b1b5ae', frame: black, glass: ['#6f7d7b', '#89938c'] });
  m.slab(f, start + .897, 10.24, -1.697, foot, inset, .938, stone, 'flrt');
  m.slab(f, start + 1.06, 10.04, -1.711, foot - .175, .926, 1.288, stone, 'flrt');
  sign(m, f, 5.81, head + .125, .018, .412, '#fffef1', .059);
  if (m.fine) {
    joints(m, { ...f, L: f.L - start, ox: f.ox + f.tx * start, oz: f.oz + f.tz * start },
      9.96, 11.132, 1, 16, '#a8a7a1', { line: .018 });
    for (let i = 0; i < 13; i++) {
      const w = (edge - start) / 13, u = start + w * i;
      block(m, f, u, u + w - .02, 3.429, 3.491, inset, inset + .08, black, matte, 'ft');
      block(m, f, u, u + w - .02, 8.552, 8.612, .006, .084, black, matte, 'ft');
      if (i % 5 !== 1) continue;
      block(m, f, u + .12, u + w - .12, 9.35, 9.4, 0, .061, '#fff8e4',
        { glow: 1.25, metal: .31, rough: .2 }, 'f');
    }
    for (const u of [13.12, 20.8, 22.07]) {
      block(m, f, u, u + .039, -1.52, head - .167, inset + .02, inset + .141, black, matte);
    }
  }
}

function arcade(m, a, b, f, stone) {
  const inner = [[1.72, -8.753], [9.075, -7.685], [14.59, -6.431], [14.568, -1.795]];
  const plans = [...inner, [14.57, -1.4], ...main.slice(0, 3).reverse()];
  const shadow = m.finish('concrete', '#847e75');
  for (const [i, p] of inner.slice(0, -1).entries()) {
    const g = wall(p, inner[i + 1]);
    const color = ['#725847', '#514843', '#544e4c'];
    if (i !== 1) {
      glazed(m, g, 0, g.L, -2.1, 9.865, { cols: 6, rows: 2, spandrel: .92, frame: slate, tones: color });
      if (i === 0) doors(m, g, 4.432, 1.37, .019, 3.42, 2.95, { handles: true });
    } else {
      plain(m, g, 0, g.L, -2.1, 9.865, stone);
      if (m.fine) joints(m, g, 1.1, 9.85, 8, 4, '#a6a396', { line: .017 });
    }
  }
  if (m.fine) {
    for (let i = 0; i < 4; i++) {
      const x = 10.93 + .93 * i;
      planter(m, x, 1.796 - .092 * x, -4.96 + .18 * i, 1.108 + .17 * (i % 2), .346, 17 + i);
    }
  }
  m.block([9.42, 10.64, -3.3, -2.061], -1.94, [8.372, 9.738, -3.963, -2.574], 9.889, stone);
  m.block([.357, 1.507, -5.563, -4.647], -2.13, [.357, 1.507, -5.563, -4.647], toe, stone);
  for (const [i, g] of [a, b, f].entries()) {
    const end = i === 2 ? 3.543 : g.L;
    const left = i === 0 ? -.676 : 0;
    plain(m, g, 0, end, 9.865, 11.14, stone);
    plain(m, g, 0, end, 11.14, toe, shadow, -1.178);
    glazed(m, g, 0, end, 11.329, toe - .079,
      { cols: i === 0 ? 5 : 3, spandrel: 0, tones: ['#514441', '#63504a'], plane: -1.057, frame: slate });
    block(m, g, 0, end, 11.14, 11.46, -1.087, left + .008, '#4a4c51', matte, 'f');
    m.sheet(g, [[.086, 11.46, -1.087], [end - .09, 11.46, -1.087], [i === 0 ? end - .067 : end, 11.46, left + .008],
      [0, 11.46, left + .008]], shadow, [0, 1, 0]);
  }
  soffit(m, plans, 9.865, shadow);
  soffit(m, main, toe, shadow);
  // 보도 양 끝의 높이 차는 약 3m다. 현관 왼쪽의 차가 드나드는 바닥을 안쪽 벽까지 잇는다.
  const path = [...main.slice(0, 3), [14.574, -1.396], ...inner.toReversed()];
  const level = ([x, z]) => [x, 1.836 - .092 * x, z];
  for (let i = 0; i < path.length; i++) {
    const l = path[i], r = path[(i + 1) % path.length], g = wall(l, r);
    if (i <= 3 || i === path.length - 1) {
      m.poly([[l[0], -2.156, l[1]], [r[0], -2.156, r[1]], level(r), level(l)], shadow, [g.nx, 0, g.nz]);
    }
    m.poly([level(l), level(r), level([8.3, -5.361])], shadow, [0, 1, 0]);
  }
}

export function hotelInNine(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', cream, .115, .162);
  const faces = sides(main), [a, b, f, right, back, left] = faces;
  for (const [g, bays, index] of [[a, 2, 0], [b, 1, 2], [f, 7, 3]]) {
    rooms(m, g, g === f ? 11.14 : toe, bays, index);
    tables(m, g, bays, index);
  }
  const grey = m.finish('metal-cassette', '#9b9992');
  wrapBand(m, faces, 77.176, 77.6, m.fine ? .544 : .034, grey, true);
  for (const g of [right, back]) plain(m, g, 0, g.L, -2.1, 77.176, grey);
  west(m, left);
  plain(m, left, 0, left.L - 4.448, -2.1, 11.14, grey);
  plain(m, left, left.L - 4.448, left.L, 9.858, 11.14, stone);
  arcade(m, a, b, f, stone);
  entry(m, f, stone);
  skyline(m, grey);
  return m.build('호텔 인나인');
}
