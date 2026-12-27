// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#경희대학교-본관)
// 분수대 위 본관의 중앙 석조전과 좌우 두 동.
import { Mason, face } from '../mason.js';
import { crate, parapet } from '../curtain.js';
import { drum, glassDoors, panel, pitched, recesses, ribbon, roundedSkin, stairs, storey } from './parts-large.js';

const main = [
  [-17.01, -6.12], [-17.01, -8.1], [-30.79, -8.1], [-30.79, -26.07], [-16.11, -26.07],
  [-16.11, -19.28], [-5.22, -19.28], [-5.22, -25.1], [4.89, -25.1], [4.89, -22.08],
  [9.06, -22.08], [9.06, -19.17], [15.62, -19.17], [15.62, -26.1], [30.81, -26.1],
  [30.81, -8.1], [17.05, -8.1], [17.05, -6.12],
];
const metal = { metal: .44, rough: .46 }, up = [0, 1, 0];

function crown(m, stone, cap) {
  const y = 22.7;
  storey(m, main, -.62, y, stone, cap);
  for (const sign of [-1, 1]) {
    const cx = sign * 39;
    m.box(cx - 8.22, cx + 8.22, -.62, y + .37, -28.29, -5.44, stone);
    if (m.fine) {
      parapet(m, cx - 8.3, cx + 8.3, -28.34, -5.58, y + .34, y + .87, .37, '#b7b7ac');
      for (let i = 1; i < 11; i++) {
        const z = -28.1 + 2.22 * i;
        ribbon(m, [cx - 7.89, y + .4, z], [cx + 7.89, y + .4, z], .053, up, '#9f9f98', metal);
      }
      for (const z of [-24.04, -21.04, -18.04]) {
        const u = sign * 23.43;
        ribbon(m, [u - 6.71, y + .05, z], [u + 6.71, y + .05, z], .24, up, '#949c9a', metal);
      }
    }
  }
  m.box(-4.73, 5.11, y, 26.16, -24.81, -15.47, stone);
  m.box(-4.88, 5.26, 26.16, 26.49, -24.97, -15.3, cap);
  if (m.fine) {
    parapet(m, -4.91, 5.27, -24.97, -15.31, 26.45, 26.83, .28, '#b1afa1');
    crate(m, -3.7, 4.55, 26.49, 26.81, -17.76, -15.69, '#c7c8c3');
  }
}

const entry = 4.59, centerZ = -1.19;
const glaze = ['#2b2627', '#383537', '#353036', '#424044'];
const carved = { rough: .74, metal: .01 };

function colonnade(m, stone, trim, x, z, base, top, radius, wing = false) {
  const n = m.fine ? 16 : 5, r = radius, k = r * 1.31;
  if (!m.fine) {
    drum(m, x, z, r, r * .89, base, top - 1.12, stone, n);
    m.box(x - k, x + k, top - 1.12, top, z - k, z + k, trim, 'fblr');
    if (wing) m.box(x - k, x + k, 4.4, base, z - k, z + k, stone);
    return;
  }
  if (wing) {
    m.box(x - k, x + k, 4.2, base, z - k, z + k, stone);
    m.box(x - k - .12, x + k + .12, base - .25, base, z - k - .12, z + k + .12, trim);
    m.box(x - k - .1, x + k + .1, 4.58, 4.91, z - k - .09, z + k + .09, trim);
  }
  const y = base + (wing ? .35 : .74);
  m.box(x - k, x + k, base, y - .17, z - k, z + k, trim);
  drum(m, x, z, r * 1.24, r * 1.07, y - .18, y + .09, trim, n);
  drum(m, x, z, r, r * .897, y + .09, top - 1.38, stone, n);
  const v = top - 1.39;
  drum(m, x, z, r * 1.04, r * 1.31, v, top - .26, trim, 12);
  m.box(x - k * 1.19, x + k * 1.19, top - .27, top, z - k * 1.19, z + k * 1.19, trim, 'fblr');
  // 주두의 아래 잎과 뒤집혀 퍼진 윗잎을 조금씩 어긋나게 돌린다.
  for (let i = 0; i < 11; i++) {
    const a = i * 2 * Math.PI / 11, f = face(x, z, Math.sin(a), Math.cos(a));
    const leaf = (u, t, rad, low, c) => {
      const size = r * .263, joint = [u, t + .34, rad + .17], tip = [u, t + .59, rad + .03];
      for (const s of [-1, 1]) m.leaf(f, [[u, t, low], [u + size * s, t + .32, rad], tip, joint], c, carved);
    };
    leaf(0, v + .01, r * 1.23, r * 1.05, i % 3 ? '#e2dbc9' : '#ccc6b5');
    leaf(r * .22, v + .52, r * 1.43, r * 1.19, i % 2 ? '#e9e2d2' : '#d2cabd');
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6, y0 = y + (v - y) * t, r1 = r * (1.014 - .103 * t);
    const f = face(x, z, 0, 1);
    panel(m, f, -r1 * .86, r1 * .86, y0, y0 + .022, r1, '#a49a89', carved);
  }
}

function pediment(m, cx, z, width, bottom, y, peak, back, stone, trim, cap) {
  const half = width * .5;
  m.box(cx - half, cx + half, bottom, y, back, z - .11, stone, 'fblrtu');
  pitched(m, [cx - half - .13, cx + half + .13, back, z], y, peak, cap,
    { across: false, gable: trim, ridge: '#d2cec2' });
  const f = face(cx, z, 0, 1);
  m.slab(f, -half - .21, half + .21, y - .29, y + .06, -.32, .28, trim, 'flrtu');
  const count = Math.round(width / .34);
  for (const s of [-1, 1]) {
    const x = (half + .13) * s;
    const fascia = [[0, peak, .09], [x, y, .09], [x, y - .39, .09], [0, peak - .39, .09]];
    m.sheet(f, fascia, stone, [0, 0, 1]);
    if (!m.fine) continue;
    ribbon(m, [cx, peak + .09, z + .22], [cx + x, y + .09, z + .22], .18, [0, 0, 1], '#968979', carved);
    ribbon(m, [cx, peak - .41, z + .21], [cx + x, y - .41, z + .21], .09, [0, 0, 1], '#aa9c89', carved);
    for (let i = 1; i < count / 2; i++) {
      const t = i * 2 / count, u = t * x, h = peak - (peak - y) * t;
      m.slab(f, u - .099, u + .099, h - .33, h - .116, .07, .24, trim, 'flu');
      if (i % 4 === 0) ribbon(m, [cx + u, h + .045, z], [cx + u, h + .045, back], .057, up, '#a7a296', metal);
    }
    m.slab(f, x - .41, x + .41, y - .29, y + .7, -.59, .27, trim, 'flrtu');
    panel(m, f, x - .17, x + .17, y + .03, y + .34, .28, '#a39783', carved);
  }
  if (!m.fine) return;
  m.slab(f, -half - .16, half + .16, bottom - .061, bottom + .21, -.18, .18, trim, 'flrtu');
  for (let i = 0; i < count; i++) {
    const x = (i + .5) * width / count - half;
    m.slab(f, x - .107, x + .107, y - .64, y - .29, -.15, .25, trim, 'fru');
  }
  // 중앙부의 대칭 부조. 돌벽에서 조금씩 솟는 면으로 큰 덩어리와 그림자만 남긴다.
  const figures = width > 20 ? 15 : 11;
  for (let j = 0; j < figures; j++) {
    const x = (j + .5 - figures * .5) * (width - 4) / figures;
    const h = (peak - y - .77) * (1 - Math.abs(x) / (half - .37));
    const v = y + .11, dx = .44 + .082 * (j % 3), height = h * (.76 + .084 * (j % 3));
    m.sheet(f, [[x - dx, v, .052], [x + dx, v, .063], [x, v + height * .62, .35]], stone, [0, 0, 1]);
    for (const s of [-1, 1]) {
      const p = [[x, v + height * .62, .35], [x + s * dx, v, .052], [x + s * .44, v + height * .77, .13], [x, v + height * .92, .16]];
      m.sheet(f, p, s < 0 ? trim : stone, [s, 0, 1]);
    }
    m.slab(f, x - .141, x + .141, v + height * .84, v + height, .02, .27, trim, 'flrt');
  }
}

function mainPorch(m, stone, trim, cap) {
  const soffit = entry + 18.2;
  pediment(m, .1, .56, 22.39, soffit, 23.88, 27.6, -7.69, stone, trim, cap);
  for (let i = 0; i < 8; i++) colonnade(m, stone, trim, .1 + (i - 3.5) * 2.98, centerZ, entry, soffit, .716);
  for (const s of [-1, 1]) {
    const x = s * 13.99;
    m.box(x - 3.12, x + 3.12, 21.19, 22.68, -6.32, -2.52, stone, 'fblrtu');
    m.box(x - 3.24, x + 3.24, 22.1, 22.46, -6.37, -2.35, trim, 'fblrtu');
    for (const u of [10.43, 12.9, 15.74]) colonnade(m, stone, trim, u * s, -3.66, entry, 21.19, .619);
    if (!m.fine) continue;
    m.box(x - 3.19, x + 3.19, 23.07, 23.26, -2.94, -2.58, trim, 'fblrtu');
    for (let i = 0; i < 13; i++) {
      const u = x + (i - 6) * .49;
      m.box(u - .064, u + .064, 22.67, 23.08, -2.87, -2.59, trim, 'flr');
    }
  }
  if (!m.fine) return;
  const wire = { metal: .38, rough: .42 }, lamp = { rough: .21, glow: -.66 };
  for (const x of [-6,.1,6.2]) {
    drum(m, x, -3.37, .49, .49, soffit - .14, soffit, m.finish('metal-roof', '#443932'), 10);
    ribbon(m, [x, soffit - .14, -3.37], [x, 20.51, -3.37], .07, [0, 0, 1], '#594d40', wire);
    for (const n of [-2, -1, 0, 1, 2]) {
      const u = x + n * .24, y = 20.15 + Math.abs(n) * .105;
      ribbon(m, [x, 20.51, -3.37], [u, y, -3.37], .067, [0, 0, 1], '#574835', wire);
      panel(m, face(x, -3.37, 0, 1), u - x - .106, u - x + .106, y - .13, y + .106, .04, '#dbd2ac', lamp);
    }
  }
}

function openings(m, f, x, n, stone, trim, width = 2.43, door = false) {
  const start = x - n * width / 2, end = x + n * width / 2;
  const rows = [[5.64, 7.98], [9.98, 12.12], [14.19, 16.47], [18.49, 20.75]];
  recesses(m, f, start, end, rows, n, .45, stone, {
    clear: 1.53, depth: .34, tones: glaze, frame: '#352f2c', rail: .6, panes: 3, lit: .31,
  });
  if (door) glassDoors(m, f, -.95, .95, entry, 3.4, .54, 1, { tone: '#312722', steel: '#4d4135' });
  if (!m.fine) return;
  for (let j = 0; j < n; j++) {
    const u = start + (j + .5) * width;
    for (const [a, b] of rows) {
      m.slab(f, u - .93, u + .93, b - .056, b + .42, .01, .51, trim, 'ftu');
      m.slab(f, u - .91, u + .91, a - .16, a + .054, .02, .59, trim, 'ftu');
      panel(m, f, u - .76, u + .76, a + .65, a + .74, .24, '#41342c', metal);
    }
  }
}

function wingArches(m, f, stone, trim) {
  const rows = [[9.98, 12.12], [14.19, 16.47], [18.49, 20.75]];
  recesses(m, f, -7.05, 7.05, rows, 5, .45, stone, {
    clear: 1.53, depth: .34, tones: glaze, frame: '#352f2c', rail: .6, panes: 3, lit: .31,
  });
  for (let j = -2; j <= 2; j++) {
    const u = j * 2.82, y = 7.19, n = m.fine ? 10 : 4;
    const shade = { rough: .23, metal: .36, glow: -.25 };
    panel(m, f, u - .878, u + .878, 4.64, y, .16, glaze[(j + 2) % 4], shade);
    const arc = (i, t, w) => [u + Math.cos(i * Math.PI / n) * (.878 + t), y + Math.sin(i * Math.PI / n) * (.77 + t), w];
    for (let i = 0; i < n; i++) {
      m.leaf(f, [[u, y, .16], arc(i, 0, .16), arc(i + 1, 0, .16)], '#2a2928', shade);
      m.sheet(f, [arc(i, 0, .37), arc(i + 1, 0, .37), arc(i + 1, .2, .37), arc(i, .2, .37)], trim);
      if (m.fine) m.sheet(f, [arc(i, 0, .37), arc(i, 0, .127), arc(i + 1, 0, .127), arc(i + 1, 0, .37)], trim, [0, -1, .1]);
    }
    if (!m.fine) continue;
    for (const s of [-1, 1]) {
      const x = u + s * .98;
      m.slab(f, x - .105, x + .105, 4.44, y, .01, .37, trim, 'flr');
      panel(m, f, u + s * .24 - .028, u + s * .24 + .028, 4.71, 7.86, .21, '#55504a', metal);
    }
    for (const h of [5.29, 6.86, 7.19, 10.62, 14.83, 19.13]) panel(m, f, u - .75, u + .75, h, h + .074, .21, '#413b33', metal);
    for (const [lo, hi] of rows) {
      m.slab(f, u - .94, u + .94, hi, hi + .36, .04, .51, trim, 'ft');
      m.slab(f, u - .91, u + .91, lo - .16, lo + .054, .07, .59, trim, 'ftu');
    }
  }
}

function ends(m, stone, trim, cap) {
  const west = face(-47.22, -16.87, -1, 0);
  openings(m, west, 0, 7, stone, trim, 3.04);
  // 동쪽은 도서관 탑에 가리지 않은 윗줄만 보인다.
  const east = face(47.22, -16.87, 1, 0);
  recesses(m, east, -7.6, 4.56, [[18.49, 20.75]], 4, .45, stone, {
    clear: 1.53, depth: .34, tones: glaze, frame: '#352f2c', panes: 3,
  });
  for (const f of [west, east]) {
    m.slab(f, -11.41, 11.41, 21.95, 22.68, -.18, .54, trim, 'flrtu');
    if (!m.fine) continue;
    m.slab(f, -11.46, 11.46, 23.59, 23.82, -.32, .5, trim, 'flrtu');
    for (let j = -4; j <= 4; j++) {
      const u = 2.63 * j;
      m.slab(f, u - .43, u + .43, 22.73, 23.58, -.14, .32, stone, 'flr');
    }
  }
  if (!m.fine) return;
  for (const y of [8.56, 12.73, 17.08]) for (let j = -3; j <= 3; j++) {
    const u = j * 3.04;
    m.slab(west, u - .62, u + .62, y, y + 1.01, 0, .135, trim, 'flrtu');
    for (const v of [-.72, .72]) panel(m, west, u + v - .054, u + v + .054, y, y + 1.06, .168, '#8e847c', carved);
  }
  for (let j = -3; j <= 3; j++) {
    const x = -39 + 1.47 * j;
    m.box(x - .64, x + .64, 23.07, 24.34, -13.7, -12.91, cap);
    panel(m, face(x, -12.91, 0, 1), -.43, .43, 23.22, 24.14, .047, '#74797a', metal);
  }
}

function frontRooms(m, stone, trim, cap) {
  openings(m, face(0, -6.12, 0, 1), 0, 13, stone, trim, 2.37, true);
  for (const sign of [-1, 1]) {
    const f = face(sign * 23.61, -8.1, 0, 1), cx = sign * 39;
    openings(m, f, -sign * 3.05, 3, stone, trim);
    openings(m, f, sign * 3.78, 1, stone, trim, 2.84);
    for (const x of [.73, 6.48]) {
      const u = x * sign;
      m.slab(f, u - .32, u + .32, 4.61, 22.47, .04, .98, trim, 'flrt');
    }
    m.slab(f, -6.92, 6.92, 21.81, 22.32, -.02, 1.06, trim, 'flrtu');
    m.slab(f, -6.92, 6.92, 4.23, 4.79, -.02, 1.06, trim, 'flrtu');
    if (m.fine) {
      m.slab(f, -6.92, 6.92, 23.31, 23.48, .01, .42, trim, 'flrtu');
      for (let i = -14; i <= 14; i++) m.slab(f, i * .48 - .09, i * .48 + .09, 22.69, 23.37, .03, .36, stone, 'flr');
      for (let i = 0; i < 34; i++) {
        const y = 4.99 + i * .5;
        panel(m, f, -6.67, 6.67, y, y + .021, .034, '#a79f91', carved);
      }
    }
    // 날개는 기둥 뒤 벽을 안으로 물린다. 안마당 쪽 짧은 벽에는 창 한 칸이 있다.
    pediment(m, cx, -.64, 16.48, 22.36, 23.46, 26.42, -8.15, stone, trim, cap);
    wingArches(m, face(cx, -5.44, 0, 1), stone, trim);
    const side = face(cx - sign * 8.22, -4.85, -sign, 0);
    m.slab(side, -2.96, 2.96, 4.36, 22.37, -.85, .02, stone, 'flrt');
    openings(m, side, 0, 1, stone, trim, 3.24);
    m.box(cx - 8.22, cx + 8.22, -.62, 4.62, -5.44, -.92, stone);
    for (let i = 0; i < 6; i++) colonnade(m, stone, trim, cx + (i - 2.5) * 2.89, -1.93, 8.08, 22.36, .71, true);
  }
}

function lion(m, x, z, base, stone) {
  // 사진의 엎드린 자세. 긴 몸통과 갈기가 있는 앞가슴을 각기 다른 단면으로 이어 붙인다.
  m.box(x - .57, x + .57, base, base + .137, z - 1.18, z + 1.18, stone);
  if (!m.fine) {
    m.block([x - .39, x + .39, z - 1, z + .93], base + .13, [x - .28, x + .28, z - .84, z + .73], base + .64, stone, 'fblrt');
    m.box(x - .32, x + .32, base + .6, base + 1.22, z + .16, z + .72, stone);
    return;
  }
  function mass(u, v, sections, color, n = 9) {
    const rings = sections.map(([y, w, d, offset = 0]) => Array.from({ length: n }, (_, i) => {
      const a = 2 * Math.PI * i / n;
      return [x + u + w * Math.sin(a), y + base, z + v + offset + d * Math.cos(a)];
    }));
    const [y, , , dz = 0] = sections[sections.length - 1];
    roundedSkin(m, rings, color, carved, [x + u, y + base + .049, z + v + dz]);
  }
  mass(0, -.19, [[.11, .32, .76], [.29, .45, .86], [.57, .38, .74], [.72, .23, .49, .23]], '#b8ae99', 14);
  mass(0, .36, [[.14, .23, .28], [.6, .41, .37], [.91, .44, .39], [1.16, .38, .37, .04], [1.29, .17, .21, .06]], '#aba08c', 13);
  mass(0, .68, [[.69, .14, .1], [.85, .21, .24], [1.09, .29, .16], [1.21, .18, .08]], '#c9bda7', 10);
  mass(0, .87, [[.81, .11, .04], [.92, .174, .11], [1.05, .067, .031]], '#c0b49e');
  const nose = face(x, z, 0, 1);
  m.leaf(nose, [[-.094, base + 1, .986], [.094, base + 1, .986], [0, base + .931, 1.014]], '#827561', carved);
  for (const s of [-1, 1]) {
    mass(.091 * s, .917, [[.805, .07, .054], [.873, .094, .089], [.942, .068, .057]], '#c5b9a2', 7);
    ribbon(m, [x, base + .803, z + .975], [x + .139 * s, base + .785, z + .942], .034, [0, 0, 1], '#766a5a', carved);
    for (let j = 0; j < 3; j++) mass(s * (.156 + .07 * j), 1.027, [[.139, .046, .072], [.216, .054, .117]], '#cfc1aa', 6);
    mass(s * .23, .76, [[.1, .132, .33], [.24, .152, .37], [.32, .09, .23]], '#c6bca6');
    mass(s * .36, -.64, [[.1, .14, .27], [.28, .18, .34], [.48, .117, .22]], '#bfb49c');
    mass(s * .248, .54, [[1.1, .093, .085], [1.245, .07, .055]], '#beb49f');
    for (let k = 0; k < 4; k++) {
      const u = s * (.21 + k * .061), w = .63 - k * .092;
      mass(u, w, [[.39 + .061 * k, .044, .072], [.82, .101, .107], [1.09, .062, .076]], k % 2 ? '#a89e8b' : '#bfb39d', 6);
    }
    const f = face(x, z, 0, 1);
    panel(m, f, s * .13 - .036, s * .13 + .036, base + 1.015, base + 1.055, .876, '#706351', carved);
  }
}

function apron(m, stone, trim) {
  m.box(-16.92, 17, -.74, entry, -6.17, .36, stone, 'flrt');
  stairs(m, -13.38, 13.38, .36, 4.79, 2.22, trim, 13, 2.37);
  m.box(-13.37, 13.37, -.63, 2.37, .36, 5.77, stone);
  stairs(m, -13.25, 13.25, 5.77, 4.81, 2.37, trim, 14);
  const grass = m.finish('concrete', '#707943', .27, .31);
  const curb = m.finish('stone-large', '#a19683', .31, .26);
  if (m.fine) {
    for (let i = 0; i < 27; i++) {
      const lower = i >= 13, j = lower ? i - 13 : i;
      const z = lower ? 5.77 + (j + 1) * 4.81 / 14 : .36 + (j + 1) * 4.79 / 13;
      const y = lower ? 2.37 * (1 - j / 14) : entry - 2.22 * j / 13;
      m.box(-13.27, 13.27, y - .081, y, z, z + .021, curb, 'ft');
      for (let k = -6; k <= 6; k++) {
        const u = k * 1.94 + (i % 2 ? .61 : -.26);
        m.box(u, u + .02, y - .17, y, z - .34, z + .022, curb, 'ft');
      }
    }
  }
  for (const s of [-1, 1]) {
    const a = s * 14.26, b = s * 46.87;
    const rim = [[a, -7.83], [b, -7.83], [b, 1.15], [a, -.12]];
    m.floor(rim, 4.31, stone);
    m.poly([[a, 4.31, -.12], [b, 4.31, 1.15], [b, 2.94, 6.14], [a, .87, 7.98]], grass, [0, 1, .34]);
    m.poly([[a, .87, 7.98], [b, 2.94, 6.14], [b, 1.21, 6.14], [a, -.21, 7.98]], curb, [0, 0, 1]);
    m.poly([[b, 4.31, 1.15], [b, 2.94, 6.14], [b, 1.21, 6.14], [b, 1.21, -7.81]], curb, [s, 0, 0]);
    const x = 13.97 * s;
    m.box(x - .76, x + .76, -.58, 3.56, 7.98, 10.27, stone);
    m.box(x - .84, x + .84, 3.56, 3.76, 7.92, 10.36, trim);
    const n = m.fine ? 4 : 2;
    for (let j = 0; j < n; j++) {
      const a = j * 8.04 / n, b = (j + 1) * 8.04 / n, h = 5.64 - j * 2.11 / (n - 1);
      m.box(x - .64, x + .64, -.62, h, a, b, stone, 'flrt');
      if (m.fine) m.box(x - .71, x + .71, h, h + .17, a - .071, b + .081, trim);
    }
    lion(m, x, 9.13, 3.76, stone);
  }
}

export function khuMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#cdc3b1', .4, .23), cap = m.finish('metal-roof', '#c3c9c6', .44, .16);
  crown(m, stone, cap);
  const trim = m.finish('stone-large', '#e2d9ca', .18, .23);
  frontRooms(m, stone, trim, cap);
  ends(m, stone, trim, cap);
  mainPorch(m, stone, trim, cap);
  apron(m, stone, trim);
  return m.build('Kyung Hee University Main Building');
}
