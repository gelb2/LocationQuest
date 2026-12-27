// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 길에서 보면 낮은 이웃 건물 뒤로 거울 유리와 흰 벽이 계단처럼 만난다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { block, glazed, grid, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, pad, panels, planter, plinth, rect, reveal, roof, soffit, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const base = [[1.4, 0], [31, 0], [29.2, -24.4], [48.9, -26.2], [48.8, -19.3],
  [69.6, -19.55], [69.4, -39.25], [0, -37.25]];
const main = [[1.4, 0], [30.95, -.34], [29.4, -32.2], [.25, -31.5]];
const low = [[3.03, -1.09], [30.12, -1.43], [29.2, -24.4], [29.24, -32.36], [.25, -31.5]];
export const footprint = [base];

const stone = '#34435a', edge = '#1c242a', light = '#f1f0e7', brass = '#b4986b';
const ground = .23, open = 6.82, rooms = 21.88, rim = 75.36, crest = 79.6;
const warm = { glow: 1.25, rough: .32, metal: .26 };
const panes = ['#6686a3', '#7d91a8', '#8aa4bd', '#56748c'];
const blue = ['#7da0c1', '#86a7c4', '#8ea6bd', '#9eb5cd'];
const day = [
  ['#b49165', '#cb9b6c', '#85919d', '#947355'],
  ['#d2a56f', '#e7be85', '#abbcca', '#c1966a'],
  ['#d9c1a2', '#f3cc97', '#cad2d7', '#b9a38c'],
];

function skyline(m, dark) {
  const y = 78.35, deckStone = m.finish('concrete', '#747675', .25, .43);
  const house = [[.61, -5.42], [19.36, -5.65], [19.36, -1.07], [30.38, -1.07], [29.02, -31.72], [.75, -31.1]];
  surface(m, main, rim, deckStone);
  const landing = pad(m, 24.15, -5.9, y, 9, { border: false, base: '#bcbeb6', turn: Math.PI / 2, inset: true });
  plinth(m, house, rim, y, dark, deckStone, [landing, rect(12.85, 27.65, -30.95, -22.65)]);
  deck(m, front, 2.45, 19, rim + .076, -5.2, -1.05, '#4c654e');
  plinth(m, rect(4, 19, -20.1, -10.05), y, y + 2.45, dark);
  panels(m, 4.25, 18.75, -19.85, -10.35, y + 2.49, 6, 4, '#35414d');
  panels(m, 12.85, 27.65, -30.95, -22.65, y, 8, 4, '#3f505c');
  coolers(m, 23.5, 27.7, -19.8, -10.65, y, 1.9, 4);
}

// 연결동은 양화로에서 뒤로 25m 들어간다. 옥상 사진에서 본 송풍구 두 줄은 흰 동 위에 있다.
function wing(m, rock) {
  const white = m.finish('stone-large', '#c6c4bd');
  const plan = [[48.8, -19.3], [65.45, -19.46], [65.49, -36.87], [48.95, -36.49]];
  const high = 55.84, deckStone = m.finish('concrete', '#716f65');
  const cap = [[29.2, -24.4], [40.59, -25.44], [40.5, -36.18], [29.4, -36]];
  const link = [[40.59, -25.44], [48.9, -26.2], [48.95, -36.49], [40.5, -36.18]];
  const rear = [[.25, -31.5], [29.4, -32.2], [29.4, -36], [48.95, -36.49],
    [65.49, -36.87], [65.45, -19.46], [69.6, -19.55], [69.4, -39.25], [0, -37.25]];
  plinth(m, rear, -1.1, 20.55, rock, deckStone);
  for (const [ring, top] of [[cap, 54.91], [link, 52.65]]) {
    const [glass, ...rest] = sides(ring);
    for (const f of rest) plain(m, f, 0, f.L, -1.1, top, rock);
    mirror(m, glass, -.88, top, 29, ring === cap ? 8 : 6, 93);
    surface(m, ring, top, deckStone);
  }
  plinth(m, plan, -1.1, high, white, null);
  roof(m, plan, high - 1, high, white, deckStone, .33);
  joints(m, sides(plan)[0], 2.15, high, 20, 8, '#aaa9a7', { line: .029 });
  coolers(m, 49.14, 65, -32.65, -28.2, high - .974, 1.65, 5);
  coolers(m, 49.14, 65, -27.45, -23, high - .974, 1.65, 5);
}

function mirror(m, f, y0, y1, rows, cols, seed) {
  // 유리로 덮인 옆면은 수평 띠가 수직 줄눈보다 드물다.
  if (!m.fine) {
    glazed(m, f, 0, f.L, y0, y1, { cols: 1, rows: 1, spandrel: 0, tones: blue });
    return;
  }
  const h = (y1 - y0) / rows;
  for (let j = 0; j < rows; j++) {
    const a = y0 + j * h, b = a + h;
    const reflection = j < rows * .36 ? ['#414b53', '#4b575e', '#37404a'] : j < rows * .52 ? ['#7d8b91', '#839099', '#86939d'] : blue;
    glazed(m, f, 0, f.L, a, b, {
      cols, rows: 1, frame: '#313840', line: .036, spandrel: 0, seed: seed + j,
      tones: reflection, finish: { rough: .135, metal: .37, glow: 0 },
    });
  }
}

function sideFace(m, f, dark) {
  mirror(m, f, open, rim, 32, 23, 91);
  const black = m.finish('metal-rib', '#212328');
  plain(m, f, 0, 8.06, rim, crest, black);
  if (m.fine) {
    for (let i = 0; i < 28; i++) {
      const y = rim + i * .151;
      block(m, f, .17, 8, y, y + .058, 0, .08, '#454b52', steel, 'fu');
    }
  }
  wordmark(m, f, 'RYSE', 3.99, 76.24, m.fine ? .078 : .005, 2.27, light, {
    spacing: .149, thick: .162, stretch: .993, depth: .136,
  });
  const n = m.fine ? 18 : 9;
  for (let i = 0; i <= n; i++) {
    const x = 8.06 + (f.L - 8.17) * i / n;
    m.slab(f, x, x + .103, rim, crest, -.216, 0, dark, 'flrt');
  }
  for (const h of [0, .29, 3.675, 4.1]) block(m, f, 8.045, f.L, rim + h, rim + h + .13, -.06, .1, '#232a30', steel, 'flrtu');
}

function parapet(m, f, rock) {
  const pitch = f.L / 6;
  const lo = rim + .51, hi = crest - 1.15;
  m.slab(f, 0, f.L, rim, lo, -.51, 0, rock, 'ft');
  m.slab(f, 0, f.L, hi, crest, -.51, 0, rock, 'ftu');
  for (let i = 0; i <= 6; i++) {
    const x = i * pitch;
    const a = Math.max(0, x - .968), b = Math.min(f.L, x + .968);
    m.slab(f, a, b, lo, hi, -.51, 0, rock, 'flr');
  }
  const reverse = wall([30.95, -.34], [1.4, 0]);
  for (const [a, b] of [[rim, lo], [hi, crest]]) plain(m, reverse, 0, reverse.L, a, b, rock, .51);
  for (let i = 0; i <= 6; i++) plain(m, reverse, Math.max(0, i * pitch - .968), Math.min(f.L, i * pitch + .968), lo, hi, rock, .51);
}

function facade(m, f, rock) {
  const size = f.L / 6;
  if (!m.fine) {
    for (const [a, b, rows, h] of [[open, rooms, 3, 2.36], [rooms, 72.13, 15, 1.96], [72.13, rim, 1, 1.37]]) {
      grid(m, f, 0, f.L, a, b, { rows, cols: 6, wall: rock, tones: panes, w: 2.75, h, sill: .66 });
    }
    return;
  }
  const accent = m.finish('stone-large', '#465871', .095, .12);
  const base = m.finish('stone-large', '#293849', .08, .11);
  // 아래층 큰 창 주변의 돌판을 대각선으로 가르고 안팎 깊이와 색을 달리한다.
  function bay(i, j, y, end, low, high, n) {
    const a = i * size, b = a + size, l = a + 1.054, r = b - 1.054, d = -.36;
    const p = [[a, y, 0], [b, y, 0], [b, end, 0], [a, end, 0]];
    const q = [[l, low, -.137], [r, low, 0], [r, high, 0], [l, high, -.137]];
    for (let k = 0; k < 4; k++) {
      const s = (k + 1) % 4;
      const one = j > 2 ? rock : k === 0 ? accent : base;
      m.sheet(f, [p[k], p[s], q[s]], one, [0, 0, 1]);
      m.sheet(f, [p[k], q[s], q[k]], j === 0 && k !== 1 ? accent : rock, [0, 0, 1]);
      const back = t => [q[t][0], q[t][1], d];
      const out = [[0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0]][k];
      m.sheet(f, [q[k], q[s], back(s), back(k)], base, out);
    }
    block(m, f, l, r, low, high, d - .04, d, edge, steel, 'f');
    const tall = (high - low) / n, wide = (r - l) / 3, tint = (i * 11 + j * 7 + i * j) % 5;
    const lit = j <= 2 || tint === 0 || (i + j * 3) % 5 === 2;
    for (let row = 0; row < n; row++) for (let col = 0; col < 3; col++) {
      const x = l + wide * col, h = low + tall * row;
      const color = panes[(tint + (i % 2 ? row : col)) % 4];
      block(m, f, x + .036, x + wide - .036, h + .037, h + tall - .037, d, d + .016, color, { metal: .33, rough: .11, glow: lit ? -.57 : -.12 }, 'f');
    }
    if (j <= 2) {
      for (let k = 1; k < 6; k++) {
        const x = a + size * k / 6;
        block(m, f, x - .014, x + .014, y, low - .049, 0, .009, '#303337', steel, 'f');
      }
    }
  }
  const step = (72.13 - rooms) / 15;
  for (let i = 0; i < 6; i++) {
    for (const [j, [y, top, a, b]] of [[open, 12.36, 8.08, 11.6],
      [12.36, 17, 12.94, 16.46], [17, rooms, 17.7, 21.22]].entries()) bay(i, j, y, top, a, b, 4);
    for (let j = 0; j < 15; j++) {
      const y = rooms + j * step;
      bay(i, j + 3, y, y + step, y + .64, y + step - .64, 2);
    }
    bay(i, 18, 72.13, rim, 72.97, 74.61, 2);
  }
}

function paving(m) {
  // 길가의 두 색 석판이 문 앞까지 같은 방향으로 이어진다.
  const pale = m.finish('stone-large', '#c1bfb4'), mid = m.finish('stone-large', '#a3a29b');
  const pitch = 13.68 / 18;
  for (let i = 0; i < 18; i++) {
    const a = 15.4 + pitch * i, b = a + pitch;
    m.poly([[a, ground, -1.45], [b, ground, -1.45], [b, -.39, 5.03], [a, -.39, 5.03]],
      i % 3 ? pale : mid, [0, 1, 0]);
  }
  plain(m, front, 15.4, 29.08, -.96, -.39, mid, 5.03);
  for (const x of [15.4, 29.08]) {
    m.poly([[x, ground, -1.45], [x, -.39, 5.03], [x, -.96, 5.03], [x, -.96, -1.45]], mid, [x < 20 ? -1 : 1, 0, 0]);
  }
  const grit = m.finish('stone-large', '#797871');
  plinth(m, rect(3.83, 15.36, -.72, 5.01), -1, .69, grit, m.finish('concrete', '#627051'));
  if (m.fine) {
    for (const [x, z, h] of [[4.75, .74, 3.72], [8.65, 3.5, 3.6], [12.78, 1.23, 4.25]]) planter(m, x, .69, z, h, .88, 91 + x);
    for (let i = 0; i < 8; i++) {
      const x = 3.86 + i * 1.434;
      m.slab(front, x, x + 1.4, -.04, .31, 5.006, 5.14, i % 2 ? mid : grit, 'flrt');
    }
    m.slab(front, 13.17, 14, -.73, 1.81, 5.1, 5.54, m.finish('metal-cassette', '#202631'), 'flrt');
    for (const [x, r, y, top] of [[13.295, 13.341, 1.046, 1.28], [13.295, 13.863, 1.28, 1.322], [13.817, 13.863, 1.108, 1.28]]) {
      block(m, front, x, r, y, top, 5.539, 5.576, light, warm, 'f');
    }
    m.sheet(front, [[13.734, 1.116, 5.579], [13.84, 1.014, 5.579], [13.946, 1.116, 5.579]], pale, [0, 0, 1]);
    wordmark(m, front, 'P', 13.59, .37, 5.555, .536, light, { thick: .148 });
    wordmark(m, front, 'RYSE', 13.59, 1.48, 5.551, .181, light, { thick: .136 });
  }
}

// 최근 양화로 사진의 가림판. 흰 곡선이 유리 전면의 가는 살을 따라 끊긴다.
function screen(m, f, a, b, h) {
  const count = 65, gap = (b - a + 3.14) / count;
  for (let i = 0; i < count; i++) {
    const x = a - 1.57 + gap * i, right = x + gap * .59;
    const foot = x < b && right > a ? h + .005 : ground;
    const start = x >= b ? 1.29 + .75 * Math.sin(i * .47) : .49 + .054 * i;
    block(m, f, x, right, foot, 6.46, 0, .078, '#353639', steel, 'fl');
    for (let j = -2; j < 4; j++) {
      const y = start + j * 1.76;
      const bottom = Math.max(y, foot), top = Math.min(y + .8 + .17 * Math.cos(i * .42), 6.46);
      if (top > bottom + .01) block(m, f, x, right, bottom, top, .074, .101, '#d2d3ce', steel, 'f');
    }
  }
}

function entrance(m, rock) {
  // 돌출된 위층과 유리벽 사이를 받치는 턱은 화단 양끝에서도 지면 아래로 이어진다.
  plinth(m, [[1.4, 0], [31, 0], [29.46, -21.47], [1.225, -21.47], [.65, -19.11]], -1.26, -.107, rock);
  const [f, s, ...others] = sides(low);
  for (const g of others) plain(m, g, 0, g.L, -1.1, open, rock);
  for (const g of [f, s]) {
    plain(m, g, 0, g.L, -1.1, ground, rock);
    const count = m.fine ? 3 : 1;
    for (let row = 0; row < count; row++) {
      const y = ground + (6.46 - ground) * row / count, tones = day[m.fine ? row : 1];
      glazed(m, g, 0, g.L, y, y + (6.46 - ground) / count, { rows: 1, cols: g === f ? 19 : 15, spandrel: 0,
        line: .071, tones, frame: '#2d2825', finish: { glow: -.95, rough: .18, metal: .31 }, seed: 98 + row });
    }
    plain(m, g, 0, g.L, 6.46, open, rock);
  }
  soffit(m, main, open, rock);
  const frame = m.finish('stone-large', '#c3bcb0');
  const a = 20.02, b = 23.88, u = (a + b) / 2, h = 4.42;
  for (const x of [a, b - .27]) m.slab(f, x, x + .27, ground, h - .26, 0, .547, frame, 'flr');
  m.slab(f, a, b, h - .26, h, 0, .547, frame, 'flrtu');
  doors(m, f, u, ground, .017, 3.32, 2.41, {
    frame: '#2f3032', trim: '#7c7773', glass: ['#667584', '#4a606d'], lip: .43, handles: true,
  });
  block(m, f, a + .27, b - .27, ground + 2.41, h - .26, .015, .457, '#3e4850', steel, 'f');
  if (m.fine) {
    const stile = '#4d5159';
    for (const x of [u - .913, u + .913]) {
      block(m, f, x - .044, x + .044, ground + .1, ground + 2.25, .444, .497, stile, steel, 'flr');
      block(m, f, x - .034, x + .034, ground + 2.41, h - .26, .456, .497, stile, steel, 'flr');
    }
    block(m, f, u - .869, u + .869, ground + 2.41, h - .26, .457, .479, '#7991a3', steel, 'f');
    block(m, f, a + .27, b - .27, ground + 2.41, ground + 2.461, .456, .536, '#888988', steel, 'ft');
    screen(m, f, a, b, h);
    for (const x of [u - 1.19, u - .19, u + 1.19]) block(m, f, x - .036, x + .036, ground + 2.41, h - .26, .457, .492, '#2c2926', steel, 'f');
    for (let i = 0; i < 11; i++) {
      const x = 1.11 + 2.48 * i;
      block(m, f, x - .057, x + .057, open - .041, open, .55, .69, '#ffd397', warm, 'fu');
    }
  }
  wordmark(m, f, 'RYSE', a + 1.232, h + .01, m.fine ? .4 : .002, .466, light, { spacing: .114, thick: .147, depth: .161, edge: brass });
  paving(m);
}

export function ryseHotel(lib, place) {
  const m = new Mason(lib, place), dark = m.finish('stone-large', stone, .08, .13);
  const [f, right, rear, left] = sides(main);
  entrance(m, dark);
  facade(m, f, dark);
  parapet(m, f, dark);
  sideFace(m, right, dark);
  for (const g of [rear, left]) plain(m, g, 0, g.L, open, crest, dark);
  skyline(m, dark);
  wing(m, dark);
  return m.build('라이즈 호텔');
}
