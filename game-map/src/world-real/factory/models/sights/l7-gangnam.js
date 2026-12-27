// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// L7 강남 바이 롯데. 객실과 사무실 사이의 유리벽은 서쪽 긴 창 위아래와 높이가 맞는다.
import { Mason, front } from '../mason.js';
import { crate } from '../curtain.js';
import { block, glazed, grid, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, pad, panels, planter, plinth, rect, reveal, roof, soffit } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const tower = [[9.05, -.1], [40.8, -.1], [40.8, -28.55], [28.45, -28.55], [9.05, -29.61]];
const tail = [[.3, -30.45], [9.05, -30.1], [9.05, -29.61], [28.45, -28.55], [28.45, -41.95], [7.7, -48.75], [0, -48.65]];
export const footprint = [[[9.05, -.1], [40.8, -.1], [40.8, -28.55], ...tail.slice(3), ...tail.slice(0, 2)]];

const grade = .73, fore = 7.17, band = 16.11, office = 35.85, guest = 43.87, top = 92.95;
const bright = '#fbdb34', white = '#f3f0e7', seam = '#918d87';
const glass = ['#718493', '#738897', '#5f717e', '#546775'];
const bronze = { metal: .55, rough: .36, glow: 1.03 };
const lamp = { metal: .24, rough: .34, glow: -1.29 };
const light = { metal: .16, rough: .22, glow: -.78 };
const dark = '#262831';

function windows(m, f, main, side, steelGrey) {
  const span = (top - guest) / 17;
  const options = { wall: main, rows: 17, storey: span, sill: .382, h: 2.091, w: 1.916, bandIn: .036,
    tones: glass, line: .162, frame: '#464a4b', depth: .362, seed: 291 };
  if (!side) {
    grid(m, f, 0, f.L, guest, top, { ...options, cols: 8, split: 2 });
    grid(m, f, 0, f.L, band, office, {
      ...options, rows: 5, cols: 8, split: 2, wall: steelGrey, storey: (office - band) / 5, h: 2.79,
      w: 1.969, sill: .68, seed: 621, tones: ['#5f6b77', '#484f53', '#59656c'],
    });
    grid(m, f, 0, f.L, top, 99.6, { ...options, cols: 8, rows: 1, h: 4.2, sill: 1.611, storey: 6.65,
      w: 1.813, depth: .617, tones: ['#576875', '#607383'], finish: light });
    if (m.fine) for (let j = 0; j < 8; j++) {
      const x = (j + .5) * f.L / 8;
      block(m, f, x - .93, x + .93, guest, guest + .175, .008, .288, '#f4f3ee', lamp, 'ft');
      block(m, f, x - .886, x + .886, top + 1.619, top + 1.762, -.528, -.062, '#f0d5ac', lamp, 'ft');
    }
    return;
  }
  // 서쪽. 긴 띠창과 작은 창의 아랫선을 맞춘다. 공조구 여덟 개는 양 끝으로 나눈다.
  const a = 9.54, b = 18.04;
  plain(m, f, 0, f.L, band, office, steelGrey);
  grid(m, f, 0, a, guest, top, { ...options, cols: 1, ends: [6.1, .78], w: 1.711, seed: 393 });
  grid(m, f, b, f.L, guest, top, { ...options, cols: 1, ends: [.718, 7.974], sill: .426, h: 2.012, w: 1.672, seed: 319 });
  if (m.fine) {
    for (let j = 0; j < 17; j++) {
      const y = guest + span * j;
      m.slab(f, a, b, y, y + .524, -.609, -.028, steelGrey, 'ftu');
      glazed(m, f, a, b, y + .524, y + span, {
        rows: 1, cols: 5, plane: -.516, spandrel: 0, line: .089, frame: seam, tones: glass, seed: 441 + j,
      });
    }
    reveal(m, f, a, b, guest, top, -.583, 0, main, 'lr');
  } else {
    glazed(m, f, a, b, guest, top, { rows: 17, cols: 5, spandrel: .41, tones: glass });
  }
  for (const [x, z] of [[0, a], [b, f.L]]) {
    grid(m, f, x, z, top, 99.6, { ...options, cols: 4, rows: 1, storey: 6.65,
      sill: 1.36, h: 4.548, w: 1.312, seed: 152, tones: ['#485666', '#536575'], finish: light });
  }
  m.slab(f, a, b, top, top + 1.45, -.843, 0, main, 'ft');
  reveal(m, f, a, b, top + 1.45, 99.6, -.843, 0, main, 'lr');
  glazed(m, f, a, b, top + 1.45, 99.6, { plane: m.fine ? -.81 : 0, cols: 9, rows: 2, line: .14, spandrel: 0, tones: ['#393c42'] });
  if (m.fine) {
    for (let j = 0; j < 9; j++) {
      const y = top + 3.461 + j * .234;
      block(m, f, a, b, y, y + .14, -.804, -.163, '#757770', steel, 'ftu');
    }
  }
  wordmark(m, f, 'L7 HOTELS', 25.07, 88.99, .007, 1.021, '#ad8a43', {
    spacing: .137, thick: .119, stretch: .86, depth: .169, finish: bronze,
  });
  // 금빛 표장은 글자보다 앞에 있는 짧은 빗금과 긴 빗금이 교차한다.
  if (m.fine) {
    for (const [p, q] of [[[24.36, 90.77], [25.89, 91.63]], [[24.13, 91.33], [25.52, 92.1]],
      [[24.73, 90.06], [25.267, 91.99]]]) {
      const dx = q[0] - p[0], dy = q[1] - p[1], l = .133 / Math.hypot(dx, dy);
      const out = dy > 1 ? .361 : .271;
      const v = (key, sign, d) => [key[0] - sign * dy * l, key[1] + sign * dx * l, d];
      m.leaf(f, [v(p, -1, out), v(q, -1, out), v(q, 1, out), v(p, 1, out)], '#bfa059', bronze);
      for (const k of [-1, 1]) m.sheet(f, [v(p, k, 0), v(p, k, out), v(q, k, out), v(q, k, 0)],
        m.finish('metal-cassette', '#866631'), [-k * dy, k * dx, 0]);
    }
  }
}

function lowGlass(m, f, stone, cols) {
  const n = f.L / cols;
  glazed(m, f, 0, f.L, fore, band, { rows: 3, cols, frame: '#627478', spandrel: .61,
    line: .077, seed: 765, tones: ['#597485', '#67828d', '#648395', '#718d9e'], dark: ['#425e67', '#375463'] });
  if (!m.fine) return;
  for (let i = 0; i <= cols; i++) {
    const x = i * n;
    m.slab(f, Math.max(0, x - .053), Math.min(f.L, x + .053), fore, band, .001, .128, stone, 'flrtu');
  }
}

function plinthWall(m, f, a, b, mat, panes) {
  plain(m, f, 0, f.L, -1.25, grade, mat);
  glazed(m, f, 0, f.L, grade, fore, { cols: a, rows: b, tones: panes, spandrel: 0, line: .096, frame: dark });
}

function sculpture(m) {
  // 검은 받침 위 두 지점 사이를 휘어 감는 빨강과 청록의 얇은 날개.
  const black = '#28282d';
  crate(m, 33.92, 37.74, grade, 1.269, -6.48, -2.11, black, steel, '#191e25');
  crate(m, 37.1, 40.82, grade, 1.017, -5.18, -2.91, black, steel, '#262427');
  // 아래로 갈수록 짧고 앞으로 나오는 호를 3차원에서 이어 붙인다.
  const rows = m.fine ? 10 : 4, span = m.fine ? 18 : 6;
  const at = (j, k, fade) => {
    const t = k / span, a = Math.PI * t, h = Math.sin(a);
    const p = j / rows, radius = 1.69 + 1.46 * Math.sin(p * Math.PI / 2) - fade;
    return m.place([37.28 + 3.393 * t + h * (.37 + p * .638),
      1.263 - t * .26 + h * radius * Math.sin(.24 + p * 1.58),
      -2.98 - t * 1.047 - .49 * Math.sin(2 * a) + h * (1.32 * Math.cos(2.51 * p) - .38 - fade)]);
  };
  const face = (p, q, r, s, bag) => {
    bag.push(...p, ...q, ...r, ...p, ...r, ...s);
  };
  for (let j = 0; j < rows; j++) {
    const out = [], lip = [];
    for (let k = 0; k < span; k++) {
      const a = at(j, k, 0), b = at(j, k + 1, 0), c = at(j + 1, k + 1, .076), d = at(j + 1, k, .076);
      if (!k) out.push(...a, ...b, ...c);
      else if (k === span - 1) out.push(...a, ...b, ...d);
      else face(a, b, c, d, out);
      if (!m.fine) continue;
      const x = at(j + 1, k, 0), y = at(j + 1, k + 1, 0);
      if (!k) lip.push(...x, ...c, ...y);
      else if (k === span - 1) lip.push(...x, ...d, ...y);
      else face(x, d, c, y, lip);
    }
    m.parts.flat(out, j % 2 ? '#078782' : '#bf2625', { rough: .25, metal: .56 });
    if (m.fine) m.parts.flat(lip, j % 2 ? '#0a4743' : '#721719', steel);
  }
  if (m.fine) {
    block(m, front, 37.05, 37.47, 1.001, 1.21, -2.12, -2.08, '#d9c599', steel, 'f');
    const g = m.finish('metal-cassette', '#424943');
    for (const x of [40.88, 41.526]) m.slab(front, x, x + .135, -.57, 2.018, -2.48, -2.378, g, 'flrt');
    m.slab(front, 40.88, 41.668, 1.777, 2.082, -2.409, -2.33, g, 'ftu');
  }
}

function skyline(m, stone) {
  const y = 98.45;
  // 옆면 창틀 뒤까지 돌 난간이 이어진다.
  roof(m, tower, y, 99.6, stone, m.finish('concrete', '#686d6b'), .465);
  panels(m, 10.1, 17.6, -27.6, -1.25, y + .1, 4, 13, '#344754', '#777e7d', .055, .1);
  panels(m, 17.7, 28.35, -27.6, -21.25, y + .1, 5, 3, '#394d59', '#777e7d', .055, .1);
  panels(m, 17.7, 24.55, -8, -1.25, y + .1, 3, 3, '#394e5d', '#777e7d', .055, .1);
  panels(m, 34.95, 39.9, -20.2, -8.25, y + .1, 3, 6, '#344653', '#777e7d', .055, .1);
  const padTop = pad(m, 26.35, -14.5, y + .159, 10.6, { border: false, base: '#bbc0bd', inset: true });
  plinth(m, rect(18.15, 34.65, -19.95, -9.1), y, y + .159, stone, m.finish('concrete', '#b2b6b4'), [padTop]);
  coolers(m, 25.2, 39.75, -7.05, -1.4, y, 1.65, 3);
  plinth(m, rect(29, 39.25, -27.7, -21.3), y, y + 2.6, stone, m.finish('concrete', '#62635b'));
  coolers(m, 8.2, 16.65, -39.2, -35.25, 40.15, 1.6, 3);
}

function lobby(m, stone) {
  // 415가 달린 흰 기둥 뒤로 간판이 물러난다. 밤에는 오른쪽 창으로 로비 등이 비친다.
  const a = 25.477, b = 32.638, mid = (a + b) / 2, d = -1.936;
  glazed(m, front, a, b, grade, fore, { plane: d, rows: 3, cols: 4, line: .082, spandrel: 0, tones: glass, frame: dark });
  for (const x of [27.475, 31.074]) doors(m, front, x, grade, d + .015, 2.511, 2.42, {
    frame: '#242526', trim: '#353638', lip: .225, handles: true, glass: ['#374950', '#53646f'],
  });
  block(m, front, a, b, 3.171, 4.007, d, -1.695, '#191d1b', steel, 'flrtu');
  const w = -1.68;
  wordmark(m, front, 'L7 HOTELS', mid - 1.16, 3.452, w, .372, bright, {
    stretch: 1.186, thick: .166, spacing: .167, edge: '#967343', depth: .055, finish: lamp,
  });
  wordmark(m, front, 'by LOTTE', 30.594, 3.464, w, .198, bright, {
    stretch: 1.28, thick: .156, spacing: .143, depth: .047, finish: lamp,
  });
  const shop = wall([11.01, -.83], [a, -.83]), east = wall([b, d], [b, -7.461]);
  const returnGlass = wall([a, -.83], [a, d]);
  plinthWall(m, shop, 8, 3, stone, ['#526979', '#4f636f', '#566c78', '#4e6472']);
  plinthWall(m, returnGlass, 1, 4, stone, glass);
  plinthWall(m, east, 4, 5, stone, ['#596874', '#4b6272', '#495e6a', '#485864']);
  block(m, shop, 4.071, 9.38, 3.124, 4.065, .001, .213, '#242725', steel, 'flrtu');
  wordmark(m, shop, 'SNOWFOX', 6.873, 3.438, .226, .471, white, { thick: .143, spacing: .174 });
  const clay = m.finish('stone-large', '#56524a');
  m.slab(front, b, 40.8, -1.25, fore, -7.655, -7.461, clay, 'f');
  const screen = wall([b, -7.461], [40.8, -7.461]);
  joints(m, screen, grade, fore, 7, 8, '#3f3c37');
  for (const x of [32.841, 39.886]) {
    const right = x > 39;
    m.slab(front, x, x + 1.15, -.91, fore, right ? -1.18 : -1.815, right ? -.567 : -.211, stone, 'flr');
    if (m.fine) {
      const face = wall([x, right ? -.567 : -.211], [x + 1.15, right ? -.567 : -.211]);
      joints(m, face, grade, fore, 4, 1, seam);
    }
  }
  const west = wall([32.841, -1.815], [32.841, -.211]);
  block(m, west, .59, 1.417, 2.099, 2.707, 0, .035, '#33404e', steel, 'flrtu');
  wordmark(m, front, '415', 33.681, 2.4, -.201, .268, '#39382e', { thick: .112, spacing: .083, stretch: .972, depth: .039, finish: steel });
  block(m, front, 33.369, 33.975, 2.194, 2.333, -.221, -.141, '#675b4c', steel, 'flrtu');
}

function porch(m, stone) {
  const edge = [[9.05, -.1], [11.01, -.1], [11.01, -.83], [25.477, -.83], [25.477, -1.936],
    [32.638, -1.936], [32.638, -7.461], [40.8, -7.461], [40.8, -28.55], [28.45, -28.55], [9.05, -29.61]];
  const low = sides(edge);
  for (const j of [0, 1, 7, 8, 9, 10]) plain(m, low[j], 0, low[j].L, -1.25, fore, stone);
  plain(m, low[4], 0, low[4].L, -1.25, grade, stone);
  const outside = [[9.05, 2.95], [42.34, 2.95], [42.34, -25.4], [40.14, -25.4],
    [40.14, -8.5], [10.05, -8.5]];
  plinth(m, outside, -1.25, grade, stone);
  if (m.fine) {
    for (let i = 0; i < 5; i++) {
      const z = .049 + i * .567;
      block(m, front, 9.511, 42.305, grade - .012, grade + .024, z, z + .074, '#b3ada3', steel, 't');
    }
  }
  soffit(m, tower, fore, m.finish('metal-cassette', '#4f5052'));
  if (m.fine) {
    for (let i = 0; i < 12; i++) {
      const z = -.457 - .552 * i;
      block(m, front, 32.676, 40.694, fore - .041, fore, z - .057, z, '#353739', steel, 'fu');
    }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
      const x = 33.196 + 1.96 * i, z = -1.751 - 2.12 * k;
      block(m, front, x, x + .15, fore - .091, fore, z, z + .15, '#eeeff0', lamp, 'fu');
    }
  }
  for (const [x, z] of [[10.1, -.664], [40.41, -8.903], [40.41, -17.28], [40.41, -25.1]]) {
    m.slab(front, x - .48, x + .48, -1.24, fore, z - .59, z + .59, stone, 'flr');
    if (x < 11 || !m.fine) continue;
    crate(m, 41.029, 41.913, grade, 1.437, z - .344, z + .46, '#3e4239', steel, '#484a3b');
    planter(m, 41.461, 1.437, z, 2.083, .45, 406 + Math.abs(z));
  }
  lobby(m, stone);
  sculpture(m);
}

export function l7Gangnam(lib, place) {
  const m = new Mason(lib, place), pale = m.finish('stone-large', '#eff3fa', .184, .245);
  const rock = m.finish('stone-large', '#706e71', .243, .25);
  const [f, east, back, recess, west] = sides(tower);
  plinth(m, tail, -1.25, 40.15, rock, m.finish('concrete', '#656d66'));
  porch(m, pale);
  lowGlass(m, f, pale, 34);
  lowGlass(m, east, pale, 30);
  plain(m, east, 0, east.L, band, office, rock);
  plain(m, east, 0, east.L, office, 99.6, pale);
  plain(m, west, 0, west.L, fore, band, pale);
  for (const r of [back, recess]) plain(m, r, 0, r.L, fore, 99.6, pale);
  for (const wall of [f, west]) {
    const along = wall === f;
    glazed(m, wall, 0, wall.L, office, guest, {
      rows: 4, cols: along ? 20 : 18, frame: '#535b61', line: .067, spandrel: 0,
      tones: ['#506573', '#667887', '#627989', '#5a707f'], seed: 1357,
    });
    windows(m, wall, pale, !along, rock);
  }
  skyline(m, pale);
  return m.build('L7 강남 바이 롯데');
}
