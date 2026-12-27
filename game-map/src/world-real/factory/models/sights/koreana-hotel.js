// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 정면은 세종대로다. 왼쪽이 시청, 오른쪽이 광화문이다.
import { Mason } from '../mason.js';
import { crate } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, plain, shopfront, sides, steel } from './parts-hotel.js';
import { coolers, drum, joints, pad, panels, plinth, rect, reveal, roof, surface } from './parts-hotel4.js';

const tower = rect(0, 61, -19.6, 0);
const rear = [[-.3, -19.6], [32.45, -19.6], [32.15, -29.55], [17.1, -29.45], [17, -31.25], [0, -30.8], [-.55, -28.9]];
const north = [[33, -20], [60.4, -20.9], [50.7, -26.4], [39.2, -30], [32.85, -30]];
export const footprint = [tower, rear, north];

function plant(m, stone) {
  // 옥상 북쪽의 흰 원은 긴 녹색 판에서 북쪽으로 치우쳐 있다.
  const y = 82.85, green = m.finish('concrete', '#427665', .18, .23);
  roof(m, tower, y, 84, stone, null, .55);
  const south = rect(.6, 13.3, -18.9, -.65);
  surface(m, rect(.55, 60.45, -19.05, -.55), y, m.finish('concrete', '#937f67', .34, .3), [south]);
  m.floor(south, y, green);
  const cover = [[13.3, -1.65], [22.15, -1.65], [22.15, -18.8], [6.25, -18.8], [6.25, -12.8], [13.3, -12.8]];
  plinth(m, cover, y, y + 2.1, m.finish('metal-rib', '#adafa5'), null);
  panels(m, 6.25, 22.15, -18.8, -12.8, y + 2.1, 16, 3, '#d7d4c8');
  panels(m, 13.3, 22.15, -12.8, -1.65, y + 2.1, 9, 5, '#d7d4c8');
  const center = pad(m, 40, -14.2, y + .95, 9.5, { border: false, base: '#417667', inset: true });
  plinth(m, rect(24, 46.2, -19, -9.4), y, y + .95, green, green, [center]);
  coolers(m, 48.75, 52.15, -16.8, -11.85, y, 2.1);
  coolers(m, 6.8, 14.65, -28.5, -21.7, 12.8, 1.7, 2);
  if (!m.fine) return;
  crate(m, .8, 3.55, y, y + 1.9, -15.8, -12.8, '#b4a790');
  crate(m, 23, 26.3, y, y + 1.55, -7.2, -1.35, '#c3b799');
  crate(m, 23, 26.1, y + .96, y + 2.05, -16.6, -12.7, '#dedbd2');
  crate(m, 53.5, 55.9, y, y + 1.8, -16.6, -10.7, '#b3a88e');
  for (const z of [-8.4, -4.85]) {
    coolers(m, 35.2, 40.5, z, z + 2.5, y, 1.1, 3);
    coolers(m, 40.95, 44.5, z, z + 2.5, y, 1.35, 2);
  }
  panels(m, 48.15, 52.85, -8.5, -3.8, y + .08, 2, 2, '#696657', '#575749', .055, .08);
  for (let i = 0; i < 4; i++) crate(m, 56 + .7 * i, 56.4 + .7 * i, y, y + .85, -18.45, -1.1, '#8c8678');
}

// 남쪽 홈은 두 줄 간판 바로 아래에서 끝난다.
function southWall(m, f, stone) {
  const a = 8.4, b = 11.2, top = 71.5;
  plain(m, f, 0, a, -1.6, top, stone);
  plain(m, f, b, f.L, -1.6, top, stone);
  reveal(m, f, a, b, -1.6, top, -.55, 0, stone, 'lrt');
  glazed(m, f, a, b, -1.6, top, {
    plane: -.55, cols: 2, rows: 21, tones: ['#3e535e', '#415964'], spandrel: 0,
    frame: '#25303a', line: .085, fin: .18, finWide: .095,
  });
  if (m.fine) {
    for (let i = 1; i < 14; i++) {
      const x = 1.4 * i;
      block(m, f, x - .018, x + .018, i >= 6 && i <= 8 ? top : 0, 83.55, 0, .014, '#92979b', steel, 'f');
    }
    for (let i = 1; i < 24; i++) {
      const y = 84 - 3.42 * i;
      for (const [lo, hi] of y > top ? [[0, f.L]] : [[0, a], [b, f.L]]) {
        block(m, f, lo, hi, y, y + .04, 0, .023, '#adb0ae', steel, 'f');
      }
    }
  }
  plain(m, f, 0, f.L, top, 84, stone);
  if (m.fine) block(m, f, 0, f.L, 83.55, 83.86, 0, .16, '#65696c', steel, 'flrtu');
  const letters = { spacing: .147, stretch: 1.1, thick: .177, edge: '#142136', depth: .38,
    finish: { rough: .35, metal: .57, glow: .34 } };
  wordmark(m, f, 'KOREANA', 9.61, 76.85, .005, 2.08, '#526b91', letters);
  wordmark(m, f, 'HOTEL', 9.61, 73.94, .005, 2.08, '#526b91', letters);
}

// 반사 유리 사이로 가로 이음이 보인다. 최상부의 홈은 유리보다 뒤에 놓는다.
function sejong(m, f, stone) {
  const start = 7.15, end = 54.15, low = 73.68, high = 75.63;
  const mirror = {
    tones: ['#788ca6', '#8196b0', '#8297ae', '#8094af'], dark: ['#697e9d', '#7589a4'],
    frame: '#2f3848', line: .048, room: 3, finish: { rough: .21, metal: .25, glow: -.12 },
  };
  glazed(m, f, 0, 61, 6.38, low, { ...mirror, cols: 60, rows: 20, spandrel: 1.05 });
  if (m.fine) for (let i = 1; i <= 20; i++) {
    const y = 6.38 + (low - 6.38) * i / 20;
    block(m, f, 0, 61, y - .09, y, 0, .115, '#303945', steel, 'frltu');
  }
  glazed(m, f, 0, start, low, high, { ...mirror, cols: 4, rows: 1, spandrel: 0 });
  glazed(m, f, end, 61, low, high, { ...mirror, cols: 4, rows: 1, spandrel: 0 });
  reveal(m, f, start, end, low, high, -.8, 0, stone);
  glazed(m, f, start, end, low, high, { plane: -.8, cols: 36, rows: 1, tones: ['#302e30', '#332b2c'], spandrel: 0 });
  glazed(m, f, 0, 61, high, 84, { ...mirror, cols: 60, rows: 2, spandrel: 0 });
  if (m.fine) for (const u of [start, end]) {
    block(m, f, u - .14, u + .14, high, 84, 0, .22, '#384250', steel, 'flrtu');
  }
  entrance(m, f, stone);
}

// 2층의 유리는 기둥 사이마다 넷이다. 아래층에서는 가운데 두 칸에 회전문이 들어간다.
function entrance(m, f, stone) {
  const foot = -.62, head = 2.18, lintel = 3.42;
  const gray = '#9d9b99', iron = '#363639', trim = '#9c9c97';
  const jamb = m.finish('stone-large', '#bbb9b1', .65, .76);
  plain(m, f, 0, 61, -1.6, foot, stone);
  plain(m, f, 0, 61, 6.16, 6.38, jamb);
  for (let i = 0; i <= 10; i++) {
    const x = 6.1 * i, a = Math.max(0, x - .38), b = Math.min(61, x + .38);
    plain(m, f, a, b, head, 6.16, jamb);
    if (i < 4 || i > 6) plain(m, f, a, b, foot, head, stone);
    else {
      block(m, f, a, b, -1.4, head, -1.64, .44, gray, steel, 'flr');
      if (m.fine) {
        block(m, f, a - .045, b + .045, .015, .16, -.06, .5, '#65625e', steel, 'flrtu');
        block(m, f, a, b, foot, foot + .09, .44, .47, iron);
        block(m, f, x - .048, x + .048, 1.46, 1.71, .44, .47, iron, steel, 'flrtu');
        for (const y of [1.5, 1.67]) block(m, f, x - .016, x + .016, y, y + .018, .47, .64, iron, steel, 'flrtu');
        block(m, f, x - .014, x + .014, 1.29, 1.89, .62, .65, iron, steel, 'flrtu');
        m.parts.ball([.237, .237, .237], m.matrix([x, 1.96, .635]), '#fff5de', { rough: .53, glow: 1.32 });
      }
    }
  }
  for (let j = 0; j < 10; j++) {
    const a = j * 6.1 + .38, b = (j + 1) * 6.1 - .38;
    const lobby = j === 4 || j === 5, back = lobby ? -1.64 : -.27;
    reveal(m, f, a, b, head, 6.16, -.36, 0, jamb, 'lrt');
    m.slab(f, a, b, head, head, -.36, lobby ? 0 : -.27, jamb, 't');
    glazed(m, f, a, b, head, 6.16, {
      cols: 4, rows: 1, plane: -.36, frame: '#493930', line: .104,
      tones: ['#aba9af', '#b7afa9', '#a6a9b4'], spandrel: 0, seed: j + 28,
    });
    // 금속 덮개가 상점의 천장을 가리는 칸에서는 그 안쪽 돌의 밑면을 빼 둔다.
    const edges = lobby ? 'tu' : j === 3 ? 'ltu' : j === 6 ? (m.fine ? 'ru' : 'rtu') : 'lru';
    reveal(m, f, a, b, foot, head, back, 0, stone, edges);
    shopfront(m, f, a, b, foot, head, { plane: back, bar: 2, seed: j, bay: 1.36,
      tones: lobby ? ['#252023', '#272124', '#292327'] : undefined });
    if (lobby && m.fine) {
      const line = '#d4cebc';
      for (let k = 0; k < 4; k++) {
        const x = a + (b - a) * (k + .5) / 4;
        if (k % 3 === 1) continue;
        for (let j = -6; j <= 6; j++) {
          const u = x + .088 * j;
          block(m, f, u, u + .036, 3.47, 6.031, -.346, -.32, line, { rough: .68 }, 'f');
        }
      }
      // 머리 위의 따뜻한 빛과 유리에 비친 가는 세로선.
      block(m, f, a + .053, b - .053, 1.644, 1.717, -1.62, -1.541, '#ffda96', { glow: 1.12 }, 'fu');
      for (const u of [a + .245, a + .405, b - .406, b - .26]) {
        block(m, f, u - .021, u + .021, .57, 1.508, -1.62, -1.579, '#b68660', { glow: .57 }, 'f');
      }
      for (const sign of [-1, 1]) {
        const c = (a + b) / 2 + (j === 4 ? -.25 : .25);
        const point = y => m.place(m.on(f, c + sign * .702, y, .98));
        m.parts.bar(point(foot + .026), point(1.635), .017, '#999990', { sides: 5, ...steel });
      }
    }
    if (lobby) m.slab(f, a, b, -1.4, foot, 0, 1.48, stone, 'flrt');
    if (lobby) drum(m, f, (a + b) / 2 + (j === 4 ? -.25 : .25), foot, -.16, 1.327, head - foot - .018, {
      color: '#62656b', glass: '#505259', opening: .569, crown: .52,
    });
    else if (j === 3) {
      const mid = (a + b) / 2;
      block(m, f, a - .3, 24.38, head, 3.47, 0, 1.18, '#3c3c41', steel, 'flrtu');
      block(m, f, a - .3, 24.38, head - .16, head, 0, 1.18, '#c9c0ae', steel, 'flru');
      if (m.fine) {
        for (const [l, r] of [[a + .18, mid - 1.82], [mid - .82, b - .18]]) {
          block(m, f, l, r, 2.57, 2.94, 1.18, 1.31, '#83b42d', { glow: .72 }, 'flrtu');
        }
        wordmark(m, f, 'CU', mid - 1.32, 2.56, 1.181, .408, '#f9f5e6',
          { spacing: .13, thick: .195, depth: .13, stretch: 1.1, edge: '#755795' });
        for (let k = 0; k < 4; k++) {
          const x = a + .55 + k * 1.4;
          block(m, f, x - .06, x + .06, head - .185, head - .16, .7, .82, '#fff4d9', { glow: 1.33 }, 'u');
        }
      }
    } else if (j === 6) {
      block(m, f, 37.15, b + .33, head, 3.41, 0, 1.11, '#883f2f', steel, 'flrtu');
      if (m.fine) block(m, f, a, b, head - .36, head, -.27, .4, '#492c21', steel, 'flru');
    } else block(m, f, a, b, head - .31, head, -.27, .06, iron, steel, 'flrtu');
  }
  if (m.fine) for (const x of [29.32, 34.41]) {
    const white = '#edeae1', y = 1.15;
    block(m, f, x - .606, x + .606, foot + .08, .56, -1.625, -1.58, '#53403b', steel, 'flrtu');
    const outline = [[-.14, .87], [.14, .87]];
    for (let i = 0; i <= 10; i++) outline.push([.14 * Math.cos(Math.PI * i / 10), y + .14 * Math.sin(Math.PI * i / 10)]);
    outline.push(outline[0]);
    for (let i = 1; i < outline.length; i++) {
      const point = j => m.place([x + outline[j][0], outline[j][1], -1.602]);
      m.parts.bar(point(i - 1), point(i), .0065, white, { sides: 4, ...steel });
    }
    wordmark(m, f, 'K', x, .999, -1.622, .18, white, { thick: .163, stretch: .93, depth: .015 });
    block(m, f, x - .068, x + .068, .92, .938, -1.623, -1.615, white, steel, 'f');
  }
  // 차양 아래의 밝은 띠와 위에 돌출된 금속 턱은 높이가 다르다.
  block(m, f, 24.38, 37.15, head, lintel, 0, 1.78, gray, steel, 'flrtu');
  block(m, f, 24.34, 37.2, lintel, lintel + .09, 0, 1.91, iron, steel, 'flrtu');
  if (m.fine) {
    block(m, f, 24.39, 37.13, head + .02, head + .18, 1.78, 1.85, '#eeeae3', steel, 'flrtu');
    wordmark(m, f, 'HOTEL KOREANA', 30.96, 2.237, 1.851, .084, '#534944',
      { spacing: .16, thick: .115, depth: .009, stretch: .729, finish: steel });
    for (let i = 0; i < 25; i++) {
      const x = 24.5 + .5 * i;
      block(m, f, x - .047, x + .047, head - .026, head, 1.42, 1.5, '#ffe9be', { glow: 1.2 }, 'u');
    }
    block(m, f, 30.245, 30.755, .57, 1.05, .44, .485, trim, steel, 'flrtu');
    block(m, f, 30.27, 30.73, .59, 1.03, .485, .49, '#476e9b');
    block(m, f, 30.3, 30.7, .817, .837, .49, .502, '#d3d7dc', steel, 'f');
    block(m, f, 30.456, 30.544, .888, .947, .49, .502, '#e6e0cc', steel, 'f');
    for (let i = 0; i < 4; i++) {
      const x = 30.35 + .1 * i, y = .692;
      const pts = Array.from({ length: 10 }, (_, j) => {
        const r = j % 2 ? .018 : .046, a = j * Math.PI / 5;
        return [x + r * Math.sin(a), y + r * Math.cos(a), .497];
      });
      for (let j = 0; j < 10; j++) {
        const p = [pts[(j + 1) % 10], pts[j], [x, y, .497]].flatMap(p => m.place(m.on(f, ...p)));
        m.parts.flat(p, '#f6f3e4', steel);
      }
    }
  }
  wordmark(m, f, 'HOTEL KOREANA', 30.5, 2.749, 1.783, .447, '#f2efea',
    { spacing: .173, thick: .192, depth: .104, stretch: .624, edge: '#312e2d', far: 0 });
}

// 뒤와 북쪽은 사진에 드러나지 않는다. 남벽 판의 가로세로 간격과 옥상 턱만 돌려 잇는다.
function returnWall(m, f, stone, count) {
  plain(m, f, 0, f.L, -1.6, 84, stone);
  if (!m.fine) return;
  joints(m, f, 0, 83.55, 0, count, '#959692', { line: .052, depth: .006 });
  joints(m, f, 1.95, 84.03, 24, 0, '#a5a5a1', { line: .06, depth: .025 });
  block(m, f, 0, f.L, 83.55, 83.86, 0, .16, '#65696c', steel, 'flrtu');
}

export function koreanaHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#d6d9d9', .42, .44);
  const [east, right, west, south] = sides(tower);
  const green = m.finish('concrete', '#46685a', .48, .44);
  plinth(m, north, -1.6, 7.36, stone, m.finish('concrete', '#4a504c'));
  plinth(m, rear, -1.6, 12.8, stone, green);
  returnWall(m, west, stone, 44);
  southWall(m, south, m.finish('metal-cassette', '#e5e9eb', .17, .16));
  sejong(m, east, stone);
  returnWall(m, right, stone, 14);
  plant(m, stone);
  return m.build('코리아나 호텔');
}
