// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 효령로를 바라보는 짧은 벽과 대지 안으로 들어가며 조금 넓어지는 양 측면.
import { Mason } from '../mason.js';
import { roomGlow } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, reveal, roof, soffit } from './parts-hotel4.js';

const main = [[0, -1.2], [2.15, -1.55], [2.1, 0], [23.2, 0], [24.25, -30.55], [3.8, -32.3], [3.75, -31.3], [1.2, -31.4]];
export const footprint = [main];

const cap = 94.95, floor = 18.393, first = 20.38, step = 3.464;
const tower = [[.328, -.1], [23.2, 0], [23.53, -9.584], [23.78, -16.67], [24.25, -31.426],
  [3.8, -32.3], [3.75, -31.3], [1.2, -31.4]];
const entry = [...main.slice(0, 4), [23.99, -23.62], ...main.slice(4)];
const glass = ['#8093ad', '#91a2b4', '#546780', '#283d53', '#748999'], metal = '#171d29';
const sky = { rough: .159, metal: .255, glow: -.32 };
const silver = '#898e95', line = '#262c39', shadow = '#192434';

// 정면. 창 한 칸마다 세로살 안에 곧은 반사 유리를 넣고 차양 끝만 층마다 끊는다.
function curtain(m, f) {
  const L = f.L, a = .703, col = (L - a * 2) / 6;
  block(m, f, 0, L, floor, cap, -.192, .001, '#212832', steel, 'f');
  if (!m.fine) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 21; j++) {
      const x = a + i * col, y = first + j * step;
      block(m, f, x + .472, x + col - .425, y, y + 2.743, 0, .052, glass[(i + j) % 3], sky, 'f');
    }
    return;
  }
  for (const x of [0, L - a]) block(m, f, x, x + a, floor, cap, 0, .419, metal, steel, 'flrt');
  for (let i = 0; i < 6; i++) {
    const u = a + i * col, v = u + col, mid = u + col * .535;
    block(m, f, u, u + .518, floor, cap - .781, .001, .268, '#303744', steel, 'flr');
    block(m, f, v - .691, v, floor, cap - .781, .001, .263, '#171f2d', steel, 'flr');
    block(m, f, mid - .049, mid + .049, floor, cap - .544, .001, .201, '#313949', steel, 'flr');
    for (let j = -1; j < 21; j++) {
      const y = j < 0 ? floor : first + step * j, next = first + step * (j + 1);
      const seed = (j * j * 23 + 91 * i + 117 * (i + j) + 981) % 137;
      const finish = { ...sky, glow: roomGlow('glass', seed / 137, -.183) };
      const top = next - .229, bottom = y + .072;
      block(m, f, u + .512, mid - .045, bottom, top, 0, .076, glass[(i + 3) % 5], finish, 'f');
      block(m, f, mid + .037, v - .68, bottom, top, 0, .079, glass[seed % 5], finish, 'f');
      if (j >= 0 && j < 20) {
        const edge = 1.357 + y;
        block(m, f, u + .488, v - .681, bottom + .014, edge, .071, .144, j > 9 ? '#587390' : '#304866', sky, 'f');
        block(m, f, u + .487, v - .68, edge, edge + .067, .045, .186, '#132236', steel, 'f');
      }
    }
  }
  for (let i = 0; i <= 21; i++) {
    const y = first + step * i;
    block(m, f, .684, L - .687, y - .218, y + .032, 0, .424, metal, steel, 'ftu');
    block(m, f, .685, L - .686, y - .022, y + .029, .422, .446, '#6b7380', steel, 'f');
  }
}

function sign(m, f, stone) {
  plain(m, f, 0, f.L, floor, cap, stone);
  for (const [name, y, size, stretch] of [['SHILLA', 92.56, 1.809, .838], ['STAY', 90.282, 1.83, .841]]) {
    wordmark(m, f, name, 4.85, y, .009, size, '#f6f5e9',
      { spacing: .221, stretch, thick: .104, edge: '#75777f', depth: .264, finish: { rough: .3, metal: .42, glow: 1.379 } });
  }
  if (!m.fine) return;
  joints(m, f, first, first + step * 21, 21, 3, line, { line: .045 });
}

function stair(m, f, stone) {
  const left = f.L * .5 - .153;
  if (!m.fine) {
    plain(m, f, 0, f.L, floor, cap, stone);
    for (let i = 0; i < 21; i++) {
      const y = floor + .495 + 3.424 * i;
      block(m, f, left - .746, left + .746, y, y + 2.317, 0, .048, shadow, steel, 'f');
    }
    return;
  }
  grid(m, f, 0, f.L, floor, 90.294, { cols: 1, rows: 21, w: 1.496, h: 2.313, storey: 3.423,
    sill: .495, ends: [0, .306], wall: stone, band: stone, depth: .199, line: .073,
    frame: '#1d2838', tones: ['#151c26', '#1c2737', '#18232c'], sheer: 0, finish: { rough: .361, metal: .194, glow: -.124 } });
  plain(m, f, 0, f.L, 90.294, cap, stone);
  for (const [a, b] of [[0, left - .774], [left + .774, f.L]]) {
    const sub = { ...f, L: b - a, ox: f.ox + f.tx * a, oz: f.oz + f.tz * a };
    joints(m, sub, floor, 90.294, 21, 2, line, { line: .052 });
  }
}


// 양 끝 벽 사이의 객실. 앞을 가로지르는 보 셋을 지나면 위에서 하늘이 보인다.
function slot(m, f, stone) {
  const depth = -1.642, high = 89.964, dark = m.finish('metal-cassette', '#101621', .12, .21);
  const at = u => {
    const [x, , z] = m.on(f, u, 0, depth);
    return [x, z];
  };
  grid(m, f, 0, f.L, floor, high, {
    cols: 2, rows: 21, w: 2.184, h: 1.85, sill: .65, storey: 3.405, plane: depth, wall: dark,
    depth: .193, line: .068, frame: '#0e1823', bar: .56, split: 2, sheer: .013,
    tones: ['#384764', '#293243', '#455571', '#21293b'], finish: { rough: .278, metal: .17, glow: -.213 }, seed: 24,
  });
  plain(m, f, 0, f.L, high, cap, dark, depth);
  reveal(m, f, 0, f.L, floor, cap, depth, 0, stone, 'lr');
  for (const [y, h] of [[51.52, 1.213], [69.21, 1.18], [90.67, 1.26]]) {
    block(m, f, 0, f.L, y, y + h, -.773, .067, y > 90 ? '#273348' : '#3e4756', steel, 'ftu');
    const g = wall(tower[3], tower[2]);
    block(m, g, 0, g.L, y, y + h, 0, .773, '#202833', steel, 'f');
  }
  return [at(0), at(f.L)];
}

function frontage(m, f, white, dark) {
  const L = f.L, low = 8.46, high = 16.323, gap = 1.428, span = (L - gap) / 3;
  plain(m, f, 0, L, high, floor, white);
  plain(m, f, 0, L, 6.79, low, white);
  for (let i = 0; i <= 3; i++) {
    const a = i * span, b = a + gap;
    plain(m, f, a, b, low, high, white);
    if (i === 3) break;
    const end = a + span;
    reveal(m, f, b, end, low, high, -.433, 0, white);
    glazed(m, f, b, end, low, high, { cols: 4, rows: 2, spandrel: .144, line: .125, plane: -.431,
      frame: '#182535', tones: ['#396078', '#37626e', '#264253', '#36566b'], finish: sky, seed: 34 + i });
  }
  const w = -1.153;
  reveal(m, f, 0, L, -.16, 6.79, w, 0, white, 'lrt');
  plain(m, f, 0, L, -.995, .08, white);
  plain(m, f, 0, L, -.16, .08, dark, w);
  block(m, f, 0, L, .018, .08, w, .13, '#a79e93', matt, 'ft');
  glazed(m, f, 0, L, .08, 6.79, { cols: 12, rows: 2, spandrel: .326, plane: w,
    tones: ['#232b38', '#2c3341', '#303541', '#192737'], line: .121, frame: metal, finish: sky });
  doors(m, f, L * .525, .08, w, 3.27, 3.258, { frame: '#39383d', trim: '#a0937d', handles: true });
  for (const a of [0, span, 2 * span, L - gap]) {
    block(m, f, a, a + gap, .08, 6.79, w, .031, '#b9b3ad', matt, a === 0 ? 'fr' : a === L - gap ? 'fl' : 'flr');
  }
  if (!m.fine) return;
  block(m, f, 1.203, L - .868, 5.78, 6.451, w, 1.823, silver, steel, 'flrtu');
  block(m, f, 1.226, L - .899, 5.799, 5.869, 1.822, 1.867, '#f3d692', { rough: .21, glow: 1.221 }, 'fu');
  block(m, f, .079, L - .061, 6.781, 6.884, 0, .156, silver, steel, 'flrtu');
}

function street(m, f, white, dark) {
  const L = f.L;
  function bay(u0, u1, y0, y1, top, w, cols) {
    plain(m, f, u0, u1, -.995, y0, white);
    plain(m, f, u0, u1, y1, floor, white);
    reveal(m, f, u0, u1, y0, y1, w, 0, white);
    if (top > y0) {
      plain(m, f, u0, u1, y0, top, dark, w);
      if (u1 - u0 > 3) doors(m, f, (u0 + u1) / 2, y0, w, 2.76, 3.51, { trim: silver });
    }
    glazed(m, f, u0, u1, top, y1, { cols, rows: 2, plane: w, line: .064, spandrel: cols > 1 ? .561 : .108,
      tones: ['#272938', '#20232f', '#303b51'], frame: '#2d3741', finish: sky });
  }
  for (const [a, b] of [[0, 2.61], [3.56, 5.017], [6.052, 7.37], [8.512, 10.746], [16.581, 19.12], [21.441, L]]) {
    plain(m, f, a, b, -.995, floor, white);
  }
  bay(2.61, 3.56, .13, 16.07, 8.212, -.251, 1);
  bay(5.017, 6.052, 7.426, 16.083, 7.426, -.268, 1);
  bay(7.37, 8.512, 7.421, 16.128, 7.421, -.264, 1);
  bay(10.746, 16.581, .088, 16.199, 8.139, -2.47, 4);
  bay(19.12, 21.441, 13.465, 16.31, 13.465, -.347, 2);
}

export function shillaStaySeocho(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#3e516e', .179, .251);
  const white = m.finish('concrete', '#e1dfdb', .15, .271), dark = m.finish('metal-cassette', shadow);
  const faces = sides(entry), high = sides(tower);
  for (let i = 0; i < faces.length; i++) {
    if (i === 2) frontage(m, faces[i], white, dark);
    else if (i === 3) street(m, faces[i], white, dark);
    else plain(m, faces[i], 0, faces[i].L, -.995, floor, i < 2 || i === 8 ? white : stone);
  }
  soffit(m, tower, floor, dark);
  curtain(m, high[0]);
  sign(m, high[1], stone);
  const inset = slot(m, high[2], stone);
  stair(m, high[3], stone);
  for (const f of high.slice(4)) plain(m, f, 0, f.L, floor, cap, stone);
  roof(m, [...tower.slice(0, 3), ...inset, ...tower.slice(3)], 93.75, cap, stone, m.finish('concrete', '#707774'), .28);
  coolers(m, 15.64, 19.649, -10.5, -4.807, 93.75, 1.164, 2);
  return m.build('신라스테이 서초');
}
