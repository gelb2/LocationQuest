// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울어린이대공원-꿈마루)
import { Mason, face } from '../mason.js';
import { curtain } from '../curtain.js';
import { letters } from '../letters.js';
import { drum, glassDoors, panel, ribbon, roofArray, solid, stairs, storey, tube } from './parts-large.js';

const front = face(0, 0, 0, 1), right = face(0, 0, 1, 0);
const rail = '#788ba0', steel = { metal: .37, rough: .46 }, dark = '#383738';
const rust = '#693d30', blue = ['#293940', '#343f44', '#324046'];
const glass = { bay: 1.42, row: 2.57, tones: blue, frame: '#2b3031', rooms: 'quiet' };
const x0 = -8.05, x1 = 10.26, tail = -51.33;
const piers = [-7.5, -43.57];

// 모서리의 보는 끝을 막지 않는다. 앞에서 안쪽의 짙은 네 면이 보인다.
function endBeam(m, x, y, z, stone, shade) {
  const w = .42, h = 1.39;
  m.box(x - w, x + w, y, y + h, z - 1.74, z, stone, m.fine ? 'blrtu' : 'fblrtu');
  if (!m.fine) {
    panel(m, front, x - .22, x + .22, y + .36, y + 1.05, z + .023, '#49483e', steel);
    return;
  }
  for (const s of [-1, 1]) {
    const side = x + s * .32;
    m.box(side - .1, side + .1, y, y + h, z - .84, z, stone, 'f' + (s < 0 ? 'r' : 'l'));
  }
  m.box(x - .22, x + .22, y + 1.05, y + h, z - .84, z, stone, 'fu');
  m.box(x - .22, x + .22, y, y + .36, z - .84, z, stone, 'ft');
  m.box(x - .22, x + .22, y + .36, y + 1.05, z - .86, z - .84, shade, 'f');
}

function stains(m, f, a, b, y, top, d) {
  if (!m.fine) return;
  const count = Math.floor((b - a) * 5);
  for (let j = 0; j < count; j++) {
    const t = (j * 347 % 43) / 43, u = a + (j + .25) * (b - a) / count;
    const hue = ['#aca89c', '#858073', '#c9c1b2', '#736e60', '#a5a194'][j % 5];
    if (!(j % 3)) continue;
    m.leaf(f, [[u, top, d], [u + .041 + .115 * t, top, d], [u + .06, y + .28 * t, d], [u + .01, y + .69 * t, d]], hue, { rough: .92 });
  }
}

function landing(m, top, stone, shade) {
  const z = top ? -1.19 : 0, y = top ? 9.49 : 5.07, h = top ? 10.87 : 6.2;
  const f = face(0, z, 0, 1);
  for (const x of [x0 + .42, x1 - .42]) endBeam(m, x, top ? 9.73 : 5.59, z + .53, stone, shade);
  m.box(x0 + .84, x1 - .84, y, h, z - .62, z, stone);
  m.box(x0, x1, y + .21, h, tail, z - .62, stone, 'blrtu');
  m.box(x0 + .73, x1 - .73, y + .06, y + .19, z - .65, z, shade, 'u');
  stains(m, f, x0 + .86, x1 - .86, y, h, .012);
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 : x1;
    m.box(x - .16, x + .16, y + .12, h + .19, tail, z - 1.21, stone, 'blrtu');
    const side = face(x + s * .16, 0, s, 0);
    stains(m, side, s === 1 ? 1.45 - z : tail, s === 1 ? -tail : z - 1.45, y + .12, h + .19, .014);
    if (m.fine) {
      for (let i = 0; i < 44; i++) {
        const u = s * (i * 1.126 + 2.44);
        panel(m, side, u, u + .016, y + .13, h + .18, .023, '#76736c', steel);
      }
    }
  }
  if (m.fine) {
    for (let i = 0; i < 12; i++) {
      const x = -6.24 + 1.34 * i;
      m.box(x - .18, x + .18, y - .067, y + .22, tail + .6, z - .6, shade, 'blruf');
    }
    for (let i = 0; i < 7; i++) {
      const q = -4.56 - i * 7.07;
      m.box(x0 + .73, x1 - .73, y - .24, y + .19, q - .26, q + .26, shade, 'fblru');
    }
  }
  if (top) {
    for (const x of [.19, 4.24, 8.22]) {
      for (const [a, b, n] of [[-49.31, -30.25, 17], [-28.53, -4.01, 22]]) {
        roofArray(m, x - 1.43, x + 1.43, a, b, h + .246, 3, n, '#384a53');
        if (m.fine) for (let j = 0; j < n; j++) {
          const v = a + (j + .5) * (b - a) / n;
          m.box(x - 1.11, x + 1.11, h, h + .235, v - .043, v + .043, shade, 'fb');
        }
      }
    }
  } else {
    guard(m, f, x0 + .92, x1 - .92, -.43, h);
    for (const s of [-1, 1]) {
      for (const [a, b] of [[.52, 6.16], [8.95, 42.1], [45.06, 51.2]]) {
        guard(m, face(s > 0 ? x1 : x0, 0, s, 0), s > 0 ? a : -b, s > 0 ? b : -a, -.29, h);
      }
    }
  }
}

function guard(m, f, a, b, d, y) {
  panel(m, f, a, b, y + .42, y + .88, d, rail, steel);
  panel(m, f, a, b, y + .88, y + .96, d + .035, '#c0c6c0', steel);
  const n = Math.ceil((b - a) / 2.74);
  for (let i = 0; i <= n; i++) {
    const u = a + (b - a) * i / n;
    panel(m, f, u - .11, u + .11, y, y + .93, d - .04, '#8f9593', steel);
  }
  if (!m.fine) return;
  for (let u = a; u < b; u += .135) {
    panel(m, f, u, u + .029, y + .035, y + 1.03, d - .14, '#4e514e', steel);
  }
  panel(m, f, a, b, y + 1.01, y + 1.06, d - .14, dark, steel);
}

function columns(m, stone, shade, brick) {
  for (const z of piers) {
    for (const s of [-1, 1]) {
      const x = s < 0 ? -8.09 : 10.44;
      for (const offset of [-.96, .96]) {
        const q = z + offset;
        m.box(x - .65, x + .65, s > 0 ? -2.82 : -1.42, 12.42, q - .47, q + .47, stone);
        if (!m.fine) continue;
        for (const t of [-1, 1]) {
          const outer = face(x + t * .65, q, t, 0);
          for (let i = -5; i <= 5; i++) {
            const u = .082 * i;
            panel(m, outer, u, u + .019, -.8, 12.41, .019, '#81796d', steel);
          }
        }
        const f = face(x, q + .47, 0, 1);
        for (let i = -7; i <= 7; i++) {
          const u = .085 * i;
          panel(m, f, u, u + .026, -.8, 12.41, .019, '#7c7469', steel);
        }
        for (const y of [2.32, 4.61, 6.82, 8.69, 10.37]) panel(m, f, -.64, .64, y, y + .031, .026, '#766e63', steel);
      }
      m.box(x - .4, x + .4, 10.93, 11.21, z - .51, z + .51, shade);
    }
  }
  m.box(-6.53, -3.43, -1.56, 9.3, -39.47, -12.75, brick);
  m.box(-7.62, 9.88, -1.86, 5.16, -44.32, -41.91, stone);
  m.box(11.56, 14.06, -2.92, 5.75, -9.21, -6.01, m.finish('metal-cassette', rust, .58, .7));
  m.box(-6.71, -6.09, 10.85, 12.99, -6.77, -6.42, m.finish('concrete', '#e3e0d4'));
  const f = face(0, -10.31, 0, 1);
  m.box(-6.61, -4.42, -.95, 5.13, -15.6, -9.65, shade);
  curtain(m, f, -4.4, 7.77, 0, 4.97, 0, glass);
  glassDoors(m, f, -2.01, 4.27, 0, 2.67, .31, 2, { tone: '#263133', steel: '#494743' });
  const side = face(7.77, 0, 1, 0);
  for (const [a, b] of [[10.31, 15.58], [15.58, 30.55], [30.55, 41.91]]) {
    curtain(m, side, a, b, .04, 4.95, 0, glass);
    if (a > 28) curtain(m, side, a, b, 6.22, 9.39, -.76, glass);
  }
  if (!m.fine) return;
  for (const z of [-8.27, -41.69]) {
    for (let j = -30; j <= 30; j++) {
      const u = 1.15 + j * .216;
      panel(m, face(0, z, 0, 1), u - .015, u + .015, 6.2, 7.37, 0, dark, steel);
    }
    panel(m, face(0, z, 0, 1), -5.38, 7.68, 7.31, 7.39, .012, dark, steel);
  }
}

function creeper(m) {
  const colors = ['#536329', '#5d742e', '#485729', '#76833d', '#344628'];
  // 입구 오른쪽 기둥부터 보에 걸쳐 있는 담쟁이. 뒤의 콘크리트를 남겨 줄기가 끊기는 곳도 보이게 한다.
  const edge = face(0, -5.98, 0, 1), side = face(11.17, 0, 1, 0);
  const line = (f, v, a, b, k) => {
    const count = m.fine ? Math.ceil((b - a) / .27) : 3;
    for (let i = 0; i < count; i++) {
      const seed = k * 41 + i * 17, length = .31 + (seed % 7) * .027;
      const p = a + (b - a) * i / count, q = p + (b - a) / count;
      const l = p - length * .46, r = q + length * .39, h = .072 + (seed % 11) / 75;
      m.leaf(f, [[v - length, l, h], [v + .05, p - .28, h + .09], [v + length, p, h],
        [v + length * .76, r, h], [v - .081, q + .23, h + .09], [v - length, q, h]], colors[seed % 5], { rough: .93 });
    }
  };
  for (let j = 0; j < 4; j++) {
    line(edge, 9.68 + j * .48, .08, 11.6 + j * .35, j);
    line(side, 6.33 + j * .58, .12, 12.1 - j * .22, j + 6);
  }
  for (let j = 0; j < 3; j++) line(front, 8.62 + j * .5, 5.01 + j * .09, 5.74 + j * .27, 13 + j);
}

function naturalStone(m, x, z, r, bottom, top, rock, cap) {
  const n = m.fine ? 32 : 12;
  drum(m, x, z, r, r, bottom, top, rock, n);
  m.floor(Array.from({ length: n }, (_, i) => [x + r * Math.sin(2 * Math.PI * i / n), z + r * Math.cos(2 * Math.PI * i / n)]), top, cap);
  if (!m.fine) return;
  const colors = ['#96714d', '#9f825d', '#ae8761', '#71573e', '#cfaa7b', '#a89170', '#685644'];
  const steps = Math.round(Math.PI * r / .32);
  for (let row = 0; row < 10; row++) {
    const y = bottom + (top - bottom) * (row + .5) / 10;
    for (let j = 0; j < steps; j++) {
      const seed = ((j + 32) * 109 * (row + 1) + row * 307 + j ** 3) % 971, a = Math.PI * (j + (row % 2) * .48 + seed % 4 * .05) / steps;
      const f = face(x, z, Math.sin(a), Math.cos(a)), w = Math.PI * r / steps * .458;
      const h = .051 * (top - bottom) * (.83 + seed % 6 * .056);
      m.sheet(f, [[-w, y - h * .64, r + .017], [-w * .31, y - h, r + .023], [w * .91, y - h * .64, r + .05],
        [w, y + h * .41, r + .054], [w * .43, y + h, r + .071], [-w * .7, y + h * .86, r + .053]],
      m.finish('stone-large', colors[seed % colors.length], .4, .21));
    }
  }
}


function west(m, cap, stone) {
  // 지형을 따라 내려가는 반대쪽 단과 바깥 계단. 꺾이는 모서리는 건물 윤곽에서 잰 좌표다.
  const round = [[-12.1, -9.72], [-11.82, -24.21], [-13.94, -24.29], [-14.11, -22.22],
    [-15.9, -21.85], [-17.16, -22.88], [-17.51, -24.59], [-15.9, -27.09], [-17.57, -28.52],
    [-19.43, -26.43], [-22.21, -26.76], [-23.84, -27.88], [-24.51, -30.3], [-23.81, -34.2],
    [-19.98, -34.2], [-19.98, -52.9], [-7.61, -52.9], [-7.61, -9.72]];
  storey(m, round, -1.1, 2.33, stone, cap);
  for (const [x, z, r] of [[-20.76, -30.51, 2.94], [-14.79, -24.69, 2.18]]) {
    drum(m, x, z, r, r, 2.27, 2.86, stone, m.fine ? 24 : 9);
    m.floor(Array.from({ length: m.fine ? 24 : 9 }, (_, i) => {
      const a = Math.PI * 2 * i / (m.fine ? 24 : 9);
      return [x + r * Math.cos(a), z + r * Math.sin(a)];
    }), 2.86, cap);
  }
  m.box(-12.31, -7.47, 2.3, 5.86, -39.9, -17.94, stone);
  stairs(m, -19.66, -9.27, -32.01, 2.1, .96, stone, 6, 2.33);
  if (!m.fine) return;
  m.box(-12.12, -10.95, 2.27, 5.07, -15.96, -9.57, stone, 'bfl');
  m.box(-9.15, -6.74, 2.27, 5.07, -15.96, -9.57, stone, 'bfl');
  stairs(m, -11.97, -6.89, -15.16, 4.96, 2.54, stone, 15, 2.334);
}

function portal(m, stone, cap) {
  const low = m.finish('stone-large', '#857965', .38, .41);
  m.box(-7.53, -4.55, -.17, 5.13, -12.78, -7.48, low);
  m.box(-9.26, -8.21, -.72, 4.43, -17.7, -8.19, stone);
  m.box(-15.96, -8.6, 3.75, 4.36, -16.16, -14.69, stone);
  m.box(-15.65, -14.74, -1.19, 3.91, -16, -14.81, cap);
  m.box(-13.61, -7.63, 3.24, 3.75, -16.13, -14.4, cap);
  for (const s of [-1, 1]) {
    const x = s > 0 ? 9.21 : -7.05;
    const lift = (z, y) => [x + s * (z + .54) * .62, y, z];
    const a = lift(-.54, 6.47), b = lift(.49, 7.75);
    ribbon(m, a, b, .247, [0, 0, 1], rail, steel);
    ribbon(m, a, b, .226, [s, 0, 0], rail, steel);
    if (m.fine) {
      panel(m, front, x - .097, x + .097, 6.31, 7.08, -.49, rail, steel);
      m.bar(front, b[0], b[1], b[2], [.192, .221, .34], rail, steel);
    }
  }
}

function promenade(m, stone, cap) {
  const rock = m.finish('stone-large', '#7f6249', .43, .39), copper = m.finish('metal-cassette', rust, .42, .31);
  m.box(7.63, 18.5, -3.41, -.25, -40.92, -17.9, rock, 'fblrt');
  m.box(18.43, 21.62, -3.26, -.14, -38.53, -35.62, rock);
  m.box(18.47, 21.34, -3.19, -.11, -23.14, -20.03, rock);
  naturalStone(m, 20.03, -21.58, 3.48, -3.37, .31, rock, cap);
  naturalStone(m, 21.42, -37.49, 3.26, -3.38, .32, rock, cap);
  naturalStone(m, 11.23, -30.54, 3.1, -2.98, 2.71, rock, cap);
  tube(m, 21.42, -37.49, 3.36, 3.36, .33, 1.52, rust, steel, m.fine ? 32 : 12);
  const circle = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + r * Math.sin(2 * Math.PI * i / n), z + r * Math.cos(2 * Math.PI * i / n)]);
  m.floor(circle(21.42, -37.49, 3.36, m.fine ? 32 : 12), 1.52, copper);
  if (m.fine) {
    for (let j = 0; j < 4; j++) {
      const a = 1.37 + (j - 1.5) * .207;
      const f = face(21.42, -37.49, Math.sin(a), Math.cos(a));
      letters(m, f, 'CAFE'[j], 0, .92, 3.42, .59, '#efebe0', { finish: { ...steel, glow: -.55 } });
    }
  }
  // 지면에서 현관 층으로 오르는 비탈길. 바깥쪽 난간도 바닥과 같은 경사다.
  const ramp = (t, v, h) => [19.44 - 5.2 * t + v, -1.71 + 1.79 * t + h, -7.3 - 12.05 * t];
  for (const [y, h] of [[0, 1], [-.32, -1]]) m.poly([ramp(0, -1.19, y), ramp(0, 1.19, y), ramp(1, 1.19, y), ramp(1, -1.19, y)], cap, [0, h, 0]);
  for (const s of [-1, 1]) {
    const outer = s * 1.19;
    m.poly([ramp(0, outer, -.32), ramp(1, outer, -.32), ramp(1, outer, .86), ramp(0, outer, .86)], stone, [s, 0, -.43 * s]);
    m.poly([ramp(0, outer, .86), ramp(1, outer, .86), ramp(1, s * .96, .86), ramp(0, s * .96, .86)], cap, [0, 1, 0]);
    if (m.fine) for (let j = 0; j < 22; j++) {
      const a = j / 22, v = s * 1.207;
      ribbon(m, ramp(a, v, -.32), ramp(a, v, .86), .024, [s, 0, -.43 * s], '#796e60', steel);
    }
  }
  if (m.fine) {
    // 흰색 조형물은 두 끝의 높이가 다르고 가운데가 비었다.
    const sign = m.finish('concrete', '#ece9d8', .16, .23);
    const x = 24.52, z = -26.69;
    m.box(x - .47, x + .47, -3.24, -2.11, z - .48, z + .48, copper);
    m.box(x - .22, x + .22, -2.11, -1.39, z - 1.14, z + 1.14, sign);
    for (const s of [-1, 1]) {
      const q = z + s * .942;
      m.block([x - .22, x + .22, q - .18, q + .18], -1.41,
        [x - .13, x + .13, q - .074, q + .074], s > 0 ? 1.08 : 2.56, sign, 'fblrt');
    }
  }
}

function gardens(m, stone, cap) {
  // 항공사진에서 남동쪽으로 길게 뻗어 있는 두 화단은 가운데 산책로를 비운다.
  const soil = m.finish('concrete', '#68624c', .47, .55);
  const green = ['#5b7038', '#637847', '#657c3f', '#405e2f', '#637139'];
  for (const x of [-15.44, 3.03]) {
    const z0 = -82.05, z1 = -53, y = x < 0 ? 1.44 : .21;
    m.box(x - 4.38, x + 4.38, -1.47, y, z0, z1, stone);
    m.box(x - 4.14, x + 4.14, y, y + .32, z0 + .21, z1 - .22, soil);
    for (let i = 0; i < 9; i++) {
      const z = z0 + 1.56 + 3.18 * i, high = y + .56 + i % 3 * .071;
      const turf = m.finish('concrete', green[i % green.length], .49, .23);
      m.box(x - 4, x + 4, y + .29, high, z - 1.12, z + 1.12, turf);
      if (!m.fine) continue;
      for (let j = 0; j < 12; j++) {
        const u = x - 3.66 + j * .66, a = y + .78 + ((j * 37 + i * 49) % 17) * .017;
        const hedge = m.finish('concrete', green[(j * 23 + i) % green.length], .48, .35);
        m.block([u - .36, u + .38, z - 1.08, z + 1.08], high - .01, [u - .27, u + .26, z - .71, z + .73], a, hedge, 'fblrt');
      }
    }
  }
  m.box(-10.98, -1.39, -1.84, .38, -64.29, -51.33, cap);
  stairs(m, -7.41, -4.92, -53.15, 1.96, 1.47, stone, 8, .39);
}

export function dreamHall(lib, place) {
  const m = new Mason(lib, place);
  const stone = m.finish('concrete', '#a29883', .74, .69), shade = m.finish('concrete', '#6d695e', .57, .63);
  const brick = m.finish('brick', '#754a39', .43, .49);
  const cap = m.finish('concrete', '#aea899', .31, .43);
  m.box(-7.65, 10.36, -2.35, 0, -51.29, -.18, cap);
  for (const top of [true, false]) landing(m, top, stone, shade);
  columns(m, stone, shade, brick);
  promenade(m, stone, cap);
  gardens(m, stone, cap);
  portal(m, stone, cap);
  west(m, cap, stone);
  creeper(m);
  const text = { thick: .178, gap: .134, finish: { ...steel, glow: -.76 } };
  letters(m, front, '꿈마루', 1.16, 5.63, .147, .492, '#f3f1e6', text);
  letters(m, right, '꿈마루', 33.31, 10.43, 10.51, 1.01, '#e7e3d8', text);
  return m.build('Ggummaru, Seoul Children’s Grand Park');
}
