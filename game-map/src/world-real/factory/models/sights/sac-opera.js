// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-오페라하우스)
// 음악광장에서 무대를 본다. 11650000189700의 앞쪽 원과 뒤쪽의 직각 단차를 따로 잰다.
import { Mason, face } from '../mason.js';
import { crate, curtain, parapet } from '../curtain.js';
import { drum, glassDoors, hoop, panel, ribbon, roundedSkin, solid, tube } from './parts-large.js';

const cx = -12.8, cz = -57.5, patina = '#9aa69d';
const copper = { rough: .62, metal: .38 }, rim = { rough: .32, metal: .6 };
const at = (r, y, a) => [cx + r * Math.sin(a), y, cz + r * Math.cos(a)];

// 항공사진에 서로 다른 반지름으로 보이는 갓챙·둘레 띠·가운데 원통을 나눈다.
function hat(m, stone) {
  const n = m.fine ? 96 : 24;
  const ring = (r, y) => Array.from({ length: n }, (_, i) => at(r, y, i * Math.PI * 2 / n));
  const roof = [[49.65, 17.31], [51.31, 17.94], [51.92, 18.58], [51.2, 19.4], [48.6, 20.83], [45.4, 21.91], [42.51, 22.12]];
  const profile = m.fine ? roof : [roof[0], roof[2], roof[4], roof[6]];
  roundedSkin(m, profile.map(p => ring(...p)), patina, copper);
  hoop(m, ring(42.51, 22.12), ring(33.15, 22.12), [cx, cz], '#d6d9cf', { metal: .16, rough: .71 }, { up: 1 });
  drum(m, cx, cz, 33.15, 33.15, 22.06, 24.01, stone, n);
  roundedSkin(m, [ring(33.58, 23.88), ring(32.9, 24.47), ring(31.06, 25.14)], '#789487', copper);
  hoop(m, ring(31.06, 25.14), ring(10.4, 26.38), [cx, cz], '#aab7b7', { rough: .59, metal: .31 }, { up: 1 });
  drum(m, cx, cz, 10.4, 10.4, 26.31, 28.28, stone, n / 2);
  const crown = [[9.78, 28.14], [8.44, 28.66], [7.02, 29.07], [5.96, 36.85], [5.56, 37.72], [4.81, 38.14]];
  const cap = m.fine ? crown : [crown[0], crown[2], crown[3], crown[5]];
  roundedSkin(m, cap.map(v => ring(...v)), '#616861', copper, [cx, 38.39, cz]);
  hoop(m, ring(10.4, 28.28), ring(9.7, 28.28), [cx, cz], '#cfccbd', rim, { up: 1 });
  if (!m.fine) return;
  // 일정한 간격의 판 이음매를 굽은 처마에 바짝 붙인다.
  for (let i = 0; i < n; i++) {
    const a = Math.PI * 2 * i / n;
    for (let j = 1; j < roof.length; j++) {
      const point = ([r, y]) => at(r + .043, y + .047, a);
      const out = [Math.sin(a), j > 2 ? 1 : 0, Math.cos(a)];
      ribbon(m, point(roof[j - 1]), point(roof[j]), .21, out, i % 4 ? '#6e796d' : '#aec1b6', copper);
    }
    ribbon(m, at(30.96, 25.19, a), at(10.45, 26.43, a), .083, [0, 1, 0], '#758885', rim);
  }
  tube(m, cx, cz, 51.94, 51.94, 18.51, 18.65, '#bdc3b7', rim, n);
  for (const k of [.35, .67]) {
    const r = 31.06 - 20.66 * k, y = 25.22 + 1.24 * k;
    hoop(m, ring(r, y), ring(r - .14, y), [cx, cz], '#96a3a6', rim, { up: 1 });
  }
}

// 큰 탑과 작은 탑은 중심에서 직각으로 갈린다. 옥상 가운데에는 더 짙은 직사각 덮개가 있다.
function towers(m, stone, copperRoof) {
  const surround = (x0, x1, z0, z1, y, a, b, c, d) => {
    m.box(x0, x1, 0, y - .73, z0, z1, stone);
    m.box(x0 - .4, x1 + .4, y - .73, y - .41, z0 - .39, z1 + .39, copperRoof, 'fblrtu');
    m.box(x0, x1, y - .41, y - .36, z0, z1, m.finish('metal-roof', '#a4b7bb'), 't');
    m.box(a, b, y - .36, y - .16, c, d, copperRoof);
    if (m.fine) {
      parapet(m, x0, x1, z0, z1, y - .4, y, .37, '#cecaba');
      for (const x of [x0 + .83, x1 - .83]) for (const z of [z0 + .83, z1 - .83]) crate(m, x - .68, x + .68, y - .4, y + .08, z - .68, z + .68, '#bdb69d', rim, '#686860');
    }
  };
  surround(-29.38, .4, -137.55, -110.64, 39.74, -20.6, -7.9, -126.8, -119.7);
  surround(34.2, 49.8, -71.24, -45.2, 27.45, 38.45, 44.84, -64.62, -51.35);
  m.box(49.8, 54.1, 0, 26.8, -50.1, -45.3, stone);
  m.box(-28.13, -1.42, 0, 23.61, -112.1, -101.47, stone, 'flrt');
  m.box(29.6, 35.4, 0, 17.41, -69.28, -47.24, stone);
}

function stage(m, stone, green) {
  const path = [[-44.21, -73.4], [-48.3, -80.7], [-58.5, -100.7], [-67.1, -109.7], [-46.9, -124.6], [-46.7, -127.3], [-36.8, -128.7], [-36.8, -139.8], [-23, -139.8], [-23, -149.8], [.2, -149.9], [.2, -139.8], [13.8, -139.8], [13.9, -128.6], [24, -127.3], [24.1, -124.3], [43.9, -110], [55.5, -95.4], [63.5, -77.7], [66.5, -62], [66.7, -44.5], [56.2, -44.7], [55.8, -36.9], [28.56, -36.9], [0, -68]];
  m.floor(path, 9.91, green);
  const silver = m.finish('metal-roof', '#bfc5c0', .24, .37);
  const west = [[-67.1, -109.7], [-47.1, -124.65], [-29.8, -130.55], [-29.8, -103.17], [-41.34, -98.48], [-41.34, -107], [-58.52, -107], [-58.52, -100.7]];
  m.floor(west, 12.94, green);
  for (let i = 0; i < west.length; i++) {
    const [x, z] = west[i], [u, v] = west[(i + 1) % west.length];
    m.poly([[x, 9.91, z], [u, 9.91, v], [u, 12.94, v], [x, 12.94, z]], stone, [v - z, 0, x - u]);
    if (m.fine) ribbon(m, [x, 13.02, z], [u, 13.02, v], .54, [0, 1, 0], '#998c74', rim);
  }
  m.box(4.36, 34.75, 9.88, 13.62, -111.7, -87.8, stone);
  m.box(4.36, 17.9, 13.62, 13.87, -111.7, -87.8, silver);
  m.box(18, 34.75, 13.62, 13.92, -111.7, -87.8, green);
  if (m.fine) {
    parapet(m, 18, 34.75, -111.7, -87.8, 13.92, 14.13, .33, '#cec9b9');
    for (let z = -111; z < -88; z += 1.75) crate(m, 18.33, 34.42, 13.94, 14.05, z, z + .046, '#527e6e', rim);
    for (const x of [1.8, 10.81, 20.07]) m.box(x - .14, x + .14, 9.88, 10.21, -127.4, -111.74, silver);
    m.box(49.8, 66.37, 9.91, 10.63, -64.81, -64.31, silver);
    m.box(8.4, 66.55, 9.91, 10.36, -44.98, -44.62, silver);
    for (let z = -77; z < -48; z += 4.63) m.box(49.7, 62.4, 9.91, 9.97, z, z + .08, silver);
  }
  for (let i = 0; i < path.length - 1; i++) {
    const [x, z] = path[i], [u, v] = path[i + 1];
    m.poly([[x, -9.8, z], [u, -9.8, v], [u, 9.91, v], [x, 9.91, z]], stone, [v - z, 0, x - u]);
    if (m.fine) ribbon(m, [x, 9.98, z], [u, 9.98, v], .73, [0, 1, 0], '#9ea997', rim);
  }
}

const step = Math.PI / 24;
const frame = { rough: .42, metal: .45 };
const glazing = { rough: .22, metal: .28, glow: -.47 };
const fronts = (angle, x = cx, z = cz) => face(x, z, Math.sin(angle), Math.cos(angle));
const glass = ['#345266', '#3a5a6c', '#3b535e', '#4c6872'];

// 갓챙 아래 기둥은 7.5°마다 선다. 사진에서 보이는 앞과 북쪽을 지나면 양옆 무대가 가린다.
function rotunda(m, stone) {
  const n = m.fine ? 96 : 32;
  const ring = (r, y) => Array.from({ length: n }, (_, i) => at(r, y, i * 2 * Math.PI / n));
  const coffers = { rough: .62, glow: 1.4 };
  hoop(m, ring(49.65, 17.31), ring(42.22, 17.03), [cx, cz], '#db9534', coffers, { up: -1 });
  const a0 = -17 * step, a1 = 12 * step;
  const pieces = m.fine ? 87 : 29;
  // 밤에는 투광등이 닿는 바깥 돌띠에만 옅은 난색을 더한다.
  const wash = { rough: .82, metal: .04, glow: .48 };
  tube(m, cx, cz, 48.16, 48.16, 8.2, 11.91, '#e6b7a4', { ...wash, glow: .46 }, pieces, { a0, a1 });
  tube(m, cx, cz, 50.27, 50.27, 4.5, 6.23, '#dcb6ab', wash, pieces, { a0, a1 });
  tube(m, cx, cz, 50.27, 48.16, 6.23, 8.2, '#617580', { ...glazing, glow: -.107 }, pieces, { a0, a1, tones: ['#455764', '#516a79', '#667477'] });
  // 뒤쪽 두 탑 사이에서 처마가 뜨지 않게 무대 벽 위까지 잇는다.
  drum(m, cx, cz, 47.09, 47.09, 12.98, 17.41, stone, m.fine ? 38 : 12, { a0: a1, a1: a0 + 2 * Math.PI });
  hoop(m, ring(48.16, 11.91), ring(41.86, 11.91), [cx, cz], '#d2c3ad', frame, { up: 1 });
  for (let i = -17; i <= 12; i++) {
    const a = step * i;
    const [x, , z] = at(45.82, 11.91, a);
    if (m.fine) {
      drum(m, x, z, .87, .8, 11.91, 17.06, stone, 12);
      drum(m, x, z, .99, .99, 11.92, 12.22, stone, 12);
      drum(m, x, z, .93, .99, 16.82, 17.19, stone, 12);
      const f = fronts(a, x, z);
      panel(m, f, -.34, .34, 12.1, 12.24, 1, '#f1d48a', { glow: 4.16 });
      tube(m, x, z, .9, .84, 12.24, 16.82, '#f4c78e', { ...wash, glow: .96 }, 12, { a0: a - 1.62, a1: a + 1.62 });
      for (let k = 0; k < 4; k++) {
        const s = a + step * k / 4;
        ribbon(m, at(49.69, 17.27, s), at(42.36, 16.92, s), .22, [0, -1, 0], '#8a765e', frame);
        // 위에서부터 폭을 줄여 가는 처마 아래 받침.
        if (i < 12) {
          const block = fronts(s);
          m.slab(block, -.34, .34, 16.8, 17.25, 47.14, 49.66, stone, 'flru');
          m.slab(block, -.2, .2, 16.61, 16.8, 47.61, 49.32, stone, 'flru');
          panel(m, block, -.19, .19, 16.62, 17.25, 49.71, '#caa169', { rough: .58, glow: .61 });
        }
        if (k === 0) ribbon(m, at(47.63, 12, s), at(47.63, 12.81, s), .073, [Math.sin(s), 0, Math.cos(s)], '#4d565d', frame);
      }
    } else {
      panel(m, fronts(a), -.87, .87, 11.91, 17.05, 46.5, '#e8d8bb', { rough: .65, glow: .46 });
    }
    if (i === 12) continue;
    const f = fronts(a + step / 2), b = step + a;
    const half = 42.64 * Math.sin(step / 2), w = 42.64 * Math.cos(step / 2);
    const warm = ['#d5b97a', '#cdac72', '#e0ba6f', '#e2c68b'];
    const shade = i % 3 ? 1.47 : .71;
    panel(m, f, -half, half, 11.91, 17.2, w, warm[(i + 20) % 4], { ...glazing, metal: .11, glow: shade });
    if (!m.fine) continue;
    for (let k = 0; k < 3; k++) {
      const u = -half + 2 * half * k / 3;
      panel(m, f, u - .067, u + .067, 11.91, 17.13, w + .11, '#222e36', frame);
      if (k !== 1) {
        panel(m, f, u + .075, u + half * .64, 11.93, 13.74, w + .072, '#7390ae', { ...glazing, glow: .34 });
        panel(m, f, u + .16, u + half * .42, 15.31, 16.01, w + .077, '#ffc65e', { ...glazing, glow: 3.45 });
      }
      const c = a + k * step / 3;
      ribbon(m, at(50.32, 6.22, c), at(48.21, 8.2, c), .132, [0, 1, 0], '#b5b1a7', rim);
      for (const [r, y, h] of [[48.21, 8.2, 11.9], [50.33, 4.5, 6.2]]) {
        ribbon(m, at(r, y, c), at(r, h, c), .035, [Math.sin(c), 0, Math.cos(c)], '#9f9687', frame);
      }
    }
    for (const h of [12.43, 14.33, 16.4]) panel(m, f, -half, half, h, h + .127, w + .153, '#222e36', frame);
    for (const y of [8.53, 9.59, 10.65, 11.71]) ribbon(m, at(48.25, y, a), at(48.25, y, b), .041, [f.nx, 0, f.nz], '#ab9f8d', frame);
    for (const y of [12.07, 12.85]) ribbon(m, at(47.71, y, a), at(47.71, y, b), .067, [f.nx, 0, f.nz], '#75746a', rim);
    for (let j = 0; j <= 6; j++) {
      const r = 43 + 1.18 * j, y = 16.97 + j * .046;
      ribbon(m, at(r, y, a), at(r, y, b), .158, [0, -1, 0], '#9f8460', frame);
      if (j % 3 === 0) ribbon(m, at(r + .22, y, a + .04), at(r + .22, y, b - .04), .35, [0, -1, 0], '#ffea9b', { glow: 4.95 });
    }
    const lamp = at(43.59, 16.71, a);
    ribbon(m, lamp, at(43.59, 17.01, a), .91, [Math.sin(a), 0, Math.cos(a)], '#fff6cb', { glow: 5.34 });
  }
  // 광장과 본관 방향의 두 돌출부. 세로 홈을 따라 경사진 띠창이 꺾인다.
  for (const a of [0, -Math.PI / 2]) {
    const [x, , z] = at(47.91, 0, a);
    const n = m.fine ? 16 : 4, arc = { a0: a - Math.PI / 2, a1: a + Math.PI / 2 };
    tube(m, x, z, 1.58, 1.58, 8.19, 11.94, '#edc0b1', wash, n, arc);
    tube(m, x, z, 4.03, 1.58, 6.21, 8.2, '#51626b', { ...glazing, glow: -.25 }, n, arc);
    if (!m.fine) continue;
    for (let i = -3; i <= 3; i++) {
      const f = fronts(a + i * .44, x, z);
      ribbon(m, m.on(f, 0, 6.21, 4.09), m.on(f, 0, 8.21, 1.62), .14, [f.nx, 0, f.nz], '#aca090', rim);
    }
  }
}

// 음악광장의 세 기둥과 그 위 둥근 차양. 북쪽 입구는 지형을 따라 한 층 낮다.
function entry(m, stone) {
  const n = m.fine ? 92 : 24;
  const north = fronts(-Math.PI / 2), plaza = fronts(0);
  const facade = { rough: .78, glow: .44 };
  m.slab(plaza, -14.63, 14.63, -9.8, 0, 42.9, 50.34, stone, 'flrt');
  // 등고를 따라 올라온 벽 끝과 뒤 탑을 잇는다.
  drum(m, cx, cz, 46.92, 46.92, -8.84, 13.08, stone, m.fine ? 36 : 12, { a0: 1.53, a1: Math.PI * 2 - 2.2 });
  drum(m, cx, cz, 47.1, 47.1, -9.8, -3.55, stone, n);
  drum(m, cx, cz, 47.1, 47.1, -3.55, -.01, stone, n, { a0: -1.11, a1: Math.PI * 2 - 2.03 });
  for (const [a0, a1] of [[-.98, -.29], [.29, 1.54]]) {
    const n = Math.ceil((a1 - a0) * (m.fine ? 24 : 7));
    drum(m, cx, cz, 50.27, 50.27, -9.8, -.03, stone, n, { a0, a1 });
    tube(m, cx, cz, 50.27, 50.27, -.03, 4.52, '#e3b8a1', facade, n, { a0, a1 });
    for (const a of [a0, a1]) {
      const f = fronts(a);
      m.slab(f, -.24, .24, -9.8, 4.51, 44.72, 50.28, stone, 'lr');
    }
  }
  for (const [a0, a1] of [[-2.25, -2.006], [-1.135, -.979]]) {
    tube(m, cx, cz, 50.27, 50.27, -7.89, 4.52, '#e4b6a1', facade, m.fine ? 8 : 3, { a0, a1 });
  }
  // 북문에서 보이는 돌띠는 음악광장 쪽보다 더 아래까지 이어진다.
  const count = m.fine ? 26 : 7;
  tube(m, cx, cz, 50.27, 50.27, 1.26, 4.51, '#e9c4b3', facade, count, { a0: -2.006, a1: -1.135 });
  if (m.fine) {
    for (let i = 0; i < count; i++) {
      const a = -2.006 + .871 * i / count, b = a + .871 / count;
      for (const y of [2.33, 3.42, 4.5, 5.57]) ribbon(m, at(50.34, y, a), at(50.34, y, b), .041, [Math.sin(a), 0, Math.cos(a)], '#a89c8f', facade);
      ribbon(m, at(50.36, 1.28, a), at(50.36, 6.21, a), .064, [Math.sin(a), 0, Math.cos(a)], '#b59781', facade);
    }
  }
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * .4355;
    m.slab(fronts(a), -.1, .1, -3.56, 4.5, 45, 50.28, stone, 'lr');
    m.slab(north, s * 21.15 - .28, s * 21.15 + .28, -3.56, 4.5, 41.72, 45.9, stone, 'flr');
  }
  m.slab(north, -20.43, 20.43, -8.02, -3.55, 46.68, 46.88, stone, 'f');
  for (const f of [north, plaza]) {
    // 출입문 위에 앞으로 나온 반원. 안쪽 유리와 세로창은 직선이다.
    const main = f === north, floor = main ? -7.56 : .04;
    const sill = main ? 1.26 : 4.5;
    const [x, , z] = m.on(f, 0, 0, 46.89);
    const a = main ? -Math.PI / 2 : 0, h = 6.23;
    const count = m.fine ? 26 : 8;
    tube(m, x, z, 8.12, 8.12, sill, h, '#e9c8b7', facade, count, { a0: a - 1.38, a1: a + 1.38, rz0: 7.63, rz1: 7.63 });
    const p = (i, height) => {
      const y = -1.38 + 2.76 * i / count;
      return m.on(f, Math.sin(y) * 8.12, height, 46.89 + Math.cos(y) * 7.86);
    };
    for (let i = 0; i < count; i++) {
      solid(m, [p(i, sill), p(i + 1, sill), m.on(f, 0, sill, 46.6)], '#e5af6b', { glow: 1.17 }, [0, -1, 0]);
      solid(m, [p(i, h), p(i + 1, h), m.on(f, 0, h, 46.6)], '#acaba4', rim, [0, 1, 0]);
    }
    const width = main ? 20.97 : 14.74;
    for (const u of main ? [-17.82, -11.9, -6.05, 0, 6.05, 11.9, 17.82] : [-6.05, 0, 6.05]) {
      const [x, , z] = m.on(f, u, floor, Math.abs(u) < 14 ? 49.14 : 46.61);
      tube(m, x, z, .63, .63, floor, sill, '#efc393', { rough: .68, glow: .77 }, m.fine ? 16 : 5);
      if (m.fine) {
        const stand = fronts(a, x, z);
        panel(m, stand, -.136, .136, sill - .53, sill - .22, .675, '#ffdb7c', { glow: 2.9 });
      }
    }
    if (main) {
      curtain(m, f, -width, width, floor, -3.55, 47.27, { tones: glass, bay: 1.34, row: 1.6, line: .116, frame: '#606761', finish: glazing });
      curtain(m, f, -width, width, -3.55, sill, 45.17, { tones: ['#648291', '#82a0af', '#8a968e'], bay: 1.16, row: 1.5, line: .13, frame: '#44372a', finish: { ...glazing, glow: -.37 } });
    } else {
      curtain(m, f, -width, width, floor, sill, 47.27, { tones: glass, bay: 1.27, row: 1.6, line: .116, frame: '#53574f', finish: glazing });
    }
    for (const u of [-5.42, .69]) glassDoors(m, f, u, u + 4.73, floor, 2.63, 47.48, 2, { tone: '#343b42', glow: -.57 });
    m.slab(f, -width, width, sill + .079, sill + .21, 46.94, 49.04, stone, 'ftu');
    if (!m.fine) continue;
    for (let i = -7; i <= 7; i++) {
      const u = i * .84;
      ribbon(m, m.on(f, u, sill - .04, 47.63), m.on(f, u, sill - .04, 46.89 + 7.72 * Math.sqrt(1 - u * u / 66)), .067, [0, -1, 0], '#46433d', frame);
    }
    for (let i = 0; i < 6; i++) {
      const w = 48.01 + 1.16 * i, l = Math.sqrt(1 - ((w - 46.89) / 7.72) ** 2) * 7.92;
      ribbon(m, m.on(f, -l, sill - .05, w), m.on(f, l, sill - .05, w), .085, [0, -1, 0], '#474644', frame);
    }
  }
  // 바깥 유리 상자 안쪽에 기둥과 문이 보인다. 투명 재질을 늘리지 않고 금속 살과 테두리로 나눈다.
  const front = 66.04, low = -7.866, top = -3.545;
  m.slab(north, -17.82, 17.82, low - .48, low, 46, front, stone, 'flrt');
  m.slab(north, -6.45, 6.45, top, top + 1.37, 47.95, 56.33, stone, 'flrtu');
  for (const u of [-17.82, 17.82]) m.slab(north, u - .19, u + .19, low, top, 44, front, stone, 'flrt');
  panel(m, north, -6.46, 6.46, top, top + 1.37, 56.36, '#eacbbe', facade);
  for (const start of [-17.82, 3.06]) {
    curtain(m, north, start, start + 14.76, low, top, 61.47, {
      bay: 1.32, row: 1.47, line: .08, frame: '#a6c3be', tones: ['#719e94', '#b0caca', '#9db6a8'], finish: { ...glazing, glow: .42 },
    });
  }
  if (m.fine) {
    for (let j = -10; j <= 10; j++) {
      const u = j * 1.762;
      panel(m, north, u - .066, u + .066, low, top, front, '#c7dfe3', { ...frame, glow: 1.76 });
      ribbon(m, m.on(north, u, top + .054, front), m.on(north, u, top + .054, 46), .122, [0, 1, 0], '#b9d0ce', { ...frame, glow: 1.31 });
    }
    for (const h of [low, low + 1.34, top - .49, top]) panel(m, north, -17.82, 17.82, h - .071, h + .071, front + .04, '#adced2', { ...frame, glow: h === top ? 2.83 : .67 });
    for (let j = -3; j < 3; j++) {
      const u = 5.89 * j;
      if (j < -1 || j > 0) glassDoors(m, north, u, u + 5.89, low, 4.23, 64.35, 3, { tone: '#65818d', glow: -.21 });
    }
  }
}

export function sacOpera(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#e5d7c2', .17, .22), green = m.finish('metal-roof', '#63887d', .34, .23);
  rotunda(m, stone);
  entry(m, stone);
  stage(m, stone, green);
  towers(m, stone, green);
  hat(m, stone);
  return m.build('Seoul Arts Center Opera House');
}
