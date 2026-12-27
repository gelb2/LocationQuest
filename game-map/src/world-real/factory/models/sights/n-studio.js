// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-n스튜디오)
// 북서쪽 전면과 산 쪽 뒷면이 만나는 지면의 높이가 12m 다르다.
import { Mason } from '../mason.js';
import { crate, curtain, seams } from '../curtain.js';
import { drum, panel, perimeter, ribbon, roundedSkin, solid, storey, tube } from './parts-large.js';

const plan = [
  [-38.2, -20.2], [-32.8, -71.4], [-10, -71.4], [-9.9, -67.3], [0, -67.2], [0, -32.5],
  [38.1, -32.7], [38.6, -26.3], [40.8, -26.3], [41, -22.9], [38.9, -22.8], [40.4, -1.5],
  [-35.3, -.3], [-40.8, -5.7], [-39.7, -20.2],
];
const rim = 10.74, tau = 2 * Math.PI, up = [0, 1, 0], metal = { rough: .47, metal: .39 };
const circle = (x, z, r, a, y) => [x + Math.sin(a) * r, y, z + Math.cos(a) * r];

function circularRoof(m, x, z, r, cap) {
  const n = m.fine ? 36 : 10, y = 16.13;
  drum(m, x, z, r - .37, r - .37, rim, y - .32, cap, n);
  tube(m, x, z, r, r, y - .32, y, '#b2b9b4', metal, n);
  const rings = (m.fine ? [[r, y], [r - .28, y + .12], [r * .55, y + .32]] : [[r, y]])
    .map(([size, h]) => Array.from({ length: n }, (_, i) => circle(x, z, size, i * tau / n, h)));
  roundedSkin(m, rings, '#acb2ab', metal, [x, y + .39, z]);
  if (!m.fine) return;
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    ribbon(m, circle(x, z, .42, a, y + .44), circle(x, z, r - .25, a, y + .16), .06, up, '#929c99', metal);
  }
}

function paths(m) {
  const walk = (x, z, r, width, a0, a1, y, color) => {
    const n = m.fine ? 38 : 12;
    const p = (i, k) => circle(x, z, r + width * k / 2, a0 + (a1 - a0) * i / n, y);
    for (let i = 0; i < n; i++) solid(m, [p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1)], color, { rough: .88 }, up);
  };
  const y = rim + .08;
  walk(-20.1, -16.8, 6.4, 12, 0, tau, y, '#c4b8a5');
  walk(-20.1, -16.8, 9.22, .47, 0, tau, y + .054, '#897766');
  walk(-27.9, -38.2, 17.1, 1.37, .61, 2.91, y + .032, '#ded0b9');
  const path = [[-13.04, -48.45], [-21.63, -56.85], [-32.62, -58.13], [-31.61, -69.83], [-21.1, -70.01], [-21, -60.33]];
  solid(m, path.slice(1, 5).map(([x, z]) => [x, y + .03, z]), '#d1c5ac', { rough: .76 }, up);
  solid(m, [5, 0, 1].map(i => [path[i][0], y + .02, path[i][1]]), '#d3c9b3', { rough: .78 }, up);
  if (!m.fine) return;
  const stripe = (points, width, color, h = .05) => {
    for (let i = 1; i < points.length; i++) {
      const v = ([x, z]) => [x, y + h, z];
      ribbon(m, v(points[i - 1]), v(points[i]), width, up, color, { rough: .93 });
    }
  };
  stripe([[-26.31, -54.58], [-26.31, -30.04]], 3.06, '#877c6b');
  stripe([[-20.27, -53.98], [-20.27, -29.68]], .53, '#ada590');
  stripe([[-34.26, -47.41], [-27.34, -46.09], [-20.18, -46.19]], .74, '#aba28a', .066);
  stripe([[-24.61, -38.87], [-20.23, -38.93]], .7, '#b1a98f', .072);
  walk(-24.69, -34.82, 4.12, .74, Math.PI, tau, y + .065, '#ada28c');
  walk(-20.23, -42.58, 3.64, .74, 0, Math.PI, y + .027, '#aca18c');
  stripe([[-24.72, -30.69], [-21.34, -30.7], [-18.23, -30.22], [-15.59, -28.77]], .67, '#afa891', .068);
  walk(-32.73, -66, 10.95, .42, .05, 1.91, y + .056, '#97856e');
  stripe([[-32.26, -69.62], [-31.65, -66.83], [-29.16, -63.99], [-27.71, -62.12]], .41, '#a68f75');
}

function garden(m, green) {
  const bed = [
    [-35.5, -1.29], [38.38, -2.4], [38.06, -19.58], [35.21, -19.04], [31.95, -17.28],
    [27.34, -9.87], [22.13, -6.13], [15.55, -5.34], [10.71, -6.33], [4.55, -7.65],
    [-1.32, -8.29], [-5.91, -7.48], [-11.66, -3.55], [-23.96, -2.82], [-30.4, -4.38],
  ];
  m.floor(bed, rim + .11, green);
  for (const [x, z, r] of [[16.51, -14.68, 3.83], [-6.08, -15.99, 2.7], [-5.42, -57.91, 2.2], [-4.06, -40.53, 1.87], [-33.82, -9.55, 2.48]]) {
    const count = m.fine ? 14 : 6;
    const path = Array.from({ length: count }, (_, i) => circle(x, z, r * (1 + Math.sin(3 * tau * i / count) * .09), tau * i / count, 0));
    storey(m, path.map(([u, , v]) => [u, v]), rim, rim + .36, green, green);
  }
}

// 서울연구원 항공사진의 사선 모서리에서 보이는 두 면. 창이 있는 구간의 석판을 위아래로 나눈다.
function studios(m, stone, lower, roof) {
  const clear = { rough: .23, metal: .25, glow: -.21 };
  const panes = ['#303d4a', '#313d49', '#49505f', '#313a44'];
  m.floor(plan, rim, roof);
  perimeter(plan, (f, width, k) => {
    const road = k === 11, short = k === 12, side = k === 13 || k === 0;
    if (!road && !short && !side) {
      m.slab(f, 0, width, -4.82, rim, -.33, 0, stone, 'f');
      m.slab(f, 0, width, rim - .32, rim + .26, -.26, .05, lower, 'ft');
      return;
    }
    m.slab(f, 0, width, -5.12, -3.8, -.23, 0, lower, 'ft');
    m.slab(f, 0, width, -.09, .23, -1.38, .11, lower, 'fu');
    m.slab(f, 0, width, rim - .31, rim + .28, -.32, .14, lower, 'ftu');
    const faces = [];
    if (road) faces.push([13.04, 17.7, 2.45, 3.68], [19.35, 25.74, 2.54, 6.82], [42.95, 48.33, 1.26, 5.97]);
    if (k === 0) faces.push([10.74, 34.32, 2.57, 6.06], [39.32, 40.91, 1.59, 8.03]);
    if (k === 13) faces.push([1.02, 2.76, 1.69, 7.23]);
    const sheet = (a, b, y, h) => {
      m.slab(f, a, b, y, h, -.51, 0, stone, 'f');
      if (m.fine) seams(m, f, a, b, y, h, .028, [], { bay: 1.14, row: 3.52, line: .026, color: '#a69f9e' });
    };
    let start = 0;
    for (const [a, b, y, h] of faces) {
      sheet(start, a, .21, rim - .27);
      sheet(a, b, .21, y);
      sheet(a, b, h, rim - .27);
      curtain(m, f, a, b, y, h, -.51, { tones: panes, bay: 1.36, row: 2.08, line: .068, frame: '#595f62', finish: clear });
      for (const u of [a, b]) m.slab(f, u - .08, u + .08, y, h, -.53, .08, lower, 'flr');
      m.slab(f, a, b, y - .14, y, -.53, .12, lower, 'ft');
      m.slab(f, a, b, h, h + .13, -.53, .08, lower, 'fu');
      start = b;
    }
    sheet(start, width, .21, rim - .27);
    curtain(m, f, 0, width, -3.8, -.095, -.42, { tones: panes, bay: 1.72, row: 3.6, frame: '#52606a', finish: clear });
    const n = Math.max(2, Math.round(width / (road ? 3.53 : 3.79)));
    for (let i = 0; i <= n; i++) {
      const u = i * width / n;
      if (i % 2 === 0) m.slab(f, u - .28, u + .28, -3.84, .21, -.47, -.09, lower, 'flr');
      if (!m.fine) continue;
      const a = Math.max(0, u - .331), b = Math.min(width, u + .331);
      const cuts = faces.find(([left, right]) => b > left && a < right);
      for (const [y, h] of cuts ? [[.22, cuts[2] - .1], [cuts[3] + .11, rim - .31]] : [[.22, rim - .31]]) {
        m.slab(f, a, b, y, h, -.03, .28, lower, 'flrtu');
        panel(m, f, a + .05, b - .05, y, h, .31, i % 2 ? '#b4b5b7' : '#a39fa0', metal);
        panel(m, f, a - .02, a + .052, y, h, .327, '#77757b', metal);
      }
    }
    if (!m.fine) return;
    for (const h of [.28, rim - .32, rim + .18]) panel(m, f, 0, width, h, h + .082, .21, '#737675', metal);
    // 가는 난간은 산책로 바깥쪽을 따라 끊기지 않고 이어진다.
    for (const y of [rim + .53, rim + 1.01]) panel(m, f, 0, width, y, y + .064, -.1, '#565f61', metal);
    for (let u = .14; u < width; u += 1.72) panel(m, f, u, u + .047, rim + .25, rim + 1.06, -.1, '#485851', metal);
  });
}

// 옥상에서 보이는 둥근 화단과 수관. 같은 줄 가운데에서도 높이와 폭이 다르다.
function shrubs(m, x, z, r, i) {
  const n = m.fine ? 9 : 5, h = rim + 1.16, y = h + r * 1.18;
  const ring = (size, height, offset) => Array.from({ length: n }, (_, j) => {
    const a = tau * (j + offset) / n;
    return circle(x, z, size * (1 + .109 * Math.cos(3 * a + i)), a, height + .123 * Math.sin(a + i));
  });
  if (m.fine) tube(m, x, z, .148, .098, rim, y, '#735743', { rough: .94 }, 6);
  const colors = ['#586846', '#778453', '#505e43', '#706b3d', '#576a40'];
  roundedSkin(m, [ring(.48 * r, h, 0), ring(r, h + .48 * r, .22), ring(.76 * r, y, 0)], colors[i % 5], { rough: .96 }, [x, y + r * .41, z]);
}

export function nStudio(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('concrete', '#d4cdd0', .18, .32), roof = m.finish('concrete', '#706254', .62, .24);
  const green = m.finish('concrete', '#4e6441', .69, .17);
  const trim = m.finish('concrete', '#9e9998', .28, .17);
  studios(m, stone, trim, roof);
  m.floor([[-37.78, -21], [-33.13, -69.59], [-20.9, -70.08], [-21.2, -57.95], [-10.06, -45.18], [-10.43, -33.2], [-15.49, -26.69], [-31.84, -20.65]], rim + .03, green);
  paths(m);
  garden(m, green);
  for (const [x, z, r] of [[-9.72, -60.23, 5.12], [-17.95, -18.91, 5.53], [28.75, -10.7, 5.27]]) circularRoof(m, x, z, r, trim);
  const bushes = [[16.41, -14.37, 2.77], [-6.06, -16.01, 1.95], [-5.92, -58.03, 2.2], [-4.36, -40.58, 1.68], [-33.62, -9.51, 2.34],
    [1.89, -5.14, 1.51], [10.46, -3.72, 1.49], [36.35, -13.25, 1.88], [-5.22, -49.28, 1.91], [-8.84, -34.88, 1.41]];
  bushes.forEach(([x, z, r], i) => { if (m.fine || i < 5) shrubs(m, x, z, r, i); });
  tube(m, -17.87, -20.97, .29, .25, 16.27, 22.41, '#ece8de', metal, m.fine ? 10 : 5);
  if (m.fine) {
    for (const x of [-19.44, -16.81]) crate(m, x - .58, x + .58, 16.39, 17.26, -21.49, -19.42, '#b8bbb2');
    // 안쪽 두 변이 만나는 곳의 지붕 환기구와 꺾인 측면의 두 작은 배기판.
    crate(m, -6.67, -4.14, rim, rim + 1.38, -34.54, -31.44, '#abb0a9');
    for (const x of [-16.48, -10.84]) crate(m, x, x + 4.41, rim, rim + .67, -3.52, -1.86, '#676e6e');
    crate(m, .32, 23.03, rim, rim + .92, -32.13, -29.33, '#85948f');
    for (let i = 0; i < 7; i++) crate(m, .65 + i * 3.2, 3.31 + i * 3.2, rim + .92, rim + 1.02, -31.91, -29.68, '#435456');
  }
  return m.build('Seoul Arts Center N Studio');
}
