// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#한양대학교-박물관)
// 한양대학교 109관. 도로 쪽의 긴 외벽과 역사관 쪽 벽돌 출입구.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { parapet, railing } from '../curtain.js';
import { glassDoors, lancet, panel, ribbon, roofWell, roundedSkin, solid, stairs, strut } from './parts-large.js';

const metal = { rough: .49, metal: .34 }, stone = { rough: .86, metal: .02 };
const front = face(0, 0, 0, 1), west = face(0, 0, 1, 0), up = [0, 1, 0];
const glass = { rough: .19, metal: .31, glow: -.18 };

function courses(m, f, left, right, base, top, w, h, color) {
  if (!m.fine) return;
  for (let y = base + h; y < top - .02; y += h) panel(m, f, left, right, y, y + .016, w + .018, color, stone);
}

// 맞은편까지 실제로 통하는 벽돌 아치. 안쪽의 두 겹 쌓기와 돌출 모서리도 아치 중심에서 차례로 놓는다.
function tunnel(m, f, brick, tone, r, base, spring, rise, height, w, thick, backing = brick) {
  const n = m.fine ? 24 : 6, dir = [f.nx, 0, f.nz];
  const at = (i, offset = 0, depth = 0) => {
    const a = Math.PI * i / n;
    return [(r + offset) * Math.cos(a), spring + (rise + offset) * Math.sin(a), w + depth];
  };
  const cap = (p, h) => [p[0], h, w];
  for (let k = 0; k < n; k++) {
    const a = at(k), b = at(k + 1);
    m.sheet(f, [a, b, cap(b, height), cap(a, height)], backing);
    m.sheet(f, [a, b, at(k + 1, 0, -thick), at(k, 0, -thick)], brick, [-Math.cos((k + .5) * Math.PI / n), -.44, 0]);
    m.sheet(f, [at(k, 0, -thick), at(k + 1, 0, -thick), [b[0], height, w - thick], [a[0], height, w - thick]], brick, [0, 0, -1]);
    if (!m.fine) continue;
    for (const h of [0, .179]) {
      const y = h ? .137 : .09;
      m.leaf(f, [at(k, h, y), at(k + 1, h, y), at(k + 1, h + .162, y), at(k, h + .162, y)], tone[k % tone.length], stone);
      ribbon(m, m.on(f, ...at(k, h, y + .015)), m.on(f, ...at(k, h + .162, y + .015)), .022, dir, '#5c4c46', metal);
    }
  }
  for (const s of [-1, 1]) {
    m.slab(f, s * (r + .314) - .314, s * (r + .314) + .314, base, height, w - thick, w, backing, 'flrt');
    if (brick === backing) courses(m, f, s * (r + .314) - .313, s * (r + .314) + .313, base, height, w, .118, '#542e26');
    if (!m.fine) continue;
    for (const h of [.089, .262]) {
      const x = s * (r + h);
      m.slab(f, x - .082, x + .082, base, spring, w - .063, w + (h > .2 ? .14 : .098), brick);
    }
  }
}

function porch(m, wall, brick, cap) {
  const red = ['#804535', '#763d2f', '#8a4c3f'];
  const floor = 2.21;
  const f = face(.411, 0, 0, 1);
  tunnel(m, f, brick, red, 2.14, floor, 4.002, 1.997, 6.634, -.036, .675);
  for (const s of [-1, 1]) {
    tunnel(m, face(.411 + s * 3.083, -2.68, s, 0), brick, red, 2.056, floor, 4.009, 1.992, 6.63, -.05, .641);
  }
  m.box(-2.68, 3.51, 6.621, 6.85, -5.25, .019, cap);
  m.box(-7.13, 7.65, -.88, floor, -6.05, 3.28, cap, 'flrt');
  stairs(m, -6.86, 7.26, 3.279, 1.84, 1.26, cap, 7, .95);
  const clr = ['#9b9a94', '#a5a39a', '#85837f'];
  const hall = face(.411, -5.29, 0, 1);
  // 아치 안쪽까지 들어간 현관. 바깥 벽돌문의 가운데를 비워 유리문이 보인다.
  m.box(-2.1, 3.02, 2.2, 9.68, -7.27, -6.75, wall, 'f');
  tunnel(m, hall, wall, clr, 2.22, floor, 7.31, 2.21, 9.95, .023, 1.49);
  glassDoors(m, hall, -2.1, 2.1, floor, 3.31, -1.33, 2, { tone: '#344046', steel: '#504538', glow: -.28 });
  lancet(m, hall, 0, 5.51, 4.23, 9.33, -1.36, wall, { rise: 2.11, lip: .132, bars: 1, n: 7, tone: '#26303a' });
  for (const [l, r] of [[-7.07, -2.41], [3.22, 7.63]]) {
    m.box(l, r, .16, 10, -6.89, -5.26, wall, 'flr');
    courses(m, front, l, r, 2.36, 10, -5.26, .204, '#888880');
  }
  m.box(-7.07, 7.63, 9.94, 15.55, -6.92, -5.26, wall, 'flrt');
  courses(m, front, -7.07, 7.63, 9.96, 15.53, -5.26, .204, '#929188');
  panel(m, hall, -.483, .483, 9.52, 14.61, .12, '#474b48', metal);
  m.slab(hall, -.543, .543, 9.41, 10.49, .13, .39, cap);
  m.slab(hall, -.76, .76, 13.43, 15.99, 0, 1.028, cap);
  // 2025년 학교 사진에 보이는 현관 앞 투명 덮개와 흰 글씨.
  const arbor = face(-3.725, 4.17, 0, 1);
  const brown = '#684137', sign = { rough: .39, metal: .23, glow: .54 };
  if (!m.fine) {
    panel(m, arbor, -2.23, 2.23, 5.3, 5.59, .17, brown, metal);
    solid(m, [[-5.91, 5.42, -4.14], [-1.54, 5.42, -4.14], [-1.54, 5.42, 4.22], [-5.91, 5.42, 4.22]], '#b2cbc1', glass, up);
    for (const x of [-5.88, -1.56]) m.box(x - .09, x + .09, 1.58, 5.6, 4.01, 4.19, brick, 'flr');
    return;
  }
  const arch = (j, i, h = 0) => [-5.92 + 4.38 * i / 10, 5.08 + .451 * Math.sin(i * Math.PI / 10) + h, 4.17 - j * 1.234];
  for (let j = 0; j <= 7; j++) {
    for (let i = 0; i < 10; i++) {
      const p = arch(j, i), q = arch(j, i + 1);
      if (j) solid(m, [p, q, arch(j - 1, i + 1), arch(j - 1, i)], '#aed2c9', glass, up);
      ribbon(m, arch(j, i, -.041), arch(j, i + 1, -.041), .086, [0, 0, 1], '#d1d4c8', metal);
    }
    if (j % 3) continue;
    for (const i of [0, 10]) {
      const [x, y, z] = arch(j, i);
      strut(m, [x, j ? 2.17 : 1.44, z], [x, y + .43, z], .186, brown, metal);
    }
  }
  m.slab(arbor, -2.21, 2.21, 5.29, 5.57, -.139, .119, brick);
  letters(m, arbor, '한양대학교 박물관', -2.026, 5.569, .14, .428, '#f8f8ee', { gap: .088, finish: sign });
  letters(m, arbor, 'HANYANG UNIVERSITY MUSEUM', -.121, 5.39, .146, .108, '#e9f0ee', { gap: .071, finish: sign });
}

function street(m, wall, cap, concrete) {
  m.box(7.68, 8.1, -1.92, 15.75, -31.24, -19.28, concrete, 'rt');
  m.slab(west, 20.91, 30.31, 12.93, 13.87, 8.08, 9.34, wall);
  for (const y of [.55, 4.08, 7.56, 10.86]) m.slab(west, 20.98, 30.19, y, y + .733, 8.061, 8.26, cap);
  if (m.fine) {
    for (let i = 0; i < 101; i++) {
      const u = 20.93 + i * .091;
      m.slab(west, u, u + .042, .57, 13.33, 8.081, 8.195, concrete, 'fr');
    }
  }
  for (const d of [15.83, 35.18]) {
    const a = d - 5.053, b = d + 5.053;
    m.slab(west, a, b, -1.92, 15.55, 7.34, 8.94, wall, 'lrt');
    const w = 9.82;
    for (const [l, r] of [[a, d - 1.49], [d + 1.49, b]]) {
      m.slab(west, l, r, -1.92, 15.55, 8.918, w, wall, 'flrt');
      courses(m, west, l, r, -.48, 15.55, w, .204, '#969387');
    }
    lancet(m, west, d, -.82, 2.65, 9.71, 8.993, wall, { rise: 1.325, depth: .853, lip: .164, n: 10, bars: 0, mullion: false, tone: '#1f313d' });
    for (const [y, h] of [[.09, 1.61], [5.72, 7.115]]) {
      m.slab(west, d - 1.316, d + 1.316, y, h, 9.028, 9.51, cap, 'flrtu');
    }
    m.slab(west, d - 1.49, d + 1.49, 8.42, 15.55, 8.77, 8.912, wall);
    const n = m.fine ? 18 : 6;
    for (let i = 0; i < n; i++) {
      const p = k => [d + 1.49 * Math.cos(k * Math.PI / n), 8.385 + 1.49 * Math.sin(k * Math.PI / n), w];
      const x = p(i), y = p(i + 1);
      m.sheet(west, [x, y, [y[0], 10.08, w], [x[0], 10.08, w]], wall);
    }
    for (const s of [-1, 1]) {
      const u = d + s * .98;
      m.slab(west, u - .51, u + .51, 10.08, 15.55, 8.82, w, wall, 'flrt');
      courses(m, west, u - .504, u + .504, 10.08, 15.55, w, .204, '#969387');
    }
    m.slab(west, d - .53, d + .53, 9.72, 10.88, 8.95, w + .22, cap);
    m.slab(west, d - .83, d + .83, 13.42, 15.92, 8.95, w + .72, cap);
    panel(m, west, d - .46, d + .46, 10.72, 13.61, 9.104, '#555452', stone);
    if (!m.fine) continue;
    for (const h of [2.04, 4.34, 8.01, 8.58]) panel(m, west, d - 1.166, d + 1.166, h, h + .081, 9.097, '#121d20', metal);
    panel(m, west, d - .048, d + .048, 1.58, 8.57, 9.093, '#222c30', metal);
  }
  panel(m, west, 5.71, 7.73, 13.98, 15.106, 7.688, '#36454d', metal);
  if (m.fine) letters(m, west, '109', 6.041, 14.244, 7.723, .588, '#eeeedd', { finish: { ...metal, glow: .24 } });
}

function rear(m, brick, cap, wall) {
  const f = face(-4.63, -45.29, 0, -1);
  m.slab(f, -2.32, 2.38, -1.9, 15.55, -.92, -.61, wall);
  const width = 1.06;
  for (const s of [-1, 1]) {
    const x = s * 1.983;
    m.slab(f, x - .464, x + .464, -1.68, 3.31, -.79, 0, wall);
    courses(m, f, x - .464, x + .464, -1.64, 3.31, 0, .196, '#959284');
  }
  m.slab(f, -2.394, 2.399, 3.29, 15.55, -.81, 0, wall);
  courses(m, f, -2.394, 2.399, 3.29, 15.55, 0, .196, '#959284');
  m.slab(f, -2.26, 4.07, 3.48, 4.38, .019, 1.52, cap);
  tunnel(m, f, brick, ['#984e43', '#843f36', '#793b2d'], width, -1.08, 1.25, 1.06, 2.986, .032, .512, wall);
  m.slab(f, -1.53, 1.53, 2.986, 3.3, -.41, .009, wall);
  lancet(m, f, 0, 1.25, 2.12, 2.28, -.389, brick, { rise: .946, bars: 1, n: 7, depth: .239 });
  glassDoors(m, f, -1.033, 1.033, -1.083, 2.339, -.314, 1, { tone: '#2b3e47', steel: '#7e786c' });
  m.slab(f, -2.28, 2.16, -2.13, -1.065, -.714, 3.61, wall);
  for (const s of [-1, 1]) m.slab(f, s * 1.99 - .154, s * 1.99 + .154, -1.09, -.717, .128, 3.56, brick, 'flrt');
  if (!m.fine) return;
  const font = { thick: .102, gap: .17, finish: { rough: .418, metal: .43, glow: .34 } };
  letters(m, f, '박물관', 2.659, 3.916, 1.584, .338, '#faf7ec', font);
  letters(m, f, 'UNIVERSITY MUSEUM', 2.294, 3.624, 1.569, .119, '#f9f4e8', font);
  m.sheet(f, [[-.117, 2.288, .24], [.117, 2.288, .24], [.214, 2.952, .24], [-.214, 2.952, .24]], cap);
  railing(m, m.on(f, -1.92, -.854, .46), m.on(f, -1.92, -.854, 3.61), .593, '#817d78', 1.33);
}

function gardens(m, wall, cap) {
  m.box(6.64, 10.67, -.42, 2.31, -14.31, -4.28, wall, 'flrt');
  m.box(6.62, 10.69, 2.31, 2.42, -14.33, -4.25, cap, 'flrt');
  m.box(9.76, 11.54, -.92, .636, -27.56, -15.03, wall);
  m.box(9.91, 11.57, -1.58, .018, -38.41, -29.65, wall);
  if (!m.fine) return;
  const ring = (x, y, z, w, a = 0) => Array.from({ length: 9 }, (_, j) => {
    const t = j * Math.PI * 2 / 9;
    return [x + w * Math.sin(t), y, z + (w + a) * Math.cos(t)];
  });
  const plant = (x, y, z, w) => roundedSkin(m, [[-.027, .7], [.43, 1], [1.026, .84], [1.463, .428]].map(([h, k]) =>
    ring(x, y + h * w, z, k * w)), '#505d33', stone, [x, y + w * 1.58, z]);
  for (let i = 0; i < 6; i++) plant(9.51, 2.416, -5.24 - 1.63 * i, .621);
  for (let i = 0; i < 8; i++) plant(11.002, .631, -15.711 - i * 1.49, .545);
  for (let i = 0; i < 6; i++) plant(10.95, 0, -30.35 - i * 1.43, .533);
  const sign = face(8.67, -4.24, 0, 1);
  panel(m, sign, -1.42, 1.42, 1.104, 2.07, .019, '#c3bbad', stone);
  // 담장 안쪽의 석인상. 높은 관모와 앞에서 맞잡은 손이 보인다.
  for (const z of [-22.741, -27.67]) {
    const x = 9.14;
    m.box(x - .58, x + .58, -.58, .506, z - .57, z + .57, cap);
    m.box(x - .422, x + .422, .5, .846, z - .418, z + .418, wall);
    const carve = (u, v, samples, col) => {
      const a = samples.map(([h, w, k]) => ring(x + u, h, z + v, w, k));
      roundedSkin(m, a, col, stone, [x + u, samples.at(-1)[0] + .034, z + v]);
    };
    carve(0, 0, [[.828, .272, .066], [1.21, .238, .049], [2.039, .25, .074], [2.188, .164, .061]], '#837e6b');
    carve(0, 0, [[2.138, .157], [2.423, .22], [2.65, .159], [2.712, .197], [2.83, .191]], '#9f9982');
    for (const d of [-1, 1]) {
      carve(.168, .125 * d, [[1.39, .093], [1.688, .131], [1.931, .086]], '#88836c');
      panel(m, west, -z + .076 * d - .031, -z + .076 * d + .031, 2.442, 2.467, x + .226, '#615948', stone);
    }
    strut(m, [x + .283, 1.69, z], [x + .283, 2.22, z], .09, '#b2a98e', stone);
  }
}

export function hanyangMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const wall = m.finish('stone', '#c2bdac', .153, .157);
  const cap = m.finish('stone-large', '#d3d0c7', .16, .137);
  const brick = m.finish('brick', '#813e31', .24, .321);
  const concrete = m.finish('concrete', '#999687', .372, .214);
  m.box(-7.05, 7.63, -1.956, 15.55, -44.58, -6.83, wall);
  m.box(-2.261, 7.64, -1.94, 15.55, -45.29, -44.54, wall, 'blrt');
  m.box(-9.57, -7.03, -1.88, 15.55, -20.55, -10.73, wall);
  m.box(-9.56, -7.04, -1.89, 15.55, -40.39, -30.23, wall);
  m.box(-8.31, -7.04, -1.86, 15.55, -30.23, -20.55, concrete);
  m.box(-5.927, .47, 15.54, 16.54, -30.16, -15.17, concrete);
  roofWell(m, 4.97, -23.51, 15.55, 3.92, 8.46, .812, wall, '#acaa9c');
  if (m.fine) {
    parapet(m, -7.041, 7.63, -45.28, -5.24, 15.51, 15.716, .143, '#777769');
    for (const x of [-6.39, 1.47]) roofWell(m, x, -32.57, 15.55, 1.574, 2.837, .91, concrete);
    courses(m, west, 5.35, 10.62, 2.39, 15.5, 7.63, .204, '#918d82');
    courses(m, west, 40.21, 45.27, -.91, 15.51, 7.64, .204, '#918d82');
  }
  porch(m, wall, brick, cap);
  street(m, wall, cap, concrete);
  rear(m, brick, cap, wall);
  gardens(m, wall, cap);
  return m.build('Hanyang University Museum');
}
