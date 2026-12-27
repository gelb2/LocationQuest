// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 봉은사로의 오르막 뒤로 긴 객실동이 비스듬하게 놓인다.
import { Mason } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, plinth, rect, roof, soffit, surface, wrapBand } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const podium = [[1.2, -2], [22, -2], [22, -5.8], [51.6, -5.8], [51.6, 0], [81.85, 0],
  [81.85, -22.4], [57.5, -22.4], [57.9, -35.9], [0, -35.9], [0, -22], [1.25, -22]];
const A = [1.211, -9.87], B = [20.42, -6.608];
const court = [A, B, [20.85, -9.845], [44.36, -6.931], [44.361, -6.118],
  [44.74, -4.286], [45.574, -2.773], [47.091, -1.275], [49.21, -.374],
  [51.6, 0], ...podium.slice(5, 7), [57.5, -22.4], [57.9, -35.9], [0, -35.9], [0, -22], [1.26, -22]];
const wing = [[1.04, -19.76], [46.49, -14.241], [49.15, -31.5], [2.35, -36.85], [.18, -24.21]];
const stair = [[-2.73, -23.76], [.23, -23.846], [.963, -28.29], [-3.25, -28.16]];
export const footprint = [podium];

const dark = '#212932', silver = '#d5dcdf', name = '#f5f2dc', foot = .218;
const low = 10.098, cap = 37.1, ballroom = 32.62;
const pale = ['#adb5be', '#a7b1b9', '#b0b8c0', '#a6b0bb'];
const sky = ['#87929f', '#9ba6b0', '#a2a9b4', '#919eac'];
const hallGlass = ['#acb6be', '#a5b0b9', '#a1abb5', '#a8b4bb'];
const glass = { rough: .2, metal: .255, glow: -.17 };
const warm = { rough: .267, metal: .34, glow: 1.21 };

function skyline(m, stone) {
  const y = 35.9, f = sides(wing)[0];
  roof(m, wing, y, cap, stone, m.finish('concrete', '#d3d0c5'));
  m.slab(f, 15.75, 33, y, 37.72, -12.54, -5.58, stone, 'flrt');
  const back = wall(wing[1], wing[0]);
  plain(m, back, back.L - 33, back.L - 15.75, y, 37.72, stone, 12.54);
  for (const u of [21.15, 25.55]) {
    const [x,, z] = m.on(f, u, 37.72, -9.21);
    m.parts.bar(m.place([x, 37.72, z]), m.place([x, 38.835, z]), 1.85, '#a7aba8', { sides: m.fine ? 20 : 7 });
  }
  coolers(m, 3.45, 15.4, -33.8, -27.4, y, 1.85, 5);
  if (m.fine) deck(m, f, 1.8, 45.55, y + .03, -13.85, -10.95, '#d9d5c9');
}

// 각 칸 양옆에는 좁은 창을 두고 가운데 유리의 폭을 넓힌다. 반사색이 층마다 대각선으로 바뀐다.
function curtain(m, f) {
  if (!m.fine) {
    glazed(m, f, 0, f.L, low, ballroom, { cols: 12, rows: 8, tones: pale, dark: sky, spandrel: 1.32, finish: glass });
    glazed(m, f, 0, f.L, ballroom, cap, { cols: 12, rows: 1, spandrel: 1.11, tones: pale, dark: sky, finish: glass });
    for (let i = 0; i <= 12; i++) {
      const u = i * f.L / 12;
      block(m, f, u - .064, u + .064, low, cap, 0, .113, silver, steel, 'f');
    }
    return;
  }
  const size = f.L / 12, pitch = (ballroom - low) / 8;
  block(m, f, 0, f.L, low, ballroom, -.238, -.194, '#384452', steel, 'f');
  for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) {
    const a = i * size, y = low + j * pitch, idx = (i * 17 + j * 11 + i * j) % 13;
    const clear = i < (j + 2) * .484;
    for (let k = 0; k < 4; k++) {
      const x = a + k * size / 4;
      const tone = (clear ? sky : pale)[(idx + (k % 2) * 2) % 4];
      block(m, f, x + .023, x + size / 4 - .023, y + pitch * .485, y + pitch - .032, -.2, -.171, tone, glass, 'f');
    }
    let x = a + .032;
    for (const [k, w] of [[0, 1.114], [1, size - 2.292], [2, 1.114]]) {
      const tone = k === 1 ? (clear || idx === 2 ? pale : sky)[idx % 4] : (clear ? sky : pale)[(idx + k + 1) % 4];
      block(m, f, x + .02, x + w - .02, y + .032, y + pitch * .485 - .043,
        -.199, k === 1 ? -.098 : -.158, tone, { ...glass, glow: idx % 4 === 0 ? -.53 : -.14 }, k === 1 ? 'flr' : 'f');
      x += w;
    }
  }
  for (let i = 0; i <= 48; i++) {
    const x = size * i / 4, half = i % 4 === 0 ? .054 : .036;
    block(m, f, x - half, x + half, low, ballroom, -.184, -.073, silver, steel, 'flr');
  }
  for (let j = 0; j <= 8; j++) {
    const y = low + j * pitch;
    block(m, f, 0, f.L, y - .039, y + .029, -.2, .019, '#8f99a5', steel, 'ftu');
  }
  for (const [a, b, tones] of [[ballroom, 33.88, pale], [33.88, 35.56, ['#92a2b0', '#98a5b4', '#a4afbd']],
    [35.56, cap, pale]]) glazed(m, f, 0, f.L, a, b, { cols: 48, rows: 1, spandrel: 0, plane: -.153, tones,
    frame: silver, line: .072, finish: { ...glass, glow: a === 33.88 ? -.75 : -.17 }, seed: a * 2 });
  block(m, f, 0, f.L, ballroom, cap, -.147, .037, '#91939b', steel, 'lr');
}

function westSign(m, f, rock) {
  plain(m, f, 0, f.L, low, cap, rock);
  glazed(m, f, .394, f.L - .453, 33.83, 35.581, { cols: 5, rows: 1, spandrel: 0, tones: sky, plane: .015 });
  const mid = f.L * .5;
  const sign = (text, y, height, stretch) => wordmark(m, f, text, mid, y, m.fine ? .06 : .004, height, name,
    { spacing: .129, thick: .123, stretch, serif: true, depth: .135 });
  sign('HOTEL', 29.29, .779, 1.09);
  sign('SAMJUNG', 28.03, .88, .776);
  if (!m.fine) return;
  const at = (angle, r, w) => m.place(m.on(f, mid + r * Math.cos(angle), 31.593 + r * Math.sin(angle), w));
  const core = '#4e555a';
  m.parts.bar(at(0, 0, 0), at(0, 0, .114), .971, core, { ...steel, sides: 20 });
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9;
    m.parts.bar(at(a, .933, .138), at(a + Math.PI / 9, .933, .138), .052, name, { sides: 5, ...steel });
  }
  wordmark(m, f, 'S', mid, 30.946, .121, 1.287, name, { stretch: 1.083, spacing: .05, thick: .133, serif: true });
}

function guest(m, stone, rock) {
  const [front, right, rear, left, sign] = sides(wing);
  for (const g of [right, rear, left]) plain(m, g, 0, g.L, low, cap, stone);
  westSign(m, sign, rock);
  curtain(m, front);
  soffit(m, wing, low, rock);
  skyline(m, stone);

  const [face, inner, back, glassWall] = sides(stair), high = 38.02;
  const grate = m.finish('metal-cassette', '#49525c');
  for (const f of [inner, back]) plain(m, f, 0, f.L, -1.678, high, grate);
  for (const f of [face, glassWall]) {
    plain(m, f, 0, f.L, -1.678, low, rock);
    glazed(m, f, 0, f.L, low, high, { cols: f === face ? 2 : 5, rows: 10, line: .1,
      spandrel: 1.43, tones: sky, dark: ['#8794a1', '#8292a5'], frame: silver, finish: glass });
    if (m.fine && f === face) {
      for (let i = 0; i < 9; i++) {
        const y = low + (high - low) / 10 * i;
        block(m, f, .107, 1.277, y + .38, y + 1.678, .012, .092, '#263442', glass, 'flrt');
      }
    }
  }
  surface(m, stair, high, grate);
}

function flags(m, f) {
  const white = '#e5e4dc', blue = '#275297', red = '#af2b36';
  // 사진마다 기 배치가 달라 낮 사진의 색과 바람이 접은 방향을 따른다.
  const colors = [[blue, red, blue], [red, white, white], ['#c88044', white, '#41844b'],
    [red, white, red], [white, white, white], [white, blue, white], [blue, blue, blue],
    [white, red, white], [red, white, red], [white, red, white], [red, red, white]];
  for (const [j, stripes] of colors.entries()) {
    const u = 1.987 + j * 1.64, h = 13.565 + .22 * Math.sin(j * .777);
    const at = (x, y, z) => m.place(m.on(f, u + x, y, z - .481));
    m.parts.bar(at(0, low - .213, 0), at(0, h + .072, 0), .043, '#c0c2ce', { ...steel, sides: 5 });
    const edge = (i, k) => {
      const t = i / 4, theta = t * 4.33 + j * .81;
      return at(-t * (1.225 + .29 * Math.cos(j)), h - k * .249 - t * (.334 + .2 * Math.sin(j)) + Math.sin(theta) * .144 * t, .164 * Math.sin(t * 5.31) + .117 * t);
    };
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
      const p = [edge(i, k), edge(i + 1, k), edge(i + 1, k + 1), edge(i, k + 1)];
      m.parts.flat([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2].flatMap(index => p[index]), stripes[k], matt);
    }
  }
}

function groundGlass(m, f, a, b, cols, top, plane) {
  const band = (y0, y1, rows, panes, seed) => glazed(m, f, a, b, y0, y1,
    { cols, rows, line: .077, spandrel: 0, tones: panes, frame: '#7f8b91', plane, seed,
      finish: { ...glass, glow: panes === hallGlass ? -.81 : -.19 } });
  band(foot, 3.91, 2, ['#929fa4', '#87949c', '#9babae'], 219);
  band(3.91, 5.61, 2, ['#b3c1c6', '#b9c5c9', '#aab8bf'], 102);
  band(5.61, top, 2, hallGlass, 77);
  if (m.fine) for (let i = 0; i <= cols; i++) {
    const x = a + i * (b - a) / cols;
    block(m, f, x - .044, x + .044, foot, top, plane, plane + .107, silver, steel, 'flr');
  }
}

function bridge(m, f, rock) {
  const h = 7.776, depth = 1.97, left = 2.186;
  m.slab(f, 0, left, -1.987, h, -depth, .011, rock, 'flr');
  m.slab(f, 0, f.L, h, low, -depth, .011, rock, 'flru');
  plain(m, f, left, f.L, -1.989, foot, rock, -.37);
  groundGlass(m, f, left, f.L, 16, h, -.37);
  const write = (text, center, y, size, stretch, spacing) =>
    wordmark(m, f, text, center, y, m.fine ? .075 : .016, size, name, { serif: true, depth: .182, edge: '#4a3e38', thick: .134, spacing, stretch });
  write('HOTEL', 3.869, 8.49, .706, 1.017, .192);
  write('SAMJUNG', 8.869, 8.489, .888, .992, .184);
  if (!m.fine) return;
  joints(m, f, h + .015, low, 3, 18, '#663b35', { line: .027, plane: .012 });
  joints(m, { ...f, L: left }, -.73, h, 10, 2, '#6a463d', { line: .032, plane: .012 });
  for (const j of [3, 6, 9]) {
    const x = left + (f.L - left) / 16 * j;
    m.leaf(f, [[x, 5.921, -.109], [x + 1.024, 5.921, -.109], [x + 1.024, 6.31, -.297], [x, 6.31, -.297]], '#304453', glass);
    block(m, f, x, x + 1.024, 5.86, 5.923, -.373, -.098, dark, steel, 'flru');
  }
  flags(m, f);
}

// 곡선의 앞 테두리는 수치지도의 차양을 따라 굽고, 밑의 철제 살은 두 안쪽 받침으로 모인다.
function fan(m, f) {
  const rim = [[-1.631, 2.357], [-1.477, 3.261], [-.71, 4.177], [.609, 4.88],
    [3.079, 5.729], [6.372, 6.615], [9.798, 7.169], [12.636, 6.984],
    [15.881, 6.277], [17.806, 5.196], [18.911, 4.026], [19.298, 2.434], [19.397, .034]];
  const at = (p, h) => m.place(m.on(f, p[0], h, p[1]));
  const anchor = [9.331, .031], top = 5.448, ink = '#3d3433';
  const edge = (p, q, y, depth, color) => {
    const quad = [at(p, y), at(q, y), at(q, y + depth), at(p, y + depth)];
    m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(i => quad[i]), color, steel);
  };
  const points = [[-1.631, .312], ...rim];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i];
    const y = top - .207;
    m.parts.flat([...at(p, top), ...at(q, top), ...at(anchor, top)], '#646675', glass);
    m.parts.flat([...at(p, y), ...at(anchor, y), ...at(q, y)], '#6d5d53', steel);
    edge(p, q, y, .207, '#bdb39e');
    if (m.fine) {
      edge(p, q, y - .164, .164, ink);
      const left = i <= 6 ? [2.321, .428] : [15.378, .428];
      const rod = (a, b, r) => m.parts.bar(a, b, r, ink, { sides: 5, ...steel });
      rod(at(left, 4.741), at(q, y - .082), .083);
      rod(at(q, y - .237), at(p, y - .237), .087);
      rod(at(q, y - .237), at(p, y - .014), .054);
      rod(at(q, y - .014), at(p, y - .237), .051);
      const truss = (v, w) => [anchor[0] + (v[0] - anchor[0]) * w, anchor[1] + (v[1] - anchor[1]) * w];
      for (const w of [.64, .32]) {
        rod(at(truss(p, w), 5.09), at(truss(q, w), 5.09), .102);
        rod(at(truss(p, w), 4.879), at(truss(q, w + .31), 5.109), .078);
      }
      rod(at(anchor, 5.07), at(q, 5.126), .107);
      const mid = [(p[0] + q[0] + left[0]) / 3, (p[1] + q[1] + left[1]) / 3];
      rod(at(mid, 4.842), at(mid, y + .017), .034);
      m.parts.bar(at(mid, 4.778), at(mid, 4.852), .089, '#ffe5ae', { sides: 6, ...warm });
    }
  }
  for (const x of [2.321, 15.378]) m.parts.bar(at([x, .428], -.589), at([x, .428], top - .236),
    .172, '#625853', { ...steel, sides: m.fine ? 10 : 6 });
  block(m, f, 2.016, 15.667, 3.123, 3.97, .043, .643, ink, steel, 'flrtu');
  wordmark(m, f, 'HOTEL SAMJUNG', 9.113, 3.338, .651, .462, name, { serif: true, stretch: .93, thick: .125 });
  for (const [i, x] of [4.326, 7.303, 10.28, 13.257].entries()) {
    doors(m, f, x, foot, .098, 2.913, 2.915, { lip: .286, frame: ink, trim: '#ac976f', handles: i === 1 || i === 2 });
  }
}

function foyer(m, faces, rock) {
  const [first, turn, hall] = faces;
  bridge(m, first, rock);
  plain(m, turn, 0, turn.L, -1.883, low, rock);
  plain(m, hall, 0, hall.L, -1.907, foot, rock);
  groundGlass(m, hall, 0, hall.L, 22, 7.968, 0);
  m.slab(hall, 0, hall.L, 7.968, low, -.98, .146, rock, 'flru');
  fan(m, hall);
  const bend = faces.slice(3, 9);
  for (const g of bend) {
    plain(m, g, 0, g.L, -1.867, foot, rock);
    const cols = Math.max(1, Math.round(g.L / 1.044));
    glazed(m, g, 0, g.L, foot, 8.918, { cols, rows: 6, spandrel: 0, line: .094,
      frame: silver, tones: hallGlass, finish: glass, seed: 805 * g.L });
    plain(m, g, 0, g.L, 8.918, low, rock);
  }
  wrapBand(m, bend, 8.705, 9.043, .196, m.finish('metal-cassette', '#3f4750'));
}

function garden(m, rock, stone) {
  // 항공 사진에서 네모난 두 정원 사이로 통로가 나 있다.
  const y = 8.85;
  for (const u of [55.1, 66.3]) {
    plinth(m, rect(u, u + 9, -19.8, -6.55), y, y + .47, rock, m.finish('concrete', '#82805e'));
    if (!m.fine) continue;
    for (let i = 0; i < 2; i++) {
      const z = -16.51 + 6.32 * i;
      crate(m, u + .43, u + 8.57, y + .47, y + .603, z - 2.75, z + 2.75, '#8c8979', matt, '#737957');
      for (let j = 0; j < 6; j++) {
        const x = u + 1.37 + 3.14 * (j % 3), pin = (h, d) => m.place([x, y + h, z + (j < 3 ? -1.612 : 1.625) + d]);
        m.parts.bar(pin(.588, 0), pin(1.18, .207), .176, '#5d4c41', { sides: 5 });
        m.parts.bar(pin(.832, .066), pin(1.51 + (j % 3) * .178, .362), .881, j % 2 ? '#4c6a3a' : '#6d7a47',
          { ...matt, sides: 7, end: .417 });
      }
    }
  }
  const f = wall([52.38, -.76], [81.85, -.76]);
  m.slab(f, 0, f.L, y, y + .546, -.36, 0, stone, 'flrt');
}

function lower(m, f, east, rock) {
  // 왼쪽 난간 뒤에 폭이 좁은 창이 서며 오른쪽 별관은 유리가 층 사이 돌띠를 감싼다.
  plain(m, f, 0, f.L, -2.21, foot, rock);
  if (east) {
    glazed(m, f, 0, f.L, foot, 2.978, { cols: 25, rows: 2, tones: sky, spandrel: 0, line: .127, frame: silver, finish: glass });
    plain(m, f, 0, f.L, 2.978, 4.239, rock);
    glazed(m, f, 0, f.L, 4.239, 7.86, { cols: 25, rows: 2, tones: sky, spandrel: 0, line: .127, frame: silver, finish: glass });
    m.slab(f, 0, f.L, 7.86, 8.85, -1.27, .041, rock, 'flu');
    return;
  }
  glazed(m, f, 0, f.L, foot, 4.376, { cols: 11, rows: 1, tones: ['#494d4d', '#323841'], line: .083, spandrel: 0 });
  glazed(m, f, 0, f.L, 4.376, 8.804, { cols: 11, rows: 3, tones: sky, line: .115, spandrel: 0 });
  m.slab(f, 0, f.L, 8.804, low, -.74, .133, rock, 'flru');
  if (!m.fine) return;
  block(m, f, 0, f.L, 4.175, 4.458, -.02, .483, '#65676a', steel, 'flrtu');
  for (let i = 0; i <= 11; i++) {
    const u = i * f.L / 11;
    block(m, f, u - .13, u + .13, foot, 4.177, -.05, .177, '#a09c93', steel, 'flr');
    block(m, f, u - .033, u + .033, 4.456, 5.468, .293, .381, '#8a8881', steel, 'flr');
  }
  for (let i = 0; i <= 3; i++) block(m, f, 0, f.L, 4.61 + i * .27, 4.669 + i * .27, .31, .41, '#bbb9b2', steel, 'ftu');
}

// 1층의 오르막을 따라 천천히 높아지는 관목. 줄기에서 갈라진 가지마다 잎 덩어리를 놓는다.
function hedge(m, x, z, h, n) {
  const root = m.place([x, .991, z]);
  const shade = [[], [], [], []], keys = ['#213b2b', '#394b29', '#46582e', '#65723d'];
  for (let j = 0; j < 8; j++) {
    const angle = j * 2.37 + n, arm = j === 7 ? 0 : .424 + .14 * Math.sin(n * j);
    const a = x + arm * Math.sin(angle), b = z + arm * Math.cos(angle) * 1.575;
    const y = 1.036 + h * (j === 7 ? .818 : .338 + j * .061);
    const radius = .426 + .124 * Math.sin(n + j);
    const start = m.place([a, y - .321, b]);
    m.parts.bar(root, start, .041, '#514032', { sides: 4, end: .018 });
    const top = m.place([a + .044, y + .407, b + .054]);
    const leaf = (k, high) => {
      const phi = (k % 6) * Math.PI / 3 + .487 * high + angle, r = radius * (1.04 - high * .288 + .149 * Math.sin(phi * 4));
      return m.place([a + Math.cos(phi) * r, y + .318 * high - .107 + .099 * Math.cos(phi * 2), b + Math.sin(phi) * r]);
    };
    for (let k = 0; k < 6; k++) {
      const a0 = leaf(k, 0), b0 = leaf(k + 1, 0), a1 = leaf(k, 1), b1 = leaf(k + 1, 1);
      const tint = (k + n + j) % 2;
      shade[0].push(...start, ...a0, ...b0);
      shade[1 + tint].push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
      shade[2 + tint].push(...a1, ...top, ...b1);
    }
  }
  shade.forEach((q, i) => m.parts.flat(q, keys[i], matt));
}

function driveway(m, stone) {
  const path = [[1.2, -2], [22, -2], [22, -5.8], [51.6, -5.8], [51.6, -.02], [55.34, -.02],
    [55.34, -12.654], [1.24, -12.62]];
  plinth(m, path, -2.081, .097, stone, m.finish('concrete', '#777679'));
  plinth(m, [[3.011, -6.794], [16.989, -4.358], [17.374, -6.658], [3.373, -9.505]], -.185, 1.034, stone);
  if (m.fine) {
    for (let i = 0; i < 13; i++) {
      const x = 3.519 + i * .923;
      hedge(m, x, -7.83 + .169 * (x - 3.81) + .188 * Math.sin(i * 2.125), 1.529 + .277 * Math.cos(i * 1.65), i);
    }
    const bed = wall([3.011, -6.794], [16.989, -4.358]);
    joints(m, bed, -.084, 1.013, 2, 15, '#656364', { line: .017 });
    for (let j = 0; j < 2; j++) {
      const g = wall([19.86, -4.314 + j * .358], [40.81, -1.812 + j * .358]);
      block(m, g, 0, g.L, -.143, foot - .087 * j, -.431, 0, '#a69d8e', matt, 'flrt');
    }
  }
}

export function samjungHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#9d9388', .26, .24);
  const rock = m.finish('stone-large', '#765548', .218, .29);
  const faces = sides(court);
  driveway(m, stone);
  foyer(m, faces, rock);
  lower(m, faces[9], true, rock);
  lower(m, faces.at(-1), false, rock);
  for (const [i, g] of faces.entries()) {
    if (i < 10 || g === faces.at(-1)) continue;
    plain(m, g, 0, g.L, -2.11, i < 12 ? 8.85 : low, rock);
  }
  const joint = [51.6, -22.4];
  surface(m, [...court.slice(0, 10), joint, ...court.slice(12)], low, m.finish('concrete', '#837e75'));
  surface(m, [court[9], court[10], court[11], joint], 8.85, stone);
  const seam = wall(court[9], joint);
  plain(m, seam, 0, seam.L, 8.85, low, rock);
  garden(m, rock, stone);
  guest(m, stone, m.finish('stone-large', '#796961', .229, .19));
  return m.build('호텔 삼정');
}
