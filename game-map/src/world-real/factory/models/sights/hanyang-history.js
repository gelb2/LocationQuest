// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#한양대학교-역사관)
// 한양대학교 역사관. 북쪽 끝이 신본관과 맞닿는 옛 본관이다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { drum, glassDoors, lancet, panel, pitched, recesses, ribbon, roundedSkin, solid, stairs, strut, tube } from './parts-large.js';

const front = face(0, 0, 0, 1), out = [0, 0, 1], up = [0, 1, 0];
const x0 = -1.325, metal = { rough: .59, metal: .33 }, carved = { rough: .82, metal: .03 };
const glass = { rough: .2, metal: .31, glow: -.16 };
const slate = '#304942';
const panes = [[1.49, 3.51], [5.26, 7.49], [8.96, 11.17], [12.52, 14.72]];
const clear = ['#36404d', '#333c43', '#242a30', '#46525b'];

// 가운데 동의 두 줄씩 짝을 이룬 창. 선돌과 띠돌은 창면보다 앞으로 뺀다.
function rooms(m, f, a, b, n, lower, w, wall, stone, inset) {
  const pitch = (b - a) / n, row = lower ? panes : panes.slice(1);
  const bars = { clear: 1.06, depth: .225, rail: 0, tones: clear, frame: '#272827', lit: .19 };
  recesses(m, f, a, b, row, n, w, wall, bars);
  if (!m.fine) return;
  for (let i = 0; i < n; i++) {
    const u = a + (i + .5) * pitch;
    for (const [y, h] of row) {
      const cut = y + (h - y) * .337;
      panel(m, f, u - .51, u + .51, cut, cut + .091, w - .179, '#212222', metal);
      panel(m, f, u - .032, u + .032, y, cut, w - .174, '#342e28', metal);
      m.slab(f, u - .597, u + .597, y - .1, y + .046, w - .24, w + .073, stone, 'ft');
    }
  }
  if (inset) {
    for (const u of [a, b]) m.slab(f, u - .091, u + .091, 4.54, 15.13, w - .012, w + .167, stone, 'flr');
  }
}

function wing(m, cx, z, stone, chalk, green, dark) {
  const l = cx - 6.05, r = cx + 6.05, h = 15.48;
  const right = cx > 0, rear = right ? -17.68 : -15.34;
  m.box(l, r, -2.48, h, rear, z - .324, stone);
  m.box(l, r, -2.48, 1.49, z - .34, z, stone, 'flr');
  rooms(m, front, cx - 4.07, cx + 4.07, 4, true, z, stone, chalk, true);
  for (const s of [-1, 1]) {
    const c = cx + 5.06 * s;
    m.box(c - .99, c + .99, 1.49, h, z - .34, z, stone, 'flr');
    if (!m.fine) continue;
    for (const x of [c - .63, c + .63]) {
      m.box(x - .16, x + .16, 1, 15.25, z - .055, z + .188, stone, 'flr');
      m.box(x - .242, x + .242, 4.01, 4.42, z - .05, z + .266, chalk, 'flrtu');
    }
  }
  m.box(l, r, 14.72, h, z - .45, z + .097, stone, 'flru');
  for (const y of [4.02, 11.55, 15.14]) {
    const size = y === 11.55 ? .144 : .4;
    m.box(l - size, r + size, y, y + .233, -5.94, z + size, chalk, 'flrtu');
  }
  const inner = right ? -1 : 1;
  const f = face(cx + inner * 6.05, z, inner, 0);
  rooms(m, f, right ? -5.69 : .17, right ? -.17 : 5.69, 2, false, .314, stone, chalk, false);
  // 앞쪽의 하얀 박공 안에 큰 아치 한 개와 작은 아치 두 개가 있다.
  const g = z + .45;
  pitched(m, [l - .46, r + .46, -11.97, g], h, 21.08, green, { across: false, gable: chalk, seam: '#466248', pitch: .26, ridge: slate });
  const opt = { tone: '#738388', lip: .167, rise: .929, bars: 4, n: 7 };
  lancet(m, front, cx, 16.17, 1.841, 19.24, g + .04, dark, opt);
  for (const s of [-1, 1]) {
    lancet(m, front, cx + 2.068 * s, 16.17, .786, 18.026, g + .04, dark, { ...opt, rise: .396, mullion: false, bars: 2 });
    const p = [cx + s * 6.5, h, g + .133], q = [cx, 21.081, g + .133];
    ribbon(m, p, q, .371, out, slate, metal);
    if (m.fine) ribbon(m, [p[0], h + .182, p[2] + .02], [cx, 21.27, p[2] + .02], .077, out, '#dedcd1', metal);
  }
  if (!m.fine) return;
  for (const s of [-1, 1]) panel(m, front, cx + s * .45 - .024, cx + s * .45 + .024, 16.17, 18.97, g + .136, '#38423e', metal);
}

function eaves(m, x, z, y, green, chalk) {
  const peak = [x, y + 1.09, z], a = [x - .758, y, z], b = [x + .758, y, z];
  const tip = [x, y + 1.09, z - 1.803];
  solid(m, [a, b, peak].map(([u, h, v]) => [u, h, v - .091]), '#738a92', glass, out);
  for (const p of [a, b]) {
    m.poly([p, peak, tip, [p[0], y, tip[2]]], green, up);
    ribbon(m, p, peak, .171, out, '#23392f', metal);
  }
  if (m.fine) {
    const c = [x, y + .823, z + .04];
    ribbon(m, [x - .5, y + .132, z + .04], c, .043, out, '#d8d5c2', metal);
    ribbon(m, [x + .5, y + .132, z + .04], c, .043, out, '#d8d5c2', metal);
    m.box(x - .736, x + .736, y - .127, y, z - 1.24, z, chalk, 'ft');
  }
}

function main(m, wall, chalk, green) {
  m.box(-35.18, 35.18, -2.46, 15.23, -15.34, -6.27, wall, 'blrt');
  m.box(-20.11, 35.19, -2.46, 15.23, -17.66, -15.32, wall, 'blrt');
  m.box(32.21, 35.18, -2.46, 15.23, -6.32, -4.72, wall, 'lrt');
  rooms(m, front, 32.21, 35.18, 1, true, -4.31, wall, chalk, false);
  m.box(32.21, 35.18, -2.48, 1.49, -4.91, -4.29, wall);
  m.box(-23.33, 20.62, -2, 15.25, -7.01, -6.23, wall);
  // 두 짝이 한 조인 창 네 묶음씩과 현관 뒤 다섯 칸.
  const center = [-9.02, 6.37];
  for (const [a, b] of [[-22.94, center[0]], [center[1], 20.19]]) {
    for (let j = 0; j < 4; j++) {
      const u = a + (b - a) * j / 4, v = a + (b - a) * (j + 1) / 4;
      rooms(m, front, u, v, 2, true, -5.86, wall, chalk, false);
    }
    for (const y of [4.17, 11.66, 15]) m.box(a, b, y, y + .272, -6.31, -5.67, chalk, 'ftu');
  }
  rooms(m, front, center[0], center[1], 5, false, -5.86, wall, chalk, false);
  m.box(-23, 20.4, -2.48, 1.49, -6.33, -5.85, wall, 'f');
  m.box(-23, 20.47, 14.72, 15.23, -6.32, -5.83, wall, 'f');
  glassDoors(m, face(x0, -6.19, 0, 1), -1.92, 1.92, .84, 3.94, .331, 2, { steel: '#413d36', glow: -.29 });
  for (const x of [-7.05, -4.11, 1.49, 4.47]) panel(m, front, x - .6, x + .6, 1.42, 3.43, -5.81, '#2a343b', glass);
  pitched(m, [-35.48, 35.54, -17.92, -5.53], 15.23, 20.91, green, { setback: 5.38, ridge: slate, seam: '#4a6442', pitch: .23 });
  for (const x of [-20.34, -17.72, -13.18, -10.5, 7.87, 10.55, 15.11, 17.79]) eaves(m, x, -6.441, 16.93, green, chalk);
  for (const x of [-15.48, 12.83]) {
    m.box(x - .29, x + .29, 4.21, 17.42, -6.19, -5.61, wall);
    m.box(x - .44, x + .44, 16.47, 17.54, -6.25, -5.54, wall);
    m.box(x - .76, x + .76, 17.54, 18.22, -8.49, -5.42, green);
    if (!m.fine) continue;
    for (const d of [-.23, 0, .23]) panel(m, front, x + d - .074, x + d + .074, 17.03, 17.38, -5.471, '#383d3a', glass);
  }
}

function portico(m, stone, chalk, green) {
  const z = -.421;
  for (let i = 0; i < 6; i++) {
    const x = -8.282 + 2.7828 * i;
    m.box(x - .59, x + .59, .81, 1.43, z - .59, z + .59, chalk);
    m.box(x - .53, x + .53, 14.52, 14.99, z - .53, z + .53, chalk);
    drum(m, x, z, .449, .364, 1.4, 14.57, chalk, m.fine ? 16 : 6);
    if (!m.fine) continue;
    for (const [h, a, b, dy] of [[1.42, .558, .5, .13], [1.55, .49, .44, .09], [14.13, .371, .473, .32], [14.45, .48, .512, .121]]) {
      drum(m, x, z, a, b, h, h + dy, chalk, 16);
    }
    for (const y of [2.84, 4.29, 5.74, 7.19, 8.64, 10.09, 11.54, 12.99]) {
      const r = .467 - (y - 1.42) * .0064;
      tube(m, x, z, r, r, y, y + .022, '#bab6ac', carved, 14);
    }
    for (const k of [-1, 1]) {
      m.box(x + .396 * k - .146, x + .396 * k + .146, 14.32, 14.59, z + .207, z + .517, chalk, 'flru');
    }
  }
  m.box(-8.77, 6.14, 4.12, 4.69, -5.94, -.59, chalk);
  m.box(-8.85, 6.2, 5.51, 5.68, -1.15, -.658, chalk, 'fblrt');
  if (m.fine) {
    for (let i = 0; i < 40; i++) {
      const x = -8.432 + .364 * i;
      drum(m, x, -.899, .09, .047, 4.68, 5.23, chalk, 6);
      drum(m, x, -.899, .047, .089, 5.23, 5.529, chalk, 6);
    }
  }
  m.box(-8.96, 6.31, 14.955, 16.24, -7.44, .211, chalk);
  m.box(-9.17, 6.52, 15.94, 16.32, -7.58, .335, chalk);
  pitched(m, [-9.18, 6.48, -10.64, .334], 16.29, 19.14, green, { across: false, gable: stone, ridge: slate, seam: '#58744e' });
  for (const s of [-1, 1]) {
    const a = [x0 + s * 7.89, 16.33, .42], b = [x0, 19.18, .42];
    ribbon(m, a, b, .313, out, '#f1e7d6', carved);
    if (!m.fine) continue;
    ribbon(m, [x0 + s * 6.84, 16.41, .44], [x0, 18.83, .44], .047, out, '#978d7b', carved);
  }
  if (!m.fine) return;
  // 삼각 벽 중앙의 밝은 부조는 사진에서 읽히는 높이와 굴곡만 새긴다.
  for (let j = -12; j <= 12; j++) {
    const x = x0 + j * .416, r = .169 + .021 * Math.cos(j * .83);
    const y = 16.64 + (.925 - .069 * Math.abs(j)) * (.812 + .21 * Math.cos(j * 2.3));
    m.sheet(front, [[x - .21, 16.39, .397], [x + .19, 16.39, .474], [x + r, y, .612], [x - r, y, .449]], chalk);
    m.sheet(front, [[x - r, y, .449], [x + r, y, .612], [x + r * .2, y + .174, .46]], chalk);
  }
  for (let i = 0; i < 26; i++) {
    const x = -8.81 + i * .597;
    m.box(x - .082, x + .082, 15.79, 15.988, .203, .326, chalk);
  }
}

function lion(m, wall) {
  // 잔디 원 중심의 낮은 받침. 머리는 광장을 향하고, 웅크린 앞발에서 뒤로 몸을 길게 뻗는다.
  const x = -2.407, z = 28.732, base = -.169;
  m.box(x - 1.198, x + 1.198, -3.54, base, z - .574, z + .574, wall);
  m.box(x - .913, x + .913, base, base + .114, z - .379, z + .379, wall);
  const plaque = face(x, z + .574, 0, 1);
  panel(m, plaque, -.247, .247, -.919, -.653, .043, '#50504b', metal);
  m.block([x - .949, x + .96, z - .31, z + .31], base + .103, [x - .918, x + .891, z - .29, z + .26], .201, wall);
  const mass = (u, v, list, col, n = 9) => {
    n = m.fine ? n : 5;
    const rings = list.map(([h, a, b, dx = 0, dz = 0]) => Array.from({ length: n }, (_, i) => {
      const phi = i * 2 * Math.PI / n;
      return [x + u + dx + a * Math.sin(phi), h, z + v + dz + b * Math.cos(phi)];
    }));
    const [y, , , dx = 0, dz = 0] = list.at(-1);
    roundedSkin(m, rings, col, carved, [x + u + dx, y + .041, z + v + dz]);
  };
  mass(.126, 0, [[.151, .69, .136], [.39, .725, .246], [.545, .668, .26, -.039], [.63, .461, .223, -.15], [.811, .198, .132, -.364]], '#bebcb2', 13);
  mass(-.39, .026, [[.37, .211, .141], [.64, .339, .253], [.94, .348, .316], [1.232, .211, .24, -.029], [1.289, .139, .131, -.041]], '#b9b6aa', 13);
  if (!m.fine) return;
  mass(-.484, .24, [[.828, .077, .121], [1.022, .209, .167], [1.216, .177, .078]], '#d6d3c8', 12);
  mass(-.491, .362, [[.858, .083, .041], [.949, .147, .125], [1.043, .084, .065]], '#ddd7c8');
  mass(-.49, .458, [[.948, .025, .018], [1.01, .071, .041]], '#99958b', 7);
  for (const side of [-1, 1]) {
    mass(-.517, side * .146, [[.166, .31, .093], [.28, .264, .113], [.516, .16, .096, .143]], '#cfcdc2');
    mass(.537, side * .128, [[.147, .193, .087], [.25, .246, .103], [.445, .172, .148, -.1], [.59, .077, .051, -.116]], '#c4c4b7');
    for (let j = -1; j <= 1; j++) mass(-.797, .154 * side + .058 * j, [[.171, .064, .038], [.242, .073, .027]], '#d7d3c9', 6);
    const where = -.49 + side * .115;
    panel(m, plaque, where - .03, where + .031, 1.052, 1.089, -.161, '#7f7869', carved);
    mass(-.401 + side * .153, .065, [[1.11, .079, .076], [1.234, .073, .065], [1.261, .04, .046]], '#c4c2b5');
    for (let k = 0; k < 5; k++) {
      const a = k * .548, X = -.421 + side * .258 * Math.sin(a), W = .26 * Math.cos(a);
      mass(X, W, [[.55 + .03 * k, .028, .023], [.809, .106, .078], [1.09 + .021 * k, .055, .068]], k % 2 ? '#bcb8a9' : '#c9c7b9', 6);
    }
  }
  const tail = [[.53, .48], [.78, .41], [.91, .246], [.87, .117], [.751, .15]];
  for (let i = 1; i < tail.length; i++) {
    const p = j => [x + tail[j][0], tail[j][1], z + .138];
    strut(m, p(i - 1), p(i), .086, '#c4c2b5', carved);
  }
}

function court(m, stone, chalk) {
  m.box(-23.11, 20.24, -2.66, .822, -6.24, 2.95, stone);
  m.box(-11.63, 8.65, -2.66, .822, 2.95, 6.44, stone);
  stairs(m, -11.21, 8.22, 6.44, 5.11, 3.18, stone, 18, -2.358);
  for (const side of [-1, 1]) {
    const x = side > 0 ? 8.46 : -11.46;
    for (let i = 0; i < 3; i++) {
      const z = 6.43 + i * 1.71;
      m.box(x - .273, x + .273, -2.45, 1.02 - i * 1.063, z, z + 1.71, stone, 'flrt');
    }
    if (!m.fine) continue;
    const strip = (t, y, z) => [x + side * t, y, z];
    const light = { rough: .79, metal: .06 };
    solid(m, [strip(.27, .822, 2.95), strip(10.98, .822, 2.95), strip(13, -1.49, 10.76), strip(.27, -1.49, 10.76)], '#7c8f35', light, up);
    for (const u of [1.53, 5.13, 9.21]) {
      const a = x + side * u;
      const block = (h, r) => Array.from({ length: 11 }, (_, k) =>
        [a + r * Math.sin(k * 2 * Math.PI / 11), h, 4.07 + r * Math.cos(k * 2 * Math.PI / 11)]);
      roundedSkin(m, [block(.31, .86), block(1.27, 1.21), block(1.94, .985), block(2.28, .57)], '#556238', light, [a, 2.39, 4.07]);
    }
  }
  if (m.fine) {
    for (const x of [-16.72, -15.39, -14.06]) {
      m.box(x - .38, x + .38, .81, 1.22, 1.4, 2.24, chalk);
      tube(m, x, 1.83, .074, .055, 1.19, 13.28, '#aeb3bc', metal, 6);
    }
    const sign = face(8.962, 6.28, 0, 1);
    m.slab(sign, -.642, .642, .3, 4.16, -.44, 0, stone);
    panel(m, sign, -.64, .64, .66, 2.5, .035, '#474f4a', metal);
    panel(m, sign, -.64, .64, 3.37, 4.12, .035, '#474f4a', metal);
    letters(m, sign, '역사관', -.504, 2.75, .058, .304, '#353432', { gap: .131, finish: metal });
    letters(m, sign, 'HISTORY MUSEUM', -.513, 2.53, .071, .091, '#433f38', { finish: metal });
  }
  const grass = m.finish('stone-rough', '#788d38', .31, .35);
  const n = m.fine ? 48 : 24, c = [-2.39, -1.479, 28.44];
  const at = (i, r, h = 0) => {
    const x = r * Math.sin(i * 2 * Math.PI / n), z = r * Math.cos(i * 2 * Math.PI / n);
    const slope = (-2.76 - .024 * x - .071 * z - c[1]) * Math.max(0, (r - 1.47) / 9.02);
    return [c[0] + x, c[1] + slope + h, c[2] + z];
  };
  for (let i = 0; i < n; i++) {
    const a = at(i, 10.49), b = at(i + 1, 10.49);
    const p = at(i, 1.47), q = at(i + 1, 1.47);
    m.poly([c, p, q], grass, up);
    m.poly([p, a, b, q], grass, up);
    m.poly([a, b, at(i + 1, 10.49, -.32), at(i, 10.49, -.32)], stone, [a[0] - c[0], 0, a[2] - c[2]]);
    if (!m.fine) continue;
    ribbon(m, at(i, 10.49, .032), at(i + 1, 10.49, .032), .19, up, '#c0beb0', carved);
    ribbon(m, at(i, 1.47, .031), at(i + 1, 1.47, .031), .104, up, '#c9c5ba', carved);
  }
  lion(m, stone);
}

export function hanyangHistory(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-rough', '#c4b8a1', .41, .39);
  const chalk = m.finish('stone', '#ede8dd', .074, .093);
  const green = m.finish('panel', '#596f42', .48, .38);
  const dark = m.finish('stone', '#293d40', .19, .19);
  main(m, stone, chalk, green);
  wing(m, -29.08, -.84, stone, chalk, green, dark);
  wing(m, 26.18, 0, stone, chalk, green, dark);
  portico(m, stone, chalk, green);
  court(m, stone, chalk);
  return m.build('Hanyang University History Museum');
}
