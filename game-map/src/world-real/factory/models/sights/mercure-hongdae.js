// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 머큐어 앰배서더 서울 홍대. 양화로에서 보이는 아홉 칸에 접힌 날개가 이웃과 한 층씩 어긋난다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, panels, plinth, rect, reveal, roof, soffit, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

// 지도 조각의 바닥. 수치지도와 고층에서 찍은 사진에 왼쪽으로 나온 회색 동이 따로 보인다.
const main = [[0, 0], [25.55, 0], [24.25, -37.5], [.7, -36.35]];
const A = [-2.15, .8], B = [26.05, -.36], C = [24.97, -25.4];
const T = [-2.6, -8.25], S = [-10.37, -7.95], U = [-10.91, -18.45];
const rim = [A, B, C, [24.55, -35.45], [.13, -34.38], [.13, -9.25], [-2.65, -9.25], T];
const wing = [S, T, [-2.65, -9.25], [.13, -9.25], [.13, -19.2], U];
const base = [[-1.95, .69], [26.01, .42], [24.25, -37.5], [.7, -36.35], [.13, -19.2],
  U, S, T];
export const footprint = [main];

const floor = .14, shops = 15.81, edge = 21.14, sill = 22.05, crown = 72.6;
const step = (65.87 - sill) / 13;
const ivory = '#e7e4dd', slate = '#424244', white = '#fbefd7', black = '#202631';
const light = { rough: .4, metal: .32, glow: 1.35 };
const tints = ['#57738d', '#777d80', '#456482', '#69849b'];
const neon = { glow: 1.43, rough: .25, metal: .18 };

// 한 칸 안에서 꺾이는 두 유리면과 그 아래의 어두운 띠.
function foldedGlass(m, f, a, b, stone) {
  const mid = (a + b) / 2;
  for (const [x, z, u, w] of [[a, -1.82, mid, -1.227], [mid, -1.227, b, -1.82]]) {
    const pt = (x, z) => [f.ox + f.tx * x + f.nx * z, f.oz + f.tz * x + f.nz * z];
    const g = wall(pt(x, z), pt(u, w));
    glazed(m, g, 0, g.L, sill, 65.87, { rows: 13, cols: 2, spandrel: .91, frame: '#23252a',
      line: .077, seed: 71 + a, tones: tints, dark: ['#3f4146', '#47474a'], room: 2 });
    if (m.fine) {
      for (let j = 0; j < 13; j++) {
        const y = sill + step * j;
        m.slab(g, .089, g.L - .089, y, y + .88, .011, .164, stone, 'ftu');
      }
    }
  }
}

// 각 면의 바깥 꼭짓점에서 안쪽 접힘선까지 이어진 두 삼각형. 능선은 층 경계에서 끊기지 않는다.
function blade(m, f, i, u, marble, back) {
  const start = sill + step, end = start + 13 * step;
  const lo = i === 0, hi = i === 9;
  const left = lo ? 0 : u - .367, right = hi ? f.L : u + .367;
  const rock = m.finish('metal-cassette', '#cbc9c4', .16, .21);
  // 오른쪽 끝은 꺾인 날개에 옆벽이 맞닿는다. 바깥쪽 면은 옆벽 한 장으로 닫는다.
  const column = (low, high) => m.slab(f, left, right, low, high, -1.97, -.109, marble, hi ? 'fl' : 'flr');
  if (!m.fine) {
    column(sill, crown);
    for (let j = 1 - i % 2; j < 12; j += 2) {
      const y = start + j * step;
      for (const side of [-1, 1]) {
        if (side < 0 ? lo : hi) continue;
        const x = u + side * .356, v = u + side * 1.283;
        m.sheet(f, [[x, y, -.107], [v, y + step, -.485], [x, y + 2 * step, -.107]], side < 0 ? marble : rock);
      }
    }
    return;
  }
  // 길에서 올려다보면 바깥쪽 날개 둘은 둘레 틀 안쪽으로만 뻗는다.
  column(sill, start);
  column(end, crown);
  function corners(row, side) {
    const outer = side < 0 ? lo : hi;
    const swell = row !== 0 && row !== 13 && row % 2 === i % 2;
    const w = outer ? .34 : swell ? 1.36 : .367;
    const v = outer ? (side < 0 ? 0 : f.L) : u + side * w;
    const y = start + step * row;
    return [[u, y, -.063], [v, y, !outer && swell ? -.623 : -.109], [v, y, -1.955]];
  }
  for (let j = 0; j < 13; j++) for (const side of [-1, 1]) {
    const [a, b, c] = corners(j, side), [p, q, r] = corners(j + 1, side);
    const outward = [side, 0, .01];
    m.sheet(f, [a, b, q], side < 0 ? marble : rock);
    m.sheet(f, [a, q, p], side < 0 ? marble : rock);
    if (!hi || side < 0) m.sheet(f, [b, c, r, q], back, outward);
    if (side < 0 && !lo) {
      const band = v => [v[0] + .153, v[1], v[2] + .08];
      const strip = v => [v[0] - .05, v[1], v[2] + .044];
      const returnLight = v => [v[0] - .093, v[1], v[2] - .696];
      m.leaf(f, [strip(b), band(b), band(q), strip(q)], '#ffce70', neon);
      m.leaf(f, [returnLight(b), strip(b), strip(q), returnLight(q)], '#c88b46', light);
      m.leaf(f, [band(b), [b[0] + .226, b[1], b[2] + .051],
        [q[0] + .226, q[1], q[2] + .051], band(q)], '#ffedbe', neon);
    }
  }
}

function face(m, f, marble) {
  const a = .355, b = f.L - a, pitch = (b - a) / 9;
  const dark = m.finish('panel', '#3c3939');
  m.slab(f, 0, f.L, edge, sill, -2.21, 0, marble, 'flrtu');
  m.slab(f, 0, f.L, crown, 74, -2.21, 0, marble, 'f');
  for (let i = 0; i < 9; i++) {
    const x = a + pitch * i;
    foldedGlass(m, f, x, x + pitch, dark);
  }
  glazed(m, f, a, b, 65.87, crown, { plane: -1.82, rows: 2, cols: 36, spandrel: 1.14,
    line: .082, tones: ['#4b76a3', '#668cb2', '#4875a0'], dark: ['#2f3236'], frame: '#181e28' });
  for (let i = 0; i <= 9; i++) blade(m, f, i, a + i * pitch, marble, dark);
  for (const [x, y] of [[0, .25], [f.L - .25, f.L]]) m.slab(f, x, y, sill, crown, -.109, .001, marble, x === 0 ? 'fr' : 'fl');
}

// 한글은 한 글자씩 세우고 Mercure와 HOTEL만 오른쪽으로 돌려 단다.
function vertical(m, f, u, y, color) {
  if (!m.fine) {
    for (const [a, b] of [[0, 9.47], [10.14, 16.47], [17.34, 22.98]]) {
      block(m, f, u - .33, u + .33, y - b, y - a, 0, .061, color, light, 'f');
    }
    return;
  }
  const rotated = {
    fine: true, parts: m.parts, place: p => m.place(p),
    on: (face, along, up, out) => m.on(face, u + up, y - along, out),
  };
  wordmark(rotated, f, 'Mercure', 4.77, -.811, .02, 1.67, color,
    { stretch: 1.1, spacing: .145, thick: .146, depth: .18, edge: '#995897', finish: neon });
  for (const [j, letter] of [...'앰배서더'].entries()) {
    wordmark(m, f, letter, u, y - 11.54 - 1.87 * j, .02, 1.46, '#fbf8f8',
      { depth: .19, thick: .132, edge: '#ac779d', finish: neon });
  }
  wordmark(rotated, f, 'HOTEL', 20.83, -.646, .02, 1.35, color,
    { spacing: .175, thick: .136, depth: .15, edge: '#91569e', finish: neon });
}

function stair(m, f, rock) {
  const a = 1.02, b = f.L - .12, mid = 5.31, far = 6.68;
  const start = 22.17, pitch = 3.171, end = start + 14 * pitch;
  plain(m, f, 0, f.L, shops, start, rock);
  plain(m, f, 0, f.L, end, 68.7, rock);
  plain(m, f, 0, a, start, end, rock);
  plain(m, f, b, f.L, start, end, rock);
  for (let i = 0; i < 14; i++) {
    const y = start + pitch * i, top = y + pitch, lintel = top - .964;
    plain(m, f, a, b, lintel, top, rock);
    if (!m.fine) {
      plain(m, f, a, mid, y, lintel, rock);
      plain(m, f, far, b, y, lintel, rock);
      block(m, f, mid, far, y, lintel, -.08, 0, '#232531', steel, 'f');
      continue;
    }
    plain(m, f, a, mid, y, lintel, rock, -.364);
    plain(m, f, far, b, y, lintel, rock, -.364);
    block(m, f, mid, far, y, lintel, -.513, -.507, '#25222a', steel, 'f');
    if (m.fine) {
      reveal(m, f, a, b, y, lintel, -.364, 0, rock);
      reveal(m, f, mid, far, y, lintel, -.513, -.364, rock, 'lr');
      block(m, f, mid + .072, far - .072, y + .071, lintel - .069, -.511, -.482, '#262d35', steel, 'f');
    }
  }
  // 마지막 직사각은 위에서 찍은 사진에서 맨 아래 창과 띄어져 있다.
  if (m.fine) {
    glazed(m, f, 5.06, 6.91, 20.15, 21.28, { rows: 1, cols: 5, line: .105, spandrel: 0,
      plane: .036, tones: ['#322e2d'], frame: '#534b48' });
    joints(m, f, shops, start, 5, 9, '#3a3535');
  }
}

function sideWall(m, f, marble) {
  // 오른쪽 이웃 건물 위로 드러난 창만 지붕부터 세면 열한 개다.
  const a = 12.68, b = 14.42, top = 70.98, pitch = 3.348, low = top - 11 * pitch;
  plain(m, f, 0, f.L, edge, low, marble);
  plain(m, f, 0, f.L, top, 74, marble);
  plain(m, f, 0, a, low, top, marble);
  plain(m, f, b, f.L, low, top, marble);
  for (let j = 0; j < 11; j++) {
    const y = low + pitch * j;
    plain(m, f, a, b, y, y + .913, marble);
    const d = m.fine ? -.327 : 0;
    if (m.fine) reveal(m, f, a, b, y + .913, y + pitch, d, 0, marble);
    glazed(m, f, a, b, y + .913, y + pitch, { plane: d, rows: 1, cols: 1, line: .139, spandrel: 0, tones: tints, frame: black });
  }
  vertical(m, f, 5.32, 71.28, '#bd84cf');
}

function tower(m, marble, dark) {
  const [f, right, tail, rear, west, nook, turn, left] = sides(rim);
  face(m, f, marble);
  sideWall(m, right, marble);
  for (const g of [tail, rear, west, nook, turn]) plain(m, g, 0, g.L, edge, crown, dark);
  plain(m, left, 0, left.L, edge, 74, marble);
  joints(m, left, edge, 74, 35, 5, '#aca7a6', { line: .029 });
  vertical(m, left, 4.57, 70.21, '#c093d2');
  const [step, ...rest] = sides(wing);
  stair(m, step, dark);
  for (const g of rest) plain(m, g, 0, g.L, shops, 68.7, dark);
  roof(m, wing, 68.03, 68.7, dark, dark, .281);
}

function plant(m, stone) {
  const y = 72.7;
  soffit(m, rim, 72.6, stone);
  for (const f of sides(rim).slice(2, -1)) plain(m, f, 0, f.L, 72.6, 74, stone);
  roof(m, rim, y, 74, stone, m.finish('concrete', '#797672'), .46);
  plinth(m, rect(1.14, 16, -29.45, -9.6), y, y + 2.55, stone);
  panels(m, 17.25, 25.05, -16.6, -6.9, y + .13, 4, 7, '#344955', '#767d7f', .055, .13);
  coolers(m, 3.15, 7.45, -28.55, -10.45, y + 2.6, 1.3, 5);
  coolers(m, 9, 13.8, -24.1, -17.2, y + 2.6, 1.3, 2);
  for (let i = 0; i < 4; i++) {
    const x = 5 + 5.15 * i;
    crate(m, x, x + 3.6, y, y + 1, -4.5, -1, '#d2d2ca', undefined, '#454746');
  }
  for (const z of [-34.35, -27.75]) deck(m, front, 15.6, 23.6, y + .06, z, z + 5.9, '#545b43');
}

const shopGlass = ['#4a4b52', '#5a666e', '#50565e', '#526578'];
const lobbyGlass = {
  tones: ['#647785', '#657985', '#607484', '#637583'],
  finish: { rough: .105, metal: .24, glow: -.79 },
};
function shop(m, f, cols) {
  const start = [floor, 5.47, 10.87, shops];
  for (let j = 0; j < 3; j++) {
    const y = start[j], top = start[j + 1];
    const line = j === 1 ? .073 : .091;
    for (let k = 0; k < 2; k++) {
      const h = j ? y + 3.23 : 3.5;
      glazed(m, f, 0, f.L, k ? h : y, k ? top - .844 : h, {
        cols, rows: 1, spandrel: 0, line, seed: 139 + k * 3 + j,
        ...((k && j) || j === 2 ? lobbyGlass : { tones: shopGlass }), frame: '#2f3034',
      });
    }
    block(m, f, 0, f.L, top - .844, top, -.017, .046, '#313540', steel, 'f');
    if (m.fine) for (let i = 1; i < cols; i++) {
      const x = i * f.L / cols;
      block(m, f, x - .061, x + .061, y, top, .003, .139, '#312d2f', steel, 'flr');
    }
  }
}

function lounge(m, f, d, dark) {
  const line = [0, .968, 8.41, 10.07, 17.76, 19.31, 26.99, f.L];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    if (i % 2) {
      glazed(m, f, a, b, shops, edge, { cols: 5, rows: 2, line: .125, spandrel: 0, frame: black, ...lobbyGlass, plane: d });
      if (m.fine) block(m, f, a, b, edge - .131, edge, d + .02, d + .18, '#ffdf9a', neon, 'fu');
    } else {
      m.slab(f, a, b, shops, edge, d, d + .23, dark, 'flr');
    }
  }
  const sign = m.fine ? d + .043 : d + .01;
  wordmark(m, f, 'Mercure', 21.674, 19.349, sign, .883, '#fffefd', { spacing: .126, stretch: 1.05, thick: .147, depth: .14, finish: neon });
  wordmark(m, f, '앰배서더', 25.49, 19.411, sign, .553, white, { spacing: .154, thick: .129, depth: .134, finish: neon });
  block(m, f, 0, f.L, shops, shops + .11, -.23, 0, '#4f4a47', steel, 'ft');
  if (m.fine) {
    glazed(m, f, 0, f.L, shops + .11, shops + 1.21, { rows: 1, cols: 17,
      tones: ['#364049', '#43494c'], frame: '#181d22', line: .078, spandrel: 0 });
    block(m, f, 0, f.L, shops + 1.19, shops + 1.26, -.13, .057, '#2d3038', steel, 'ftu');
  }
}

function podium(m, dark) {
  const [f, right, rear, left, turn, flank, step, up] = sides(base);
  for (const face of [f, up, step]) {
    plain(m, face, 0, face.L, -1.1, floor, dark);
    shop(m, face, face === f ? 17 : 5);
  }
  for (const side of [right, rear, left, turn, flank]) plain(m, side, 0, side.L, -1.1, shops, dark);
  surface(m, base, shops, dark);
  doors(m, f, f.L * 7 / 17, floor, .115, 3.18, 3.28, { frame: black, trim: '#6b5b46', handles: true, lip: .28 });
  doors(m, f, f.L * 14 / 17, floor, .152, 3.17, 3.28, { frame: slate, trim: black, lip: .25 });
  if (m.fine) {
    for (const k of [7, 14]) {
      const u = f.L * k / 17;
      m.slab(f, u - 1.734, u + 1.734, 3.41, 3.615, .035, .746, dark, 'flrtu');
      block(m, f, u - 1.613, u + 1.613, 3.394, 3.412, .44, .648, '#ffe3ac', light, 'fu');
      m.slab(f, u - 1.756, u + 1.756, -.77, floor, 0, .84, dark, 'flrt');
    }
  }
  const [v, ...walls] = sides(rim);
  const d = -1.645;
  lounge(m, v, d, dark);
  for (const g of walls) plain(m, g, 0, g.L, shops, edge, dark);
  for (const x of [0, v.L]) m.slab(v, x, x, shops, edge, d + .225, 0, dark, x ? 'l' : 'r');
}

export function mercureHongdae(lib, place) {
  const m = new Mason(lib, place), dark = m.finish('stone-large', '#4f4b4e', .2, .26);
  const pale = m.finish('metal-cassette', ivory, .17, .22);
  podium(m, dark);
  tower(m, pale, dark);
  plant(m, pale);
  return m.build('머큐어 앰배서더 서울 홍대');
}
