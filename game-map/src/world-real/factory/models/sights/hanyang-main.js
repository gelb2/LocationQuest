// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#한양대학교-신본관)
// 한양대학교 102관. 정면 돌벽은 남쪽 광장을 향한다.
import { Mason, face } from '../mason.js';
import { chillers, curtain, parapet, railing } from '../curtain.js';
import { glassDoors, lancet, panel, recesses, ribbon, roofArray, roundedSkin, solid, stairs, strut, tube } from './parts-large.js';

const front = face(0, 0, 0, 1), up = [0, 1, 0], dir = [0, 0, 1];
const mullion = '#232e39', metal = { rough: .44, metal: .45 };
const blues = ['#345c7a', '#315c7e', '#285575', '#2f617e'];
const strip = (m, x, y, w, h, z, c, look = metal) => panel(m, front, x - w / 2, x + w / 2, y, y + h, z, c, look);

// 현관과 좌우 통로의 얕은 원호. 입구 밑에서 보이는 둥근 천장도 실제 면으로 잇는다.
function arch(m, x, r, z, spring, rise, cap, deep, stone) {
  const n = m.fine ? 22 : 6;
  const arc = i => {
    const t = 2 * i / n - 1;
    return [x + t * r, spring + (1 - t * t) * rise, z];
  };
  for (let i = 0; i < n; i++) {
    const a = arc(i), b = arc(i + 1);
    const lift = (p, y) => [p[0], y, z], back = p => [p[0], p[1], z - deep];
    m.poly([a, b, lift(b, cap), lift(a, cap)], stone, dir, { shade: i % 2 ? .99 : .94 });
    m.poly([a, b, back(b), back(a)], stone, [0, -1, 0]);
    if (!m.fine) continue;
    const join = i === 10 || i === 11;
    ribbon(m, [a[0], a[1], z + .04], [a[0], a[1] + (join ? .84 : .42), z + .04], .028, dir, '#89877f', metal);
    ribbon(m, [a[0], a[1] + .44, z + .04], [b[0], b[1] + .44, z + .04], .032, dir, '#817f79', metal);
  }
  if (m.fine) {
    const half = r < 4 ? .155 : .362, y = spring + rise;
    m.sheet(front, [[x - half * .72, y, z + .086], [x + half * .72, y, z + .086], [x + half, y + .97, z + .086], [x - half, y + .97, z + .086]], stone, { shade: .77 });
  }
}

function stoneCourses(m, left, right, low, high, z, row, pitch) {
  if (!m.fine) return;
  const shade = { rough: .73, metal: .12, glow: -.108 };
  for (let i = 0, y = low; y < high; i++, y += row) {
    for (let x = left + (i % 2 ? pitch / 2 : pitch); x < right - .12; x += pitch) {
      strip(m, x, y, .027, Math.min(row, high - y), z + .024, '#8a8175', shade);
    }
    strip(m, (left + right) / 2, y, right - left, .024, z + .024, '#9b9386', shade);
  }
}

function entrance(m, stone, cap) {
  const glow = { rough: .36, metal: .14, glow: .74 };
  stairs(m, -7.12, 7.12, .04, 5.18, 2.78, stone, 16, -2.78);
  m.box(-7.7, 7.7, -3.05, 0, -9.33, .04, stone, 'flrt');
  for (const s of [-1, 1]) {
    const x = s * 7.23;
    m.box(x - .48, x + .48, 0, 9.39, -1.36, 0, stone, 'fblrt');
    stoneCourses(m, x - .48, x + .48, .28, 9.3, 0, .31, 1.03);
    m.box(x - .46, x + .46, 5.18, 9.39, -9.39, -1.36, stone, 'blru');
    m.box(x - .86, x + .86, 0, 8.56, -8.94, -7.19, stone);
    m.box(s * 7.57 - .403, s * 7.57 + .403, -3.02, .43, -.01, 5.29, stone, 'flrt');
    m.box(s * 3.83 - .59, s * 3.83 + .59, 0, 8.18, -9.35, -8.67, stone);
    strip(m, s * 5.65, .13, 2.44, 6.98, -9.22, '#2e444d', { ...metal, glow: -.23 });
    if (!m.fine) continue;
    for (let j = 1; j <= 6; j++) strip(m, x + s * .36, 1 + j, .052, .34, .067, '#eefaff', glow);
  }
  arch(m, 0, 6.75, 0, 5.36, 1.72, 9.39, 1.36, stone);
  m.box(-7.74, 7.74, 8.16, 9.39, -9.39, -1.36, cap, 'tu');
  m.box(-7.74, 7.74, 9.29, 9.39, -1.36, 0, stone, 't');
  m.box(-3.25, 3.25, 3.23, 8.28, -9.36, -8.92, stone, 'frlu');
  glassDoors(m, face(0, -8.96, 0, 1), -3.22, 3.22, .02, 3.17, .068, 2, { tone: '#253a48', steel: '#53585b', glow: -.26 });
  curtain(m, front, -1.92, 1.92, 4.65, 6.96, -8.874, { row: 1.13, bay: 1.23, frame: mullion, tones: ['#374b50', '#37505b'] });
  if (m.fine) {
    roofArray(m, -6.45, 6.45, -7.86, -1.23, 9.52, 7, 3);
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * 1.84;
      solid(m, [[x - .79, 8.135, -1.5], [x + .79, 8.135, -1.5], [x + .79, 8.135, -7.9], [x - .79, 8.135, -7.9]], '#c7e2ee', glow, [0, -1, 0]);
    }
    stoneCourses(m, -6.75, 6.75, 7.89, 9.34, 0, .3, 1.19);
  }
}

// 서쪽 네 칸, 동쪽 세 칸. 위는 얕은 아치, 아래는 수평 인방.
function arcade(m, side, stone, cap) {
  const east = side === 1;
  const a = east ? 10.46 : -40.02, b = east ? 33.98 : -10.39;
  const n = east ? 3 : 4, p = (b - a) / n;
  m.box(a, b, -4.34, -.06, -14.79, -7.2, stone, 'flrt');
  m.box(a, b, 3.17, 5.33, -12.39, -7.2, stone, 'flrtu');
  m.box(a, b, 8.07, 9.19, -13.87, -7.2, stone, 'flrtu');
  m.box(a, b, 5.34, 8.06, -13.84, -10.31, cap, 'lrt');
  m.box(a, b, 8.99, 9.15, -13.87, -7.1, stone, 'flrt');
  for (let i = 0; i <= n; i++) {
    const x = a + p * i;
    m.box(x - .526, x + .526, -.05, 8.13, -10.78, -7.2, stone, 'flr');
    stoneCourses(m, x - .52, x + .52, .11, 8.08, -7.2, .303, 1.24);
    if (i === n) break;
    const lo = x + .526, hi = x + p - .526;
    arch(m, x + p / 2, p / 2 - .526, -7.2, 6.96, .54, 8.07, .68, stone);
    for (const [low, high, z] of [[-.03, 3.2, -10.24], [5.32, 7.57, -7.96]]) {
      curtain(m, front, lo, hi, low, high, z, { bay: 1.13, row: 1.24, frame: mullion, tones: ['#364954', '#3d545b', '#4a5c62'], lit: .36 });
    }
    if (!m.fine) continue;
    stoneCourses(m, lo, hi, 3.25, 5.32, -7.2, .34, 1.12);
    for (const u of [lo + .5, hi - .5]) strip(m, u, 7.83, .077, .18, -7.13, '#e1f4ff', { ...metal, glow: 1.41 });
  }
}

function wings(m, stone, cap) {
  const b = 7.48, z = -13.68;
  const row = (s, low, sill, head, top, end, n, back) => {
    const l = s < 0 ? -end : b, r = s < 0 ? -b : end;
    m.box(l, r, low, top, back, z - .81, stone, 'blrt');
    m.box(l, r, low, sill, z - .81, z, stone, 'flrt');
    m.box(l, r, head, top, z - .81, z, stone, 'flrtu');
    recesses(m, front, l, r, [[sill, head]], n, z, stone, { clear: 2.86, panes: 3, rail: 0, depth: .47, tones: ['#36525f', '#2f4c58', '#344e58'], frame: mullion, lit: .48 });
    if (!m.fine) return;
    for (let i = 0; i < n; i++) {
      const x = l + (r - l) * (i + .5) / n;
      m.box(x - 1.56, x + 1.56, sill - .147, sill + .019, z - .56, z + .19, cap, 'flrtu');
      if (n === 6) {
        const point = (u, v, w) => [x + u, head + v, z + w];
        m.poly([point(-1.7, .14, .39), point(1.7, .14, .39), point(0, .69, .39)], stone, dir);
        for (const sign of [-1, 1]) m.poly([point(0, .69, .39), point(sign * 1.7, .14, .39), point(sign * 1.7, .14, 0), point(0, .69, 0)], cap, up);
        m.box(x - 1.77, x + 1.77, head - .014, head + .134, z - .15, z + .47, stone, 'flrtu');
      }
      strip(m, x, low + .29, .087, .48, z + .043, '#859194');
    }
  };
  for (const s of [-1, 1]) {
    row(s, 8.91, 10.61, 11.71, 13.38, 39.42, 8, -18.98);
    row(s, 13.38, 13.99, 15.78, 17.94, 35.53, 7, -22.58);
    row(s, 17.94, 18.14, 19.87, 22.35, 31.64, 6, -26.13);
    m.box(Math.min(4.36 * s, b * s), Math.max(4.36 * s, b * s), 8.33, 26.91, -23.74, z - .13, cap, 'lrt');
    curtain(m, front, s < 0 ? -b : 4.36, s < 0 ? -4.36 : b, 8.45, 22.35, z, { tones: blues, row: 1.37, frame: mullion });
  }
  m.box(-27.57, 27.57, 22.35, 26.95, -26.1, -13.86, cap, 'blrt');
  curtain(m, front, -27.57, 27.57, 22.35, 26.93, -13.78, { bay: 1.42, row: 1.54, frame: mullion, tones: blues });
}

function tower(m, stone, light, cap) {
  const night = { rough: .52, metal: .17, glow: .68 };
  const behind = -16.52;
  m.box(-4.45, 4.45, 7.82, 26.63, behind, -9.08, light);
  for (const s of [-1, 1]) {
    const x = s * 3.71;
    m.box(x - .673, x + .673, 7.81, 26.72, -9.39, -8.68, stone, 'flr');
    stoneCourses(m, x - .67, x + .67, 9.11, 26.16, -8.68, .417, 1.51);
    const u = s * 2.46;
    m.box(u - .564, u + .564, 8, 26.45, -9.12, -8.83, light, 'flr');
    m.box(x - .48, x + .48, 27.04, 28.14, -10.41, -9.15, light);
    if (m.fine) railing(m, [s * 3.23, 27.07, -9.51], [s * 3.23, 27.07, -14.81], 1, '#a8a8a7', .35);
  }
  curtain(m, front, -1.91, 1.91, 8.31, 24.19, -8.987, { frame: mullion, tones: blues, bay: 1.26, row: 1.34, line: .079 });
  m.box(-3.11, 3.11, 24.19, 26.36, -9.14, -8.8, light);
  m.box(-4.66, 4.66, 26.46, 27.08, behind, -8.42, stone);
  if (m.fine) {
    for (let j = -11; j <= 11; j++) {
      const x = j * .381;
      m.box(x - .11, x + .11, 25.58, 26.51, -9.14, -8.631, light, 'flru');
    }
    railing(m, [-3.32, 27.07, -9.53], [3.32, 27.07, -9.53], 1, '#918e89', .282);
  }
  for (const [lo, hi, w, z, sill, peak] of [[27.08, 32.3, 3.31, -10.11, 27.27, 30.97], [32.3, 35.35, 2.57, -10.34, 32.37, 34.48]]) {
    m.box(-w, w, lo, hi - .22, behind, z, light);
    m.box(-w - .38, w + .38, hi - .4, hi, behind - .29, z + .43, cap);
    const black = lo > 30;
    const faces = [face(0, z, 0, 1), face(-w, (z + behind) / 2, -1, 0)];
    for (const [i, f] of faces.entries()) {
      const limit = i ? (z - behind) * .5 : w;
      const clear = black ? 1.32 : 1.38;
      lancet(m, f, 0, sill, clear, peak, .175, stone, { rise: clear / 2, lip: .181, n: 6, bars: black ? 0 : 2, mullion: false, tone: black ? '#161618' : '#416381' });
      for (const s of [-1, 1]) {
        const x = s * (limit + .97) / 2;
        panel(m, f, x - (limit - .97) / 2, x + (limit - .97) / 2, lo + .04, hi - .41, .077, '#dedad0', night);
        if (!m.fine) continue;
        const u = limit - .39;
        for (let y = lo; y < hi - .61; y += .29) {
          m.slab(f, s * u - .32, s * u + .32, y, y + .243, .13, .294, stone);
        }
      }
      if (m.fine) m.slab(f, -.204, .204, peak - .045, peak + .49, .11, .52, cap);
    }
  }
  // 지붕은 곡선으로 부풀었다가 끝에서 다시 좁아진다. 그 위의 작은 지붕과 장대는 따로 세운다.
  const green = { rough: .43, metal: .42, glow: .31 }, mid = -13.26;
  const a = [[35.29, 3.01], [35.48, 2.85], [36.23, 2.44], [37.13, 2.17], [37.74, 2.05], [38.07, 1.76], [38.25, .83]];
  const corner = (i, y, r) => [[-r, y, mid + r], [r, y, mid + r], [r, y, mid - r], [-r, y, mid - r]][i];
  const profile = m.fine ? a : [a[0], a[3], a.at(-1)];
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    for (let j = 1; j < profile.length; j++) {
      const [y, r] = profile[j - 1], [h, t] = profile[j];
      const p = corner(i, y, r), q = corner(k, y, r), u = corner(i, h, t), v = corner(k, h, t);
      const aim = [p[0] + q[0], 1, p[2] + q[2] - 2 * mid];
      solid(m, [p, q, v, u], '#6c998c', green, aim);
      if (!m.fine) continue;
      for (let n = 0; n < 10; n++) {
        const pos = (b, c) => b.map((x, id) => x + (c[id] - x) * n / 10 + (id === 1 ? .026 : aim[id] * .008));
        ribbon(m, pos(p, q), pos(u, v), .074, aim, '#416e63', green);
      }
    }
  }
  m.box(-.84, .84, 38.22, 38.32, mid - .84, mid + .84, cap);
  for (const x of [-.49, .49]) for (const z of [mid - .49, mid + .49]) {
    if (m.fine) strut(m, [x, 38.3, z], [x, 39.81, z], .146, '#545a58', metal);
    else m.box(x - .079, x + .079, 38.28, 39.81, z - .079, z + .079, stone, 'flr');
  }
  tube(m, 0, mid, .889, .889, 39.71, 40.28, '#475d5b', green, m.fine ? 12 : 5);
  tube(m, 0, mid, .814, .165, 40.28, 41.55, '#7aa498', green, m.fine ? 12 : 5);
  strut(m, [0, 41.38, mid], [0, 45.96, mid], .113, '#878d84', metal);
}

function grounds(m, stone) {
  const shrub = { rough: .86, metal: .02 };
  for (const s of [-1, 1]) {
    const x = s * 14.16;
    m.box(x - 6.04, x + 6.04, -3.78, .34, -4.21, .48, stone);
    m.box(x - 6.14, x + 6.14, .27, .55, -4.31, .55, stone, 'flrt');
    m.box(x - 1.24, x + 1.24, .51, 1.08, -2.93, -.39, stone);
    if (!m.fine) continue;
    const plant = (x, z, y, w, h, col) => {
      const rings = [[0, .81], [.48, 1], [.78, .84], [.94, .43]].map(([a, r]) =>
        Array.from({ length: 9 }, (_, k) => [x + w * r * Math.sin(k * Math.PI * 2 / 9), y + h * a, z + w * r * Math.cos(k * Math.PI * 2 / 9)]));
      roundedSkin(m, rings, col, shrub, [x, y + h, z]);
    };
    for (let i = 0; i < 6; i++) {
      plant(s * (9.17 + 1.94 * i), 1.38, -1.59, 1.19, i % 2 ? 1.95 : 2.37, i % 2 ? '#637442' : '#556738');
      plant(s * (9.21 + 1.95 * i), 3.21, -2.54, 1.33, 1.58, '#717844');
    }
  }
}

export function hanyangMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-rough', '#c3baac', .43, .41);
  const light = m.finish('stone-large', '#dbd6ca', .19, .14);
  const cap = m.finish('concrete', '#c1bdb5', .27, .13);
  m.box(-7.7, 7.7, -2.59, 9.41, -16, -9.51, light, 'fblr');
  m.box(-28.86, 28.86, -4.54, 22.31, -32.98, -14.69, light);
  m.box(-18.43, 18.43, -.1, 10.05, -44.11, -32.95, cap);
  m.box(-40.01, 39.98, -4.54, 9, -19.03, -13.71, stone);
  m.box(-33.02, 36.48, -3.97, 13.33, -26.06, -18.93, light);
  for (const s of [-1, 1]) {
    m.box(Math.min(7.63 * s, 10.8 * s), Math.max(7.63 * s, 10.8 * s), -3.51, 9.12, -13.72, -9.56, stone, 'lrt');
    strip(m, s * 9.17, .02, 3.02, 8.49, -9.49, '#324b54', metal);
    arcade(m, s, stone, cap);
  }
  stairs(m, 20.17, 33.79, -7.1, 8.29, 2.49, stone, 14, -2.54);
  entrance(m, stone, cap);
  wings(m, light, cap);
  tower(m, stone, light, cap);
  grounds(m, stone);
  if (m.fine) {
    parapet(m, -27.64, 27.64, -26.13, -13.648, 26.95, 27.29, .205, '#d5d5cf');
    for (const x of [-23.96, -1.41]) {
      for (const z of [-32.13, -29.37]) chillers(m, x, x + 12.71, z, z + 2.54, 22.31, 1.18, 2.62);
      parapet(m, x - .4, x + 13.12, -32.64, -26.37, 22.31, 23.63, .165, '#96958e');
    }
  }
  return m.build('Hanyang University Administration Building');
}
