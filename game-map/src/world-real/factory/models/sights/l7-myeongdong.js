// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 퇴계로 쪽과 뒤쪽의 넓은 두 날개 사이에 좁은 객실동이 선다.
import { Mason, front } from '../mason.js';
import { crate } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, grid, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const foot = [[.2, 0], [18.9, 0], [19.4, -1.45], [16, -1.65], [16, -25.75], [22.75, -25.75],
  [22.35, -32.75], [19.1, -32.75], [19.5, -34.25], [0, -34.2], [.2, -25.85], [.9, -25.3]];
const wing = [[.3, 0], [23.45, 0], [23.45, -8.8], [16.25, -8.8], [16.25, -25.65],
  [23.3, -25.65], [23.3, -34.2], [.15, -34.2], [.15, -25.5], [-.9, -25.5], [-.9, -10.85], [.84, -10.85], [.84, -8.8], [.3, -8.8]];
export const footprint = [foot];

// 사진에서 잰 색은 햇빛을 받은 결과다. 그대로 칠하면 지도의 햇빛을 또 받아 저녁에 하얗게 번진다.
// 지도의 한낮 빛에서 사진의 밝기(225·225·223)가 나오는 반사율로 칠하고, 노란 판과 글자도 같은 몫(0.61배)으로 낮춘다.
const white = '#b4b4b2', gold = '#c4a107', print = '#8f7a24';

function terrace(m, stone) {
  const y = 67.45, shadow = m.finish('metal-rib', '#494f50');
  const rear = [[.84, -8.8], ...wing.slice(3, 12)];
  roof(m, rear, y, 68.63, stone, m.finish('concrete', '#565957'), .42);
  // 옥상 테라스에는 퇴계로 건너편에서 하늘까지 보이는 긴 구멍 여섯 개가 있다.
  const ledge = 69.81, top = 78.8;
  m.floor(rect(.3, 23.45, -8.8, 0), ledge, shadow);
  for (const x of [.3, 22.6]) m.box(x, x + .85, ledge, top, -8.8, 0, stone);
  for (const z of [-8.8, -.87]) m.box(1.15, 22.6, top - 1.55, top, z, z + .87, stone, 'fbtu');
  for (let i = 1; i < 6; i++) {
    const x = .3 + i * 23.15 / 6;
    m.box(x - .68, x + .68, ledge, top - 1.55, -.87, 0, stone, 'fblr');
    for (const h of [70.5, 74.25, 77.03]) {
      crate(m, x - .093, x + .093, h, h + .2, -8.8, -.87, '#474d50');
    }
  }
  for (const i of [0, 1, 2, 3, 4, 5]) {
    const x = .3 + (i + .5) * 23.15 / 6;
    const left = i ? x - 1.25 : 1.15, right = i === 5 ? 22.6 : x + 1.25;
    crate(m, left, right, ledge, ledge + .32, -.83, -.07, '#55595b');
    if (!m.fine) continue;
    for (const a of [left, right - .085]) {
      crate(m, a, a + .085, ledge + .32, top - 1.55, -.325, -.205, '#475254');
    }
    // 금속 창틀 윗면은 석재 보 밑에 완전히 묻힌다.
    crate(m, left + .085, right - .085, top - 1.73, top - 1.55, -.81, -.175, '#414747', undefined, null);
    crate(m, left + .085, right - .085, ledge + .71, ledge + .81, -.33, -.15, '#393c40');
    crate(m, left + .085, right - .085, ledge + .325, ledge + .403, -.272, -.245, '#aac0c3');
  }
  plain(m, wall([16.25, -8.8], [.84, -8.8]), 0, 15.41, 68.63, ledge, stone);
  plinth(m, rect(7.8, 14.8, -25.75, -16), y, y + 5.1, shadow, m.finish('concrete', '#b1a38f'));
  m.box(14.8, 15.78, y, y + 2.1, -25.6, -14.15, stone);
  m.box(8, 15.78, y, y + 1.29, -14.1, -8.81, shadow);
  panels(m, 8.04, 15.74, -14.05, -8.82, y + 1.345, 4, 5, '#475960');
  panels(m, .65, 11.35, -33.6, -27.4, y + .13, 10, 5, '#d4d1c7', '#777e7d', .055, .13);
  panels(m, .65, 5.05, -27.32, -25.6, y + .13, 4, 2, '#d4d1c7', '#777e7d', .055, .13);
  coolers(m, 12, 19.7, -33.55, -27.45, y, 1.95, 2);
  if (!m.fine) return;
  for (const x of [1.65, 4.55]) for (let i = 0; i < 5; i++) {
    const z = -14.15 - 2.4 * i;
    m.parts.bar(m.place([x, y, z]), m.place([x, y + 1.4, z]), .48, '#c4c9c3', { sides: 10, ...steel });
  }
  for (const z of [-18.15, -20.05, -21.95]) crate(m, 10.5, 12.15, y + 5.1, y + 5.94, z - .7, z + .7, '#cabfb1');
  for (const x of [20.15, 20.87, 21.59]) crate(m, x, x + .46, y, y + 1.4, -33.2, -27.1, '#7e847e');
}

// 창 한쪽의 세로살과 바로 위의 검은 가로 홈은 창틀과 다른 깊이에 있다.
function windows(m, f, a, b, count, stone, left) {
  const pitch = (b - a) / count, dy = 3.48, width = pitch * .56;
  grid(m, f, a, b, 14.8, 67, {
    cols: count, rows: 15, wall: stone, storey: dy, w: width, h: 2.07, sill: .74,
    depth: .29, bandIn: .025, tones: ['#81a09b', '#789293', '#849e99', '#718389'],
    frame: '#475353', line: .098, sheer: .23, seed: left ? 52 : 8,
  });
  if (!m.fine) return;
  const metal = m.finish('metal-cassette', '#a2aaa6');
  for (let j = 0; j < 15; j++) for (let i = 0; i < count; i++) {
    const x = a + (i + .5) * pitch, x0 = x - width / 2, x1 = x + width / 2;
    const y = 15.54 + j * dy, split = x + width * (left ? -.13 : .13);
    block(m, f, split - .045, split + .045, y, y + 2.07, -.265, -.183, '#435153', steel, 'flr');
    m.slab(f, x0, x1, y + 2.58, y + 2.69, -.02, .09, metal, 'flrtu');
    block(m, f, x0, x1, y + 2.46, y + 2.58, -.025, .02, '#30393c', steel);
  }
}

// 선이 꺾이는 곳에서 두 변의 법선을 합쳐 이웃한 선분의 끝을 맞춘다.
function sketch(m, f) {
  const stroke = (width, depth, points) => {
    const normals = points.slice(1).map(([x, y], i) => {
      const dx = x - points[i][0], dy = y - points[i][1], l = Math.hypot(dx, dy);
      return [-dy / l, dx / l];
    });
    const strip = points.map(([x, y], i) => {
      const [a, b] = normals[Math.max(0, i - 1)], [c, d] = normals[i] ?? [a, b];
      const w = .5 * width / (1 + a * c + b * d);
      return [-w, w].map(r => [x + r * (a + c), y + r * (b + d), depth]);
    });
    for (let i = 1; i < strip.length; i++) {
      m.leaf(f, [...strip[i - 1], strip[i][1], strip[i][0]], '#493b2b', { rough: .85 });
    }
  };
  stroke(.135, .082, [[4.86, 23.91], [5.39, 24.0], [6.73, 24.27]]);
  stroke(.078, .071, [[5.24, 24.0], [5.28, 24.25], [5.55, 24.49], [6.1, 24.15]]);
  stroke(.082, .076, [[5.11, 23.75], [5.11, 23.51], [5.24, 23.23], [5.37, 23.14]]);
  stroke(.12, .075, [[6.36, 23.88], [6.36, 23.5], [5.99, 23.33], [5.49, 23.27], [5.37, 22.91],
    [5.63, 22.33], [5.51, 22.12], [5.14, 21.65], [5.02, 20.75]]);
  stroke(.103, .073, [[6.12, 23.08], [6.62, 22.32], [6.38, 21.45], [6.51, 20.45]]);
  stroke(.11, .066, [[4.62, 22.72], [5.1, 22.48], [5.63, 22.33]]);
  stroke(.119, .064, [[6.38, 21.45], [7.71, 20.6]]);
  stroke(.11, .068, [[5.02, 20.75], [5.51, 19.87], [4.89, 18.28], [3.03, 17.25]]);
  stroke(.093, .072, [[5.27, 20.29], [5.05, 19.45], [6.25, 19.37], [6.51, 20.45]]);
  stroke(.083, .078, [[5.74, 19.34], [5.36, 17.4], [4.91, 16.14], [5.98, 16.11],
    [5.9, 16.88], [6.19, 18.99]]);
  stroke(.11, .069, [[6.25, 19.37], [6.7, 18.48], [6.85, 16.11], [7.43, 16.04],
    [7.43, 17.18], [7.25, 18.75], [6.51, 20.45]]);
  stroke(.082, .07, [[3.014, 17.199], [1.62, 17.6], [1.79, 16.68], [3.21, 16.18], [3.08, 17.119]]);
}

function yellow(m, f, stone) {
  plain(m, f, 0, f.L, 13.96, 69.81, stone);
  const graphite = '#393232';
  joints(m, f, 44.56, 78.8, 10, 3, '#949590', { depth: .014 });
  if (m.fine) {
    block(m, f, f.L - .18, f.L, 44.56, 78.8, 0, .055, '#c3c1ba', steel, 'fl');
    block(m, f, 0, .18, 44.56, 78.8, 0, .055, '#c3c1ba', steel, 'fr');
  }
  const type = { edge: '#554022', thick: .117, stretch: .94, depth: .18,
    finish: { rough: .52, metal: .55, glow: .16 } };
  wordmark(m, f, 'L7 HOTELS', 4.34, 71.15, .006, .94, '#614727', type);
  const emblem = (x, y, v) => m.place(m.on(f, x, y, v));
  const edge = (x, y, a, b, r) => m.parts.bar(emblem(x, y, .11), emblem(a, b, .11), r, '#76552f',
    { sides: m.fine ? 8 : 5, ...steel });
  edge(3.27, 75.63, 3.72, 75.02, .18);
  edge(3.72, 75.02, 4.86, 75.64, .18);
  edge(3.04, 74.64, 4.64, 74.64, .185);
  edge(4.64, 74.64, 3.59, 73.19, .165);
  block(m, f, .03, f.L - .025, 13.96, 44.56, 0, .05, gold, { rough: .86 });
  if (!m.fine) return;
  for (const [word, x, y] of [['lucky', 4.37, 41.13], ['to', 3.18, 39.04], ['meet', 4.43, 36.9], ['you!', 4.21, 34.75]]) {
    wordmark(m, f, word, x, y, .056, 2, graphite,
      { spacing: .127, thick: .123, stretch: .86, depth: .025, finish: { rough: .78 } });
  }
  sketch(m, f);
  for (const y of [31.05, 31.73]) {
    block(m, f, 1.59, 7.28, y, y + .104, .05, .069, print, { rough: .75 }, 'f');
  }
}

// 화분 받침 다리는 같은 길이이고 바닥만 한 단씩 낮아진다.
function bowl(m, x, y, z, phase) {
  const dark = '#323233', raised = y + .47;
  const rod = (a, b, r, color, end = r, sides = 6) =>
    m.parts.bar(m.place(a), m.place(b), r, color, { sides, end, rough: .76 });
  for (const a of [x - .21, x + .21]) {
    for (const b of [z - .21, z + .21]) crate(m, a - .015, a + .015, y, raised, b - .015, b + .015, dark);
    crate(m, a - .016, a + .016, y, y + .029, z - .195, z + .195, dark);
  }
  for (const b of [z - .21, z + .21]) crate(m, x - .195, x + .195, y, y + .03, b - .016, b + .016, dark);
  crate(m, x - .227, x + .227, raised, raised + .053, z - .227, z + .227, dark);
  rod([x, raised + .053, z], [x, raised + .2, z], .18, '#474648', .365, 12);
  rod([x, raised + .2, z], [x, raised + .31, z], .34, '#79804c', .18, 9);
  for (let i = 0; i < 6; i++) {
    const t = i * 2.4 + phase, a = Math.sin(t), b = Math.cos(t);
    const arm = d => [x + a * d, raised + .205 + .56 * d, z + b * d];
    rod(arm(.13), arm(.23), .113, i % 2 ? '#717142' : '#97965b', .044);
  }
  for (const i of [-1, 1]) {
    const a = x + .111 * i, top = raised + .607 + .075 * i;
    rod([x, raised + .21, z], [a, top + .046, z], .014, '#795542', .009);
    for (let j = 0; j < 4; j++) {
      const c = top + j * .029;
      rod([a, c - .056, z], [a + (j % 2 ? -.171 : .091) * i, c + .023, z + .054], .011, '#a34942', .018, 4);
    }
  }
}

function lobby(m, stone) {
  const shadow = m.finish('metal-cassette', '#24242c'), floor = m.finish('stone-large', '#bdb2a5');
  const jamb = wall([6.59, -3.5], [6.59, 0]), flank = wall([.38, -.99], [.38, 0]);
  const glass = ['#667882', '#758896', '#5b7480'];
  m.floor(foot, 4.9, stone);
  for (const [i, f] of sides(foot).entries()) {
    if (!i || i === 11) continue;
    plain(m, f, 0, f.L, -1.25, 4.9, stone);
    if (f.L > 4) joints(m, f, .1, 4.9, 3, Math.round(f.L / 2.36), '#9f9f9d');
  }
  const west = wall([.9, -25.3], [.38, -2.86]);
  shopfront(m, west, 0, west.L, -1.25, 4.9, { bay: 1.38, plane: 0, bar: 3.68, tones: glass });
  shopfront(m, front, 6.76, 18.9, -1.25, 4.9, { bay: 1.49, plane: 0, bar: 4.11, tones: glass });
  m.box(6.59, 6.76, -1.25, 4.9, -3.5, 0, shadow, 'fl');
  m.box(.2, .38, -1.25, -.36, -3.5, 0, floor);
  m.box(.38, 6.59, -1.25, -.12, -3.5, 0, floor);
  m.box(.38, 1.35, -.12, 4, -.99, 0, stone, 'fblr');
  m.box(.38, 6.59, 4, 4.22, -3.5, 0, shadow, 'flu');
  shopfront(m, front, .38, 6.59, 4.22, 4.9, { plane: 0, bay: 1.1, tones: glass });
  shopfront(m, wall([.38, -2.86], [.38, 0]), 0, 2.86, 4.22, 4.9, { plane: 0, bay: 1.01, tones: glass });
  shopfront(m, front, .38, 6.59, -.12, 4, { bay: 1.22, plane: -3.5, bar: 2.53, tones: ['#293541', '#2e3a3e'] });
  shopfront(m, wall([.38, -3.5], [.38, -.99]), 0, 2.51, -.12, 4, { plane: 0, bay: .84, bar: 2.53, tones: ['#1c2529', '#242c2d'], frame: '#252627' });
  doors(m, front, 4.17, -.12, -3.485, 2.34, 2.53,
    { handles: true, trim: '#444342', frame: '#303338', glass: ['#2e3a42', '#383e45'] });
  if (!m.fine) return;
  for (const y of [1.144, 2.181, 3.218]) {
    block(m, front, .38, 1.35, y, y + .015, 0, .008, '#978b82', steel, 'f');
    block(m, flank, 0, .99, y, y + .015, 0, .008, '#978b82', steel, 'f');
  }
  block(m, front, .877, .889, -.12, 4, 0, .007, '#ac9f96', steel, 'f');
  block(m, front, .595, .785, 1.543, 1.798, 0, .013, '#595556', steel);
  wordmark(m, front, '137', .69, 1.64, .016, .071, '#eee4bc', { stretch: .76, depth: .01 });
  const side = wall([.38, -2.86], [.38, -.99]);
  for (const [u, y] of [[.45, 2.45], [.67, 1.91], [.95, 2.37], [1.21, 1.86], [1.39, 1.65]]) {
    const pos = h => m.place(m.on(side, u, h, .022));
    m.parts.bar(pos(y), pos(y + .065), .034, '#ffda96', { sides: 7, glow: 1.42 });
  }
  for (let j = 1; j < 4; j++) {
    const u = j * .875;
    block(m, jamb, u, u + .016, -.12, 4, 0, .006, '#494747', steel, 'f');
  }
  // 돌출된 노란 표장은 곡선 두 줄이 교차한다. 두 판 사이에 검은 벽이 드러난다.
  block(m, jamb, 3.047, 3.433, 1.818, 2.205, 0, .021, '#f6ce44', steel, 'flrtu');
  block(m, jamb, 3.047, 3.433, 1.681, 1.793, 0, .021, '#f3c708', steel, 'flrtu');
  const ink = '#473e33', type = { depth: .003, spacing: .176, thick: .128, stretch: .944 };
  wordmark(m, jamb, 'L7 HOTELS', 3.24, 1.949, .024, .034, ink, type);
  wordmark(m, jamb, 'MYEONGDONG', 3.24, 1.891, .024, .024, ink, type);
  wordmark(m, jamb, 'styled lodging by LOTTE', 3.24, 1.726, .024, .0207, ink, { ...type, spacing: .147, thick: .168 });
  const ribbon = [[-.019, .077], [-.019, .061], [-.008, .049], [.012, .042], [.034, .044],
    [.045, .051], [.049, .064], [.043, .071], [.032, .073], [.019, .067], [.012, .058],
    [-.014, .015], [-.026, .01], [-.039, .012], [-.047, .021], [-.043, .031],
    [-.036, .035], [-.026, .034], [.009, .015], [.031, .014], [.01, -.005], [-.003, -.025],
    [-.014, -.049], [-.016, -.072]];
  const pin = ([x, y]) => m.place(m.on(jamb, 3.24 + x, 2.083 + y, .029));
  for (let i = 1; i < ribbon.length; i++) m.parts.bar(pin(ribbon[i - 1]), pin(ribbon[i]), .0037, ink, { sides: 5 });
  for (const [f, a] of [[front, .785], [flank, .46]]) {
    block(m, f, a - .08, a + .08, 3.52, 3.63, 0, .21, '#d7cfc6', steel, 'flrtu');
    const pos = y => m.place(m.on(f, a, y, .19));
    m.parts.bar(pos(3.46), pos(3.565), .124, '#e5ddd0', { end: .093, sides: 10, ...steel });
    m.parts.bar(pos(3.39), pos(3.46), .039, '#514e4d', { end: .075, sides: 10, ...steel });
  }
  for (const z of [-.38, -1.76]) for (const x of [2.73, 4.14, 5.55]) {
    m.parts.bar(m.place([x, 3.983, z]), m.place([x, 4, z]), .105, '#fff1d3', { sides: 10, glow: 1.17 });
  }
  for (let i = 0; i < 3; i++) {
    const x = -.21 + .81 * i, y = -.36 + .12 * i;
    m.box(x, x + .81, -1.25, y, 0, .88, floor, 'flt');
    bowl(m, x + .405, y, .445, i);
  }
  m.box(2.22, 6.59, -1.25, -.179, 0, .88, floor, 'flrt');
  crate(m, 2.24, 6.58, -.179, -.163, .4, .65, '#caa865');
  crate(m, 5.68, 6.33, -.12, -.042, -2.91, -2.33, '#262728');
  crate(m, 5.72, 6.29, -.042, 1.37, -2.68, -2.56, '#343234');
  block(m, front, 5.746, 6.267, .09, 1.287, -2.56, -2.55, '#7096a4', steel, 'f');
  block(m, front, 5.75, 6.26, .09, .54, -2.55, -2.54, '#dad0c3', steel, 'f');
}

// 2층 앞쪽에만 유리 난간이 튀어나온다. 금색 글자는 난간 아래 검은 턱에 붙인다.
function shops(m, faces) {
  const dark = '#22272a', tones = ['#526672', '#596e7e', '#5a6c74', '#486370'];
  for (const i of [0, 9, 13]) {
    const f = faces[i], high = i === 9 ? 10.15 : 13.96;
    shopfront(m, f, 0, f.L, 4.9, high, { bay: i === 13 ? 2.86 : 1.1, bar: 4.13, plane: 0, frame: dark, tones });
    if (!m.fine) continue;
    for (const y of [7.52, 9, high - .46]) {
      block(m, f, 0, f.L, y, y + .067, .015, .054, '#4d5550', steel, 'ftu');
    }
    for (const y of [5.42, 8.71]) {
      block(m, f, 0, f.L, y, y + .088, .023, .071, '#1c2728', steel, 'ftu');
    }
  }
  for (const x of [.96, 8.11, 15.5, 22.7]) {
    block(m, front, x - .47, x + .47, 4.9, 9.03, .016, .25, '#bcb9b0', steel, 'flrt');
    block(m, front, x - .28, x + .28, 9.03, 13.9, .015, .043, '#929887', steel, 'flr');
  }
  shopfront(m, front, .65, 23.15, 4.22, 6.68, { plane: .28, bay: .94, bar: 1.54,
    frame: '#48565c', tones: ['#88a4b4', '#9cb1b9', '#7e96a1', '#acc1ca'] });
  block(m, front, .65, 23.15, 4.11, 4.22, 0, .31, '#3d3e48', steel, 'flrtu');
  for (const x of [.65, 23.15]) {
    crate(m, x - .032, x + .032, 4.22, 6.68, .274, .3, dark);
    crate(m, x - .028, x + .028, 4.3, 6.65, 0, .274, '#475563');
  }
  block(m, front, 1.03, 3.4, 4.115, 4.252, .31, .352, '#2b2a2e', steel, 'flrtu');
  wordmark(m, front, 'L7 HOTELS', 2.21, 4.258, .36, .346, '#e7b664',
    { spacing: .14, stretch: .89, thick: .108, edge: '#422e26', depth: .08, far: 0 });
}

export function l7Myeongdong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', white, .22, .25);
  lobby(m, stone);
  soffit(m, wing, 4.9, stone);
  const walls = sides(wing), shadow = m.finish('metal-rib', '#393c42');
  for (const [i, f] of walls.entries()) {
    if (i === 0 || i === 9) {
      if (i === 9) {
        grid(m, f, 0, f.L, 10.15, 14.8, { rows: 1, cols: 5, storey: 4.65,
          wall: stone, w: 1.4, h: 3.42, sill: .62, tones: ['#4e5759', '#363d3f'], line: .09 });
      } else plain(m, f, 0, f.L, 13.96, 14.8, stone);
      windows(m, f, 0, f.L, i === 0 ? 6 : 5, stone, i === 9);
      plain(m, f, 0, f.L, 67, i === 9 ? 68.63 : 69.81, stone);
    } else if (i === 13) yellow(m, f, stone);
    else if (i === 7) {
      plain(m, f, 0, f.L, 4.9, 65.03, stone);
      grid(m, f, 0, f.L, 65.03, 68.63, { rows: 1, cols: 2, storey: 3.6, ends: [.36, 4.48],
        wall: stone, w: 1.31, h: 2.44, sill: .52, tones: ['#708788', '#556665'], bar: 1.48, line: .08 });
      joints(m, f, 14.8, 67, 15, 3, '#969793');
    } else {
      const high = i < 3 || i === 12 ? 69.81 : 68.63;
      plain(m, f, 0, f.L, 4.9, high, i === 11 ? shadow : stone);
      if (i === 11 && m.fine) {
        for (let j = 0; j < 15; j++) {
          const y = 15.54 + 3.48 * j;
          block(m, f, .26, f.L - .26, y, y + 2.07, 0, .009, '#232932', steel, 'flr');
        }
      } else if (f.L > 4) {
        joints(m, f, 14.8, 67, 15, Math.round(f.L / 3.87), '#929390');
        block(m, f, .09, f.L - .09, high - .18, high, 0, .084, '#adada7', steel, 'flrtu');
      }
    }
  }
  shops(m, walls);
  terrace(m, stone);
  return m.build('L7 명동');
}
