// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 을지로와 서울광장이 만나는 모서리. 객실동의 북서쪽 벽이 모형의 앞이다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, grid, inset, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { wordmark } from './parts-hotel4-type.js';
import { coolers, drum, joints, pad, plinth, rect, reveal, roof, soffit } from './parts-hotel4.js';

const lobby = [[0, -9], [15.4, -.95], [19.35, -.1], [23.2, 0], [27.05, -.15], [31.8, -1.4],
  [36.35, -3.6], [52.45, -12.7], [53.65, -15.65], [45.45, -46.4], [23.15, -47.25]];
const upper = [[8.6, -8.4], [46.6, -8.4], [46.6, -45.35], [24.1, -45.35],
  [21, -38.5], [20.9, -33.45], [17.95, -33.45], [8.65, -19.45]];
export const footprint = [lobby];

function plant(m, stone) {
  const green = m.finish('concrete', '#487b63', .44, .28), y = 88.9;
  roof(m, upper, y, 90, stone, green, .42);
  // 헬기장 바깥으로 왼쪽 사다리와 오른쪽 옥상 출입부가 드러난다.
  const landing = pad(m, 31.4, -29.4, y + 3.1, 14.85, { turn: Math.PI / 2, base: '#4b8069', inset: true });
  plinth(m, rect(23.6, 39.3, -37.7, -17.65), y, y + 3.1, stone, green, [landing]);
  coolers(m, 30.6, 35.5, -44.6, -38.65, y, 1.95, 2);
  coolers(m, 37.9, 42.85, -44.6, -38.65, y, 1.95, 2);
  crate(m, 35, 39, y + 3.1, y + 4.3, -21.55, -17.9, '#77948b', undefined, '#98bdb0');
  if (!m.fine) return;
  for (const [x, z] of [[12.1, -18.8], [14.8, -22.3], [14.95, -24.7], [15.05, -26.5]]) {
    m.parts.bar(m.place([x, y, z]), m.place([x, y + 1.12, z]), .62, '#cecdc8', { sides: 12 });
  }
  for (let j = 0; j < 7; j++) {
    const t = j / 7;
    crate(m, 19.8 + 3.8 * t, 19.8 + 3.8 * (j + 1) / 7, y, y + (j + 1) * .44, -27.15, -25.6, '#94978b');
  }
  deck(m, front, 39.4, 46.25, y + .055, -31.6, -28.4, '#668772');
}

const podium = 22.5, cornice = 78.6;
const tones = ['#808b9d', '#65718b', '#8995b4', '#7787a3'];
const steelwork = '#262934';

// 광장 쪽의 흰 돌기둥 사이마다 두 칸씩. 맨 위 두 줄만 한 칸으로 넓어진다.
function plaza(m, f, ivory, grey) {
  const step = f.L / 5;
  for (let i = 0; i <= 5; i++) {
    const x = i * step, a = Math.max(0, x - .5), b = Math.min(f.L, x + .5);
    plain(m, f, a, b, podium, 88.3, ivory);
    if (i === 5) continue;
    const end = x + step - .5;
    reveal(m, f, b, end, podium, 88.3, -.24, 0, ivory, 'lrt');
    grid(m, f, b, end, podium, cornice, {
      cols: 2, rows: 20, ends: [0, 0], w: 2.79, h: 1.57, storey: (cornice - podium) / 20,
      sill: .62, depth: .27, plane: -.24, wall: grey, bandIn: .085, tones, frame: '#272d35',
      bar: .55, split: 3, line: .055, sheer: .19, seed: 46 - i,
    });
    for (const [y, h] of [[cornice, 80.12], [82.55, 84.22]]) {
      block(m, f, b, end, y, h, -.43, -.22, steelwork, steel, 'ftu');
    }
    for (const [y, h] of [[80.12, 82.55], [84.22, 88.3]]) {
      glazed(m, f, b, end, y, h, { cols: 5, rows: 1, frame: '#43464c', tones, line: .076,
        spandrel: 0, plane: -.43, seed: i + 31, room: 5 });
      if (h === 88.3) block(m, f, b, end, 86, 86.32, -.43, -.23, '#cecdc4', steel, 'ftu');
    }
  }
  block(m, f, 0, f.L, 88.3, 90, 0, .095, steelwork, steel, 'flrtu');
}

// 등급 사진에 보이는 서쪽의 깊은 세로 창과 양옆 흰 측벽.
function west(m, f, ivory, grey) {
  const a = 7.02, b = 18.79, wrap = 5.1;
  plain(m, f, 0, a, podium, cornice, ivory);
  plain(m, f, wrap, a, cornice, 90, ivory);
  plain(m, f, 0, .58, cornice, 88.3, ivory);
  plain(m, f, 0, wrap, 88.3, 90, ivory);
  reveal(m, f, .58, wrap, cornice, 88.3, -.38, 0, ivory);
  for (const [y, h] of [[cornice, 80.12], [82.55, 84.22]]) {
    block(m, f, .58, wrap, y, h, -.39, -.18, steelwork, steel, 'ftu');
  }
  for (const [y, h] of [[80.12, 82.55], [84.22, 88.3]]) {
    glazed(m, f, .58, wrap, y, h, { cols: 3, rows: 1, plane: -.38, spandrel: 0, frame: '#33393f',
      tones, seed: 8, room: 3 });
    if (h === 88.3) block(m, f, .58, wrap, 86, 86.32, -.39, -.18, '#cecdc4', steel, 'ftu');
  }
  block(m, f, 0, wrap, 88.3, 90, 0, .088, steelwork, steel, 'frtu');
  // 옥상 통로 끝의 돌출부가 옆벽의 가는 창줄을 가린다.
  m.slab(f, 20, 23.05, podium, 90.4, 0, 2.08, ivory, 'flrtu');
  const cap = y => m.place(m.on(f, 21.53, y, 1.05));
  m.parts.bar(cap(90.4), cap(91.01), .77, '#383730', { sides: m.fine ? 12 : 6 });
  if (m.fine) for (let j = 1; j < 23; j++) {
    const y = podium + j * 2.89;
    block(m, f, 20, 23.05, y, y + .061, 2.08, 2.10, '#919194', steel, 'f');
  }
  plain(m, f, b, f.L, podium, 90, ivory);
  plain(m, f, a, b, cornice, 90, ivory);
  reveal(m, f, a, b, podium, cornice, -.52, 0, ivory, 'lrt');
  grid(m, f, a, b, podium, cornice, {
    cols: 4, rows: 20, plane: -.52, wall: grey, tones, depth: .3, w: 2.49, h: 1.57,
    storey: (cornice - podium) / 20, bandIn: .08, sill: .62, frame: '#383c40', bar: .55, split: 2,
  });
  if (m.fine) for (let i = 1; i < 22; i++) {
    const y = podium + i * 2.98;
    for (const [x0, x1] of [[0, a], [b, f.L]]) {
      block(m, f, x0, x1, y, y + .047, 0, .015, '#9a9d97', steel, 'f');
    }
  }
}

// 가림벽의 가는 가로살은 층을 나누는 굵은 띠보다 뒤에 놓는다.
// 그 사이 구멍으로 뒤쪽의 유리와 조명이 보인다.
function screen(m, f, count, edge, i) {
  // 양 끝은 흰 수직 테두리가 차지한다. 테두리 안쪽부터 칸을 재면 첫 열과 끝 열이 뚫린다.
  const gapToEdge = (edge.ox - f.ox) * f.tx + (edge.oz - f.oz) * f.tz;
  const from = i === 0 ? gapToEdge + .48 : 0;
  const to = i === 6 ? gapToEdge + edge.L - .48 : f.L;
  f = wall([f.ox + from * f.tx, f.oz + from * f.tz], [f.ox + to * f.tx, f.oz + to * f.tz]);
  const low = 8.68, high = 21.48, pitch = (high - low) / 4;
  const gap = f.L / count, face = '#ccb49c', rim = '#a88971';
  if (!m.fine) {
    block(m, f, 0, f.L, low, high, -.08, 0, '#9e795a', steel, 'f');
    for (let i = 1; i < 4; i++) {
      const y = low + i * pitch;
      block(m, f, 0, f.L, y - .15, y + .15, 0, .04, face, steel, 'f');
    }
    return;
  }
  const leaf = (l, r, a, b, plane, paint) =>
    m.leaf(f, [[l, a, plane], [r, a, plane], [r, b, plane], [l, b, plane]], paint, { rough: .59, metal: .2 });
  const dot = (x, y) => m.leaf(f, [[x - .119, y, .047], [x, y - .123, .047],
    [x + .119, y, .047], [x, y + .123, .047]], '#916c55', { rough: .84 });
  const half = gap * .255;
  for (let i = 0; i <= count; i++) {
    const x = gap * i;
    const a = Math.max(0, x - half), b = Math.min(f.L, x + half);
    block(m, f, a, b, low, high, -.14, .013, i % 3 ? face : '#c5ac93', steel,
      i === 0 ? 'fr' : i === count ? 'fl' : 'flr');
    if (!i || i === count) continue;
    for (let row = 0; row < 4; row++) for (let k = 0; k < 6; k++) {
      dot(x, low + row * pitch + .2 + (k + .5) * (pitch - .4) / 6);
    }
  }
  for (let j = 0; j < 4; j++) {
    const y = low + j * pitch;
    leaf(0, f.L, y, y + .2, .028, face);
    leaf(0, f.L, y + pitch - .2, y + pitch, .028, face);
    for (let k = 0; k <= 6; k++) {
      const yi = y + .2 + k * (pitch - .4) / 6;
      leaf(0, f.L, yi - .063, yi + .063, -.023, k % 2 ? face : rim);
    }
  }
}

function facade(m, stone) {
  const brown = m.finish('metal-cassette', '#936c59');
  const outer = inset(lobby, -.42), fascia = inset(lobby, -.53);
  const mesh = sides(outer), edges = sides(fascia), walls = sides(lobby);
  for (let i = 0; i < 7; i++) {
    const f = walls[i], edge = edges[i];
    glazed(m, f, 0, f.L, 8, podium, { rows: 4, cols: Math.round(f.L / 1.42), line: .09, spandrel: 1.2,
      tones: ['#914d26', '#94562e', '#aa6333'], dark: ['#633e2c'], room: 4, seed: i + 14 });
    screen(m, mesh[i], [25, 6, 5, 5, 7, 7, 26][i], edge, i);
    plain(m, edge, 0, edge.L, 8, 8.68, stone);
    plain(m, edge, 0, edge.L, 21.48, podium, stone);
    const [a, b, c, d] = [lobby[i], lobby[i + 1], fascia[i + 1], fascia[i]];
    for (const [h, normal, material] of [[8, -1, stone], [8.68, 1, brown], [21.48, -1, brown], [podium, 1, stone]]) {
      m.poly([a, b, c, d].map(([x, z]) => [x, h, z]), material, [0, normal, 0]);
    }
  }
  for (const i of [0, 7]) {
    const end = i ? wall(fascia[i], lobby[i]) : wall(lobby[i], fascia[i]);
    plain(m, end, 0, end.L, 8, podium, stone);
    const edge = edges[i ? 6 : 0];
    plain(m, edge, i ? edge.L - .48 : 0, i ? edge.L : .48, 8.68, 21.48, stone);
  }
  // 회색 루버가 서쪽 끝의 큰 글자 뒤까지 올라온다.
  const vents = walls[6];
  block(m, vents, -3.85, vents.L + 1.55, podium, 26.15, -.24, .13, '#343940', steel, 'flrt');
  if (m.fine) {
    for (let i = 0; i < 15; i++) {
      const y = podium + .023 + i * .24;
      block(m, vents, -3.85, vents.L + 1.55, y, y + .076, .13, .33, '#899397', steel, 'flrtu');
    }
    for (let i = 0; i <= 24; i++) {
      const x = -3.82 + (vents.L + 5.26) * i / 24;
      block(m, vents, x, x + .07, podium, 26.09, .13, .28, '#6b7475', steel, 'flr');
    }
  }
  const name = edges[6];
  wordmark(m, name, 'PRESIDENT', name.L - 5.72, 21.59, .008, 1.22, '#e5e5ef',
    { stretch: .984, serif: true, spacing: .267, thick: .144, edge: '#282d45', depth: .25 });
  wordmark(m, name, 'Hotel', name.L - 13.44, 22.22, .01, .51, '#e4e4f1',
    { stretch: 1.49, thick: .09, depth: .1, edge: '#292f4a' });
  wordmark(m, name, '프레지던트호텔', name.L - 13.44, 21.56, .01, .46, '#f6f2f3',
    { stretch: .9, thick: .09, depth: .09, edge: '#292f4a', far: 0 });
}

// 을지로 쪽 출입구. 왼쪽 경사로와 여덟 단 계단은 같은 돌 참에서 만난다.
function entrance(m, f, a, b, black) {
  const h = 1.16, ceiling = 4.54, u = (a + b) / 2;
  reveal(m, f, a, b, 0, ceiling, -4.52, 0, black, 'lr');
  m.slab(f, a, b, ceiling, ceiling, -4.52, 0, m.finish('concrete', '#e5d5bc'), 'u');
  const step = m.finish('stone-large', '#998f7c', .55, .6);
  const brass = '#b38e5c', warm = '#fff0be';
  const xyz = (x, y, z) => m.place(m.on(f, x, y, z));
  m.slab(f, a, b, -.2, h, -4.52, -2.56, step, 'ft');
  shopfront(m, f, a, b, h, ceiling, { plane: -4.52, tones: ['#e7bd80', '#e5b473'], frame: brass, bay: 1.08 });
  drum(m, f, u + .26, h, -3.48, .92, 2.04, { crown: .19, color: '#956338', glass: '#f6c181' });
  const post = m.finish('stone-large', '#e3c395', .12, .28);
  m.slab(f, a, b, 3.2, ceiling, -4.49, -4.24, post, 'fu');
  // 둥근 윗유리와 그 위를 따라가는 글자. 각 글자의 정점도 같은 원을 따라 놓는다.
  const curve = (_, t, y, d) => m.on(f, u + .26 + d * Math.sin(t), y, -3.48 + d * Math.cos(t));
  const glass = { rough: .23, metal: .18, glow: .61 };
  const steps = m.fine ? 24 : 6;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps - .5) * Math.PI, next = t + Math.PI / steps;
    const ring = (a, y) => m.place(curve(f, a, y, .927));
    // 회전문 위에 비친 로비와 고정 유리의 세로 이음.
    const tone = ['#d8bb8e', '#f0dbad', '#f8ddad', '#be9968', '#d3b485', '#ab8159'][i % 6];
    m.parts.flat([ring(t, 3.2), ring(next, 3.2), ring(next, ceiling), ring(t, 3.2),
      ring(next, ceiling), ring(t, ceiling)].flat(), tone, glass);
    if (m.fine && i % 5 === 2) {
      const edge = (a, y) => m.place(curve(f, a, y, .928));
      const p0 = edge(t, 3.22), p1 = edge(t + .012, 3.22);
      const p2 = edge(t + .012, 4.51), p3 = edge(t, 4.51);
      m.parts.flat([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], brass, steel);
    }
  }
  if (m.fine) {
    const curved = { fine: true, parts: m.parts, on: curve, place: p => m.place(p) };
    wordmark(curved, f, 'HOTEL PRESIDENT', 0, 3.44, .933, .164, '#3c2b21',
      { depth: .012, stretch: 1.18, thick: .12, finish: steel });
    const x = u - 1.54;
    block(m, f, x - .021, x + .021, 1.73, 2.42, -4.39, -4.35, brass, steel, 'flrtu');
    for (const y of [1.8, 2.31]) block(m, f, x - .015, x + .015, y, y + .028, -4.52, -4.39, brass, steel, 'lrtu');
  }
  // 회전문 세로 테두리와 안쪽 천장에 이어진 작은 매입등.
  if (m.fine) {
    for (const side of [-1, 1]) {
      const x = u + .26 + side * .81;
      block(m, f, x - .033, x + .033, h, 3.28, -3.38, -3.14, '#c59354', steel, 'flrtu');
    }
    for (let j = 0; j < 11; j++) {
      const x = a + .29 + .578 * j;
      block(m, f, x - .039, x + .039, ceiling - .035, ceiling, -4.1, -4.02, warm, { glow: 1.27 }, 'fu');
    }
  }
  if (m.fine) {
    for (const [lo, hi] of [[a + .22, u - .78], [u + 1.32, b - .22]]) {
      for (let i = 0; i < 4; i++) {
        const x = lo + (hi - lo) * (i + .5) / 4;
        block(m, f, x - .019, x + .019, 1.24, 3.18, -4.477, -4.401, '#f5d698', glass, 'f');
      }
      block(m, f, lo, hi, 3.153, 3.23, -4.234, -4.192, '#ffdfa7', glass, 'f');
    }
  }
  const r = a + 1.01;
  for (let i = 0; i < 8; i++) {
    const y = h * (i + 1) / 8, z = -i * .32;
    m.slab(f, r, b, -.26, y, z - .32, z, step, 'flt');
    if (m.fine) block(m, f, r, b, y - .054, y - .018, z, z + .018, '#5b5954', steel, 'f');
  }
  m.sheet(f, [[a, 0, 0], [r, 0, 0], [r, h, -2.56], [a, h, -2.56]], step, [0, 1, .3]);
  m.sheet(f, [[r, 0, 0], [r, h, -2.56], [r, 0, -2.56]], step, [1, 0, 0]);
  block(m, f, a, b, ceiling, 6.3, 0, .1, '#444950', { rough: .27, metal: .43 }, 'flrtu');
  block(m, f, a, b, ceiling - .085, ceiling + .025, .1, .37, '#1a1c24', steel, 'flrtu');
  wordmark(m, f, 'HOTEL PRESIDENT', u, 4.835, .11, .28, '#f2deaf', {
    stretch: 1.402, serif: true, spacing: .245, thick: .179, depth: .12, far: 0, edge: '#26252c',
  });
  if (!m.fine) return;
  block(m, f, a + .39, b - .39, 4.725, 4.801, .1, .27, '#191b20', steel, 'flrtu');
  for (let i = 0; i < 12; i++) {
    const z = -i * .21, y = -h * z / 2.56;
    m.sheet(f, [[a, y + .015, z], [r, y + .015, z], [r, y + .041, z - .058], [a, y + .041, z - .058]],
      black, [0, 1, .3]);
  }
  const right = b - .6;
  block(m, f, right - .44, right + .44, -.16, 1.14, -.26, .08, '#232225', steel, 'flrt');
  wordmark(m, f, 'HOTEL PRESIDENT', right, .78, .083, .063, '#d1be9a',
    { stretch: .94, thick: .14, depth: .017 });
  wordmark(m, f, 'PH', right, .906, .083, .15, '#c0a469', { thick: .21, depth: .017 });
  for (const x of [right - .419, right, right + .419]) {
    block(m, f, x - .014, x + .014, 1.14, 1.34, .05, .08, '#c4c2b9', steel, 'flr');
  }
  block(m, f, right - .44, right + .44, 1.34, 1.371, .05, .08, '#b5b5ad', steel, 'flrtu');
  m.parts.bar(xyz(a + .16, .86, -.13), xyz(a + .16, h + .82, -2.65), .044, brass, steel);
  for (const t of [.15, .8]) {
    const y = .86 + (h - .04) * t, z = -.13 - 2.52 * t;
    m.parts.bar(xyz(a, y, z), xyz(a + .16, y, z), .033, brass, steel);
  }
  // 조명 안쪽에 붙은 얇은 원판과 전구는 밑면만 보인다.
  const lens = (x, y, z, radius, count, color, glow) => {
    const at = i => xyz(x + Math.cos(2 * Math.PI * i / count) * radius, y,
      z + Math.sin(2 * Math.PI * i / count) * radius);
    const points = [];
    for (let i = 1; i < count - 1; i++) points.push(...at(0), ...at(i), ...at(i + 1));
    m.parts.flat(points, color, { glow, rough: .43 });
  };
  for (const [x, z, radius] of [[a + 1.17, -1.1, .64], [u, -1.1, .86], [b - 1.17, -1.1, .91],
    [a + 1.35, -3.26, .54], [b - 1.35, -3.26, .55]]) {
    const y = ceiling - .072;
    m.parts.bar(xyz(x, y, z), xyz(x, ceiling, z), radius, '#c8bda6', { sides: 16, glow: .27 });
    lens(x, y - .01, z, radius * .923, 16, '#b5a79d', .39);
    const n = radius > .88 ? 6 : radius > .8 ? 4 : 1;
    for (let j = 0; j < n; j++) {
      const a = 2 * Math.PI * j / n, arm = n === 1 ? 0 : radius * .51;
      lens(x + Math.sin(a) * arm, y - .021, z + Math.cos(a) * arm, .076, 10, warm, 1.42);
    }
  }
  for (const x of [a + .71, b - .71]) {
    block(m, f, x - .21, x + .21, h, ceiling, -4.5, -4.22, '#b49169', steel, 'flr');
    block(m, f, x - .103, x + .103, 3.5, 3.97, -4.22, -4.08, warm, { glow: 1.75 }, 'flrtu');
  }
}

// 곡선의 일곱 구간과 보행자가 보는 일곱 칸의 경계가 다르다.
function shops(m, f, i, a, b, stone, black) {
  const u = (a + b) / 2, high = i ? 6.02 : 6.3;
  reveal(m, f, a, b, high, 8, -.62, 0, black);
  const panes = [9, 12, 10, 10, 10, 10, 7][i];
  glazed(m, f, a, b, high, 8, { cols: panes, rows: 1, plane: -.62, finColor: '#b9b7ab',
    frame: '#6e6c68', line: .05, spandrel: 0 });
  if (m.fine) for (let j = 1; j < panes; j++) {
    const x = a + (b - a) * j / panes;
    block(m, f, x - .046, x + .046, high, 8, -.62, -.165, '#bebdb7', steel, 'flru');
    block(m, f, x - .046, x + .046, high - .13, high + .055, -.165, .125, '#bcbab4', steel, 'flrtu');
  }
  if (!i) {
    entrance(m, f, a, b, black);
    return;
  }
  reveal(m, f, a, b, 0, 3.95, -.82, 0, black);
  shopfront(m, f, a, b, 0, 3.95, { plane: -.82, seed: i * 7, bay: 1.48 });
  plain(m, f, a, b, 3.95, high, stone);
  const face = ['#000000', '#6a7880', '#1f426b', '#abbab9', '#b7c1c3', '#b5bdbb', '#813f3b'][i];
  block(m, f, a, b, 4.56, 5.42, 0, .055, face, steel, 'flrtu');
  if (!m.fine) return;
  if (i === 2) {
    wordmark(m, f, '신한은행', u - 1.42, 4.775, .056, .43, '#e2e1d7', { thick: .117, depth: .024 });
    wordmark(m, f, 'Shinhan Bank', u + 1.12, 4.81, .056, .3, '#e3e0de', { stretch: .91, depth: .025 });
  }
  if (i === 4) {
    wordmark(m, f, 'JAPAN AIRLINES', u + .38, 4.795, .056, .41, '#23272c',
      { stretch: 1.04, thick: .168, depth: .023, finish: { rough: .46 } });
    const xyz = z => m.place(m.on(f, u - 2.8, 4.99, z));
    m.parts.bar(xyz(.055), xyz(.086), .319, '#9c2d30', { sides: 12 });
  }
}

function street(m, stone) {
  const black = m.finish('metal-cassette', '#393d43', .19, .27);
  const along = (edge, x) => {
    const f = sides(lobby)[edge];
    return [f.ox + f.tx * x, f.oz + f.tz * x];
  };
  const cuts = [lobby[0], along(0, 7.4), lobby[1], lobby[3], lobby[5], along(6, 4.45), along(6, 12.18), lobby[7]];
  const arc = [null, null, lobby[2], lobby[4], lobby[6]];
  for (let i = 0; i < 7; i++) {
    const f = wall(cuts[i], cuts[i + 1]);
    const a = i ? .42 : .49, b = f.L - (i ? .42 : .49);
    if (arc[i]) soffit(m, [cuts[i], arc[i], cuts[i + 1]], 8, stone);
    plain(m, f, 0, a, -1.1, 8, black);
    plain(m, f, b, f.L, -1.1, 8, black);
    plain(m, f, a, b, -1.1, i ? 0 : -.26, black);
    shops(m, f, i, a, b, stone, black);
  }
  for (const f of sides(lobby).slice(7)) {
    plain(m, f, 0, f.L, -1.1, podium, stone);
    joints(m, f, 0, podium, 6, Math.round(f.L / 3), '#aaa69b');
  }
}

export function presidentHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#e2dfd6');
  soffit(m, upper, podium + .06, stone);
  const grey = m.finish('metal-cassette', '#626776', .23, .32);
  const [north, side, ...back] = sides(upper);
  street(m, stone);
  m.floor(lobby, podium, m.finish('concrete', '#909185'));
  facade(m, stone);
  plaza(m, north, stone, grey);
  west(m, side, stone, grey);
  for (const f of back) {
    plain(m, f, 0, f.L, podium, 90, stone);
    if (!m.fine) continue;
    joints(m, f, podium, podium + 22 * 2.98, 22, Math.round(f.L / 3), '#9a9d97');
    block(m, f, .09, f.L - .09, 89.7, 90, 0, .087, '#a09f99', steel, 'flrtu');
  }
  plant(m, stone);
  return m.build('프레지던트 호텔');
}
