// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 양화로 쪽 남동면. 왼쪽 큰길 모서리에서 오른쪽으로 옥상 수영장이 이어진다.
import { front } from '../mason.js';
import { PanelMason } from './parts-hotel4-metal.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, plain, shopfront, sides, steel } from './parts-hotel.js';
import { coolers, doors, panels, plinth, pool, rect, reveal, roof, soffit, surface, wrapBand } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const base = [[.25, -.45], [1.7, 0], [53.45, -.5], [52.6, -25.2], [36.3, -24.75],
  [35.95, -27.1], [4.8, -26.1], [4.85, -24.45], [0, -24.45]];
const tower = [[5.34, -2.31], [51.34, -1.41], [51.79, -15.63], [38.52, -15.89], [38.91, -26.2],
  [11.5, -26.48], [11.5, -22.52], [5.34, -22.52]];
const upper = [[5.34, -2.31], [51.98, -.53], [52.41, -15.75], ...tower.slice(3)];
export const footprint = [base];
const podium = 14.96, wide = 21.64, lounge = 66.2, terrace = 74.43, eaves = 79.54;
const gray = '#535b67', brass = '#ae8c57', metal = '#e3f2ff', dark = '#262b36';
const clear = ['#aec8dc', '#98b5ce', '#859fba', '#a1baca'];
const night = ['#475f76', '#53687c', '#707f8c', '#3a5165'];
const lamp = { rough: .31, metal: .29, glow: -1.2 };
const enamel = { rough: .32, metal: .17 };
const pane = { rough: .14, metal: .25, glow: -.21 };

function topEdge(m, skin) {
  for (const f of sides(upper)) plain(m, f, 0, f.L, eaves, 80, skin);
  for (let i = 0; i < 3; i++) {
    const j = i + 1;
    const quad = [tower[i], tower[j], upper[j], upper[i]].map(([x, z]) => [x, eaves, z]);
    if (i === 0 || i === 2) quad.splice(i === 0 ? 3 : 2, 1);
    m.poly(quad, skin, [0, -1, 0]);
  }
}

function sky(m, trim) {
  const y = terrace - .32, service = 78.65, concrete = m.finish('concrete', '#686c6b');
  // 20층은 하늘이 열린 수영장이다. 뒤쪽 설비만 높은 지붕 위에 놓인다.
  roof(m, upper, eaves, 80, trim, null, .4);
  roof(m, tower, y, terrace, trim, concrete, .22);
  plinth(m, rect(12, 37.65, -24.5, -10.2), y, service + 1.4, trim, concrete);
  coolers(m, 12, 35.9, -23.95, -18.65, service + 1.42, 1.75, 7);
  coolers(m, 16, 36.65, -17.2, -12.05, service + 1.42, 1.6, 7);
  panels(m, 10.7, 17.4, -9.75, -6.85, y + .09, 6, 3, '#49565d', '#777e7d', .055, .09);
  deck(m, front, 18.15, 27.6, y + .07, -9.8, -6.6, '#525c45');
  const timber = m.finish('wood', '#ae9e82');
  m.box(8.4, 28.4, y, y + .15, -6.45, -2.63, timber);
  m.box(28.4, 51.18, y, y + .15, -9.8, -1.75, timber);
  pool(m, 30.42, 46.18, -8.6, -1.84, y + .15, '#459596', '#c7c5b6');
  if (m.fine) for (let i = 0; i < 6; i++) {
    const x = 39.8 + i * 2.1;
    crate(m, x, x + 1.8, y, y + 1.2, -14.75, -10.35, '#888e8f');
  }
}

// 한 층 높이의 사각 테가 두 칸마다 교대로 튀어나온다. 테 네 면을 비스듬히 맞댄다.
function windowBay(m, f, a, b, low, high, darkSide, i, j) {
  const flip = Boolean((i + j) % 2), west = !flip;
  const left = a + (west ? .62 : .29), right = b - (west ? .26 : .6);
  const y0 = low + .48, y1 = high - .36;
  const quad = (p, q, r, t, color, finish = enamel) => m.leaf(f, [p, q, r, t], color, finish);
  const base = flip ? '#91a4b7' : '#98adc1', surface = darkSide ? '#bccede' : '#e8f6ff';
  const out = [[a, low, .12], [b, low, .12], [b, high, .12], [a, high, .12]];
  const accent = darkSide ? .29 : .425;
  const rim = [[left, y0, west ? accent : .065], [right, y0, flip ? accent : .065],
    [right, y1, flip ? accent : .065], [left, y1, west ? accent : .065]];
  for (let k = 0; k < 4; k++) {
    const next = (k + 1) % 4;
    const color = k === 0 ? surface : k === 2 ? '#687b8d' : (k === 1) === flip ? surface : base;
    quad(out[k], out[next], rim[next], rim[k], color);
    const back = n => [rim[n][0], rim[n][1], -.09];
    const p = [rim[k], rim[next], back(next), back(k)].map(v => m.place(m.on(f, ...v)));
    m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(index => p[index]), '#556574', steel);
  }
  block(m, f, left, right, y0, y1, -.12, -.09, dark, steel, 'f');
  const split = left + (right - left) * (west ? .66 : .34);
  const state = (i * 7 + j * 11 + (i * j) % 7) % 17;
  for (const [l, r, draw] of [[left + .066, split - .04, west], [split + .04, right - .066, flip]]) {
    const tone = (draw && state % 3 ? clear : night)[(state + (draw ? 0 : 1)) % 4];
    const glow = state % 3 === 1 ? -.63 : -.15;
    block(m, f, l, r, y0 + .06, y1 - .06, -.09, -.068, tone, { ...pane, glow }, 'f');
  }
}

function frame(m, f, u, n, side, trim) {
  const bay = (f.L - u) / n, step = (lounge - wide) / 13;
  if (u > 0) plain(m, f, 0, u, podium, eaves, trim);
  if (m.fine) {
    // 서쪽은 짙은 벽과 유리 여섯 칸, 양화로는 열두 칸이다.
    for (let j = 0; j < 13; j++) {
      const low = wide + step * j, high = low + step;
      for (let i = 0; i < n; i++) {
        windowBay(m, f, u + bay * i, u + bay * (i + 1), low, high, side, i, j);
      }
    }
    reveal(m, f, u, f.L, wide, lounge, 0, .12, trim);
  } else {
    glazed(m, f, u, f.L, wide, lounge, { rows: 13, spandrel: .84, tones: night, frame: metal });
  }
  // 챙이 긴 네 줄은 저층부터 식당 유리벽까지 이어진다.
  const outer = side ? 1 : n - 3;
  for (let i = outer; i <= (side ? 1 : n); i++) {
    const x = u + i * bay;
    block(m, f, x - .245, x + .195, wide, lounge, .042, .431, side ? gray : metal, enamel, m.fine ? 'flr' : 'f');
  }
  if (m.fine) {
    for (let j = 0; j <= 13; j++) {
      const y = wide + step * j;
      const w = .086;
      block(m, f, u, f.L, y - .158, y + .058, w, .571, side ? '#617484' : metal, enamel, 'ftu');
    }
  }
  for (const [low, high, rows, tones] of [[podium, wide, 2, night], [lounge, terrace, 2, clear]]) {
    glazed(m, f, u, f.L, low, high, { cols: n * 2, rows, frame: '#39404c', spandrel: .41, tones, seed: 82 });
    for (let i = 0; i <= n; i++) {
      const x = u + i * bay, a = Math.max(u, x - .39), b = Math.min(f.L, x + .39);
      block(m, f, a, b, low, high === terrace ? eaves : high, 0, .39, side ? '#a0b1c2' : metal, enamel, 'flr');
      if (high === terrace && i) {
        const l = b - .176;
        block(m, f, l, b - .028, terrace, eaves, .39, .459, '#ecf5fa', lamp, 'f');
      }
    }
  }
  if (!side) {
    if (m.fine) for (const y of [73.73, 74.89]) {
      block(m, f, 4.04, 19.54, y, y + .094, .34, .4, '#574a2e', steel, 'flrtu');
    }
    wordmark(m, f, 'L7 HOTELS', 11.73, 73.46, m.fine ? .403 : .384, 1.91, '#ffda29', {
      thick: .164, stretch: 1.02, spacing: .144, depth: .195, edge: '#c48518',
      finish: { rough: .32, metal: .15, glow: 1.35 },
    });
  } else {
    const from = u + .88;
    // 도로에서만 보이는 캠페인 이미지는 쓰지 않고 광고판의 크기와 테를 남긴다.
    block(m, f, from - .39, 15.92, 21.75, 42.58, .045, .85, '#4d555f', steel, 'flrtu');
    block(m, f, from - .22, 15.73, 21.98, 42.35, .85, .883, '#404d58', pane, 'f');
    if (m.fine) for (const y of [21.85, 42.43]) {
      for (let i = 0; i < 6; i++) {
        const x = from + .6 + i * 2.1;
        block(m, f, x - .17, x + .17, y - .061, y + .061, .85, .93, '#e6edf0', lamp, 'ftu');
      }
    }
  }
}

function retail(m, trim) {
  const faces = sides(base), f = faces[1], side = faces.at(-1);
  const ink = m.finish('metal-cassette', '#31383c');
  const stone = m.panel('#eff8ff', .31, .11);
  const sill = .23, lights = '#eef5f9';
  const glass = ['#8298a5', '#7d949f', '#8499a4', '#8097a3'];
  const white = '#eef8ff';
  for (const i of [0, 1, faces.length - 1]) {
    const g = faces[i], cols = [1, 26][i] ?? 12;
    plain(m, g, 0, g.L, -.95, sill, ink);
    // 흰 창살 뒤로 유리, 보, 진열창을 물려 층 경계에 깊이를 준다.
    for (const [lo, hi] of [[4.11, 9.04], [9.04, 13.96]]) {
      glazed(m, g, 0, g.L, lo, hi, { cols, rows: 1, spandrel: 0, plane: -.32, line: .052,
        frame: white, tones: lo < 5 ? glass : ['#546a79', '#586c77', '#536674'],
        finish: { rough: .1, metal: .27, glow: -.69 }, seed: 81 });
    }
    if (m.fine) for (let k = 0; k <= cols; k++) {
      const u = g.L * k / cols;
      block(m, g, Math.max(0, u - .035), Math.min(g.L, u + .035), 4.11, 13.96, -.32, .043, white, enamel, k === 0 ? 'fr' : k === cols ? 'fl' : 'flr');
    }
    plain(m, g, 0, g.L, 13.96, podium, stone);
    if (g !== f) shopfront(m, g, 0, g.L, sill, 4.11, { bay: 2, tones: glass, frame: white, plane: 0 });
  }
  for (const g of faces.slice(2, -1)) plain(m, g, 0, g.L, -.95, podium, trim);
  for (const [lo, hi] of [[4.11, 5.46], [9.04, 9.86]]) {
    wrapBand(m, [side, faces[0], f], lo, hi, .021, stone);
  }
  wrapBand(m, [side, faces[0], f], 13.94, 14.18, m.fine ? .17 : .054, stone);
  wrapBand(m, [side, faces[0], f], 14.78, podium, m.fine ? .29 : .066, stone);
  surface(m, base, podium, trim);
  soffit(m, tower, podium + .019, trim);
  const shops = [[0, 5.48], [5.48, 21.47], [27.23, 37.67], [37.67, f.L]];
  for (const [a, b] of shops) {
    shopfront(m, f, a, b, sill, 4.11, { bay: 1.85, tones: glass, frame: white, plane: 0 });
  }
  for (const [a, b] of [[0, 5.48], [21.47, 27.23]]) {
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? a : b - .43;
      m.slab(f, x, x + .43, a ? sill : -.54, a ? 4.11 : 3.44, -.06, .48, stone, 'flrt');
    }
  }
  // 왼쪽 모서리에는 작은 점포 문, 가운데에는 빛나는 틀이 두 겹으로 둘러진 깊은 입구가 있다.
  m.slab(f, 0, 5.48, 3.44, 4.65, 0, .53, stone, 'flrtu');
  doors(m, f, 2.71, sill, .02, 2.3, 3, { glass, trim: metal, handles: true });
  const a = 21.47, b = 27.23, u = (a + b) / 2;
  reveal(m, f, a, b, sill, 4.11, -2.46, 0, ink);
  shopfront(m, f, a, b, sill, 4.11, { bay: .84, plane: -2.46, tones: glass, frame: white });
  doors(m, f, u, sill, -2.449, 3.42, 3.08, { glass, trim: metal, handles: true });
  for (const x of [a + .23, b - .23]) {
    block(m, f, x - .17, x + .17, sill, 6.23, .478, .77, dark, steel, 'flr');
    block(m, f, x - .084, x + .084, sill, 6.23, .77, .798, lights, lamp, 'f');
  }
  for (const y of [4.11, 6.23]) {
    block(m, f, a, b, y, y + .214, .095, .8, brass, steel, 'flrtu');
    block(m, f, a + .137, b - .137, y + .04, y + .174, .8, .824, lights, lamp, 'f');
  }
  m.slab(f, a, b, -.81, sill, 0, .82, stone, 'flrt');
  if (!m.fine) return;
  // 3층 유리 안쪽은 검은 배경에 흰 상호가 놓인다.
  block(m, f, .37, 5.87, 12.2, 13.08, -.32, .078, '#313943', steel, 'flrtu');
  block(m, f, 40.88, 47.58, 12.31, 13.25, -.32, .078, '#35414b', steel, 'flrtu');
  wordmark(m, f, 'ACTIVE ARENA', 3.12, 12.41, .078, .397, '#e9e8de', { spacing: .113, thick: .124, depth: .043 });
  block(m, f, a, b, 6.61, 8.68, .087, .184, '#cdc9bd', steel, 'flrt');
  wordmark(m, f, 'HIT', u - 1.42, 7.19, .199, .805, '#b2282f', { spacing: .213, thick: .148 });
  wordmark(m, f, 'VR', u + 1.42, 7.19, .199, .805, '#bb3031', { spacing: .213, thick: .148 });
  const point = d => m.place(m.on(f, u, 7.6, d));
  m.parts.bar(point(.18), point(.266), .61, '#922631', { sides: 16, ...steel });
  wordmark(m, f, 'L7 HOTELS', 44.23, 12.49, .078, .581, '#e9e8de', { spacing: .15, thick: .125 });
  for (const [x, y] of [[2, 10.24], [27.6, 10.18], [42.4, 10.31]]) {
    block(m, f, x, x + 6.42, y, y + .087, .07, .154, '#676c6d', steel, 'ft');
  }
}

export function l7Hongdae(lib, place) {
  const m = new PanelMason(lib, place);
  const trim = m.finish('metal-cassette', '#46494d', .22, .25);
  retail(m, trim);
  const walls = sides(tower);
  frame(m, walls[0], 0, 12, false, trim);
  frame(m, walls.at(-1), 2.77, 6, true, trim);
  for (const f of walls.slice(1, -1)) plain(m, f, 0, f.L, podium, eaves, trim);
  topEdge(m, trim);
  sky(m, trim);
  return m.build('L7 홍대');
}
