// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 월드컵북로의 긴 돌벽과 뒤쪽 수영장, 주차장 유리 지붕은 한 건물이다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, grid, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, drum, joints, planter, pool, reveal, roof, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const plan = [[0, 0], [45.1, 0], [45.2, -12], [47.95, -11.9], [47.85, -15.15],
  [52.15, -15.3], [52.15, -27.5], [16.7, -28.2], [16.15, -16.65], [.55, -16.5]];
const high = [[0, 0], [45.1, 0], [45.23, -12.79], [.35, -12.79]];
const rear = [[.55, -12.79], [45.2, -12.79], [45.2, -12], [47.95, -11.9], ...plan.slice(4)];
// 주차장 지붕은 뒷벽에 맞닿는다. 두 지붕이 겹치는 안쪽 변은 바닥 외곽선에서 뺀다.
const cover = [[13.39, -26.74], [16.63, -26.74], [16.7, -28.2], [42.16, -27.697], [42.14, -33.74], [13.23, -33.96]];
export const footprint = [[...plan.slice(0, 7), cover[3], cover[4], cover[5], cover[0], cover[1], ...plan.slice(8)]];

const foot = .42, rooms = 21.11, lower = 17.57, crest = 58.76;
const white = '#f3f2ea', glass = ['#41505d', '#485969', '#536676', '#475563'];
const frame = '#b5aea2', bronze = '#705943', black = '#27292b';
const warm = { metal: .18, rough: .46, glow: -1.17 };
const lamp = { metal: .25, rough: .29, glow: -1.42 };
const gold = { metal: .54, rough: .334, glow: .25 };

function pane(m, f, a, b, y, top, rows, cols, mat, tones, depth = .36, color = black, line = .094) {
  if (m.fine) reveal(m, f, a, b, y, top, -depth, 0, mat);
  glazed(m, f, a, b, y, top, {
    rows, cols, spandrel: 0, line, plane: m.fine ? -depth : 0, seed: 21 + a + y,
    tones, frame: color, room: 2, finish: { rough: .17, metal: .36, glow: -.6 },
  });
}

function roomWall(m, f, dark) {
  const width = f.L / 11;
  for (let i = 0; i < 11; i++) {
    const a = i * width, b = a + width;
    grid(m, f, a, b, 22.12, 54.46, {
      rows: 10, cols: 1, w: i === 0 ? 2.21 : i === 10 ? 1.53 : 2.48,
      h: 1.38, storey: 3.234, sill: 1.01, depth: .262, bandIn: .011,
      wall: dark, split: 2, line: .09, tones: glass, frame, seed: i + 221,
    });
  }
  plain(m, f, 0, f.L, rooms, 22.12, dark);
  plain(m, f, 0, f.L, 54.46, crest, dark);
  wordmark(m, f, 'AMANTI', 33.58, 54.89, .012, 1.74, white, {
    spacing: .14, stretch: 1.35, thick: .107, edge: '#3f484f', depth: .206,
  });
  wordmark(m, f, 'SEOUL', 41.77, 54.911, .012, .828, white, { spacing: .137, stretch: 1.119, thick: .116 });
}

function rightSide(m, f, stone, dark) {
  const a = 5.643, b = 6.79;
  const slots = [[6.55, 9.52], [11.89, 14.66], [16.22, 19.86]];
  for (let i = 0; i < 10; i++) {
    const y = 22.78 + i * 3.234;
    slots.push([y, y + 2.07]);
  }
  plain(m, f, 0, a, -.95, crest, stone);
  plain(m, f, b, f.L, -.95, crest, stone);
  let base = -.95;
  for (const [j, [y, top]] of slots.entries()) {
    plain(m, f, a, b, base, y, stone);
    if (m.fine) reveal(m, f, a, b, y, top, -.536, 0, dark);
    const d = m.fine ? -.52 : 0;
    block(m, f, a, b, y, top, d - .044, d, j < 3 ? '#333c42' : '#738899', { metal: .22, rough: .14, glow: j < 3 ? -.14 : -.79 }, 'f');
    base = top;
  }
  plain(m, f, a, b, base, crest, stone);
  wordmark(m, f, 'AMANTI', 3.87, 56.718, .012, 1.08, white, { spacing: .132, stretch: 1.129, thick: .127 });
  wordmark(m, f, 'HOTEL SEOUL', 3.87, 55.842, .012, .536, white, { spacing: .125, thick: .124 });
}

// 수영장 위의 창 여섯 칸은 벽 안쪽에 있다. 왼쪽 환기창은 얇은 세로판 두 개로 감싼다.
function backWall(m, f, stone) {
  const a = 13.127, b = 37.05, head = 54.66, d = -1.061;
  const u = 8.417;
  plain(m, f, 0, a, lower, crest, stone);
  plain(m, f, b, f.L, lower, crest, stone);
  for (let j = 0; j < 7; j++) {
    const y = 35.41 + j * 3.47;
    if (m.fine) {
      for (const x of [u - 1.36, u + 1.27]) m.slab(f, x, x + .09, y - .814, y + 1.047, 0, .652, stone, 'flrtu');
      m.slab(f, u - 1.27, u + 1.27, y - .835, y - .717, 0, .65, stone, 'ftu');
    }
    glazed(m, f, u - 1.27, u + 1.27, y - .706, y + .668, {
      cols: 2, rows: 1, plane: .041, line: .146, spandrel: 0, tones: ['#303139', '#343840'], frame,
    });
  }
  // 14층 위 가로로 트인 틀은 통유리로 막지 않는다.
  reveal(m, f, a, b, lower, head, d, 0, stone);
  plain(m, f, a, b, lower, 35.14, stone, d);
  grid(m, f, a, b, 35.14, head, {
    rows: 6, cols: 6, wall: stone, plane: d, w: 2.41, h: 1.41, storey: 3.254, sill: .99,
    bandIn: .024, split: 1, tones: ['#59778b', '#557384', '#486072'], seed: 8127, frame, line: .073,
  });
  m.slab(f, a, b, head, 55.84, d, 0, stone, 'ft');
  const reverse = wall(high[3], high[2]);
  for (const [y, top] of [[head, 55.84], [57.32, crest]]) {
    plain(m, reverse, reverse.L - b, reverse.L - a, y, top, stone, -d);
  }
  m.slab(f, a, b, 57.32, crest, d, 0, stone, 'fu');
  reveal(m, f, a, b, 55.84, 57.32, d, 0, stone, 'lr');
}

// 출입문 밖으로 한 단씩 나오는 석재 문설주와 인방. 넓은 문 왼쪽이 회전문이다.
function entry(m, f, stone) {
  const mid = 37.313;
  const metal = m.finish('metal-cassette', '#706b70');
  const layers = [
    [7.733, 5.36, 5.656, 4.502, 1.26],
    [5.656, 4.502, 5.34, 4.205, 1.029],
    [5.34, 4.205, 5.03, 3.94, .775],
    [5.03, 3.94, 4.79, 3.693, .515],
    [4.79, 3.693, 3.61, 3.45, .25],
    [3.61, 3.45, 3.217, 3.35, .108],
  ];
  for (const [d, top, i, y, depth] of layers) {
    if (m.fine && d > 3.61) block(m, f, mid - i, mid + i, y - .058, y, depth - .042, depth + .01, '#514e58', steel, 'fu');
    m.slab(f, mid - d, mid - i, foot, y, -.015, depth, stone, d === 7.733 ? 'flr' : 'fr');
    m.slab(f, mid + i, mid + d, foot, y, -.015, depth, stone, d === 7.733 ? 'flr' : 'fl');
    m.slab(f, mid - d, mid + d, y, top, -.015, depth, stone, d === 7.733 ? 'flrtu' : 'fu');
  }
  wordmark(m, f, 'AMANTI HOTEL SEOUL', mid, 4.945, 1.271, .238, '#fffdf5', {
    spacing: .254, stretch: .982, thick: .146, depth: .121, edge: '#635b58', finish: gold,
  });
  const lobby = ['#263039', '#1b202a', '#262c37'], trim = '#554f53';
  glazed(m, f, mid - 3.217, mid + 3.217, foot, 3.35, {
    cols: 6, rows: 1, spandrel: 0, line: .071, tones: lobby, frame: trim, plane: -.012,
    finish: { rough: .13, metal: .28, glow: -.77 },
  });
  drum(m, f, mid - 1.553, foot, .209, 1.087, 2.681, { color: '#6a6468', glass: '#202125', crown: .375 });
  doors(m, f, mid + 1.79, foot, .03, 1.72, 2.325, {
    frame: '#4d4648', trim, glass: lobby, lip: .158, handles: true,
  });
  m.slab(f, mid - .193, mid + 2.76, 2.745, 3.08, .012, .143, metal, 'flrtu');
  if (!m.fine) return;
  for (const x of [-3.082, -2.782, -.19, 1, 2.739, 3.017]) {
    block(m, f, mid + x - .045, mid + x + .045, foot, 3.321, .005, .156, trim, steel, 'flr');
  }
  for (let i = -3; i <= 3; i++) {
    const x = mid + i * 2.25;
    block(m, f, x - .013, x + .013, 4.525, 5.348, 1.26, 1.268, '#b1aeb1', steel, 'f');
  }
  pot(m, mid - 4.202, false);
  pot(m, mid + 4.241, true);
}

// 현관 왼쪽에는 키 작은 상록수, 오른쪽에는 가지 끝이 붉은 나무가 놓인다.
function pot(m, x, red) {
  const point = (a, y, z) => m.place([x + a, foot + y, .918 + z]);
  const bar = (a, b, r, color, end = r) => m.parts.bar(point(...a), point(...b), r, color, { end, rough: .81, sides: r < .03 ? 4 : 10 });
  const radius = red ? .411 : .346, bowl = red ? '#c1b6a6' : '#826b55';
  bar([0, 0, 0], [0, .792, 0], radius * .62, bowl, radius);
  bar([0, .792, 0], [0, .839, 0], radius + .016, bowl);
  bar([0, .837, 0], [0, .856, 0], radius - .05, '#484132');
  bar([0, .85, 0], [.025, red ? 2.96 : 2.17, 0], .044, '#685041', .017);
  const colors = red ? ['#8b4541', '#ad564f', '#b87464', '#92393e'] :
    ['#505e34', '#667443', '#7b8447', '#47532a'];
  const leaves = colors.map(() => []);
  for (let i = 0; i < 43; i++) {
    const a = 2.4 * i, t = (i + .5) / 43;
    const y = red ? 2.374 + .984 * t : .948 + 1.504 * t;
    const r = red ? .574 * Math.sin(t * 2.66 + .16) : .257 * (1 - .76 * t);
    const dx = r * Math.cos(a), dz = r * Math.sin(a);
    const u = (red ? .13 : .087) + Math.sin(i * 2.7) * .031;
    bar([.016, red ? 1.671 + t * .98 : Math.min(2.12, y - .103), 0], [dx, y, dz], .018, '#72574b', .008);
    const ring = Array.from({ length: 5 }, (_, j) => point(dx + u * Math.cos(a + j * Math.PI / 2), y,
      dz + u * Math.sin(a + j * Math.PI / 2)));
    const row = leaves[i % 4];
    for (let j = 0; j < 4; j++) {
      row.push(...ring[j], ...point(dx, y + u, dz), ...ring[j + 1]);
      row.push(...ring[j + 1], ...point(dx, y - u * .87, dz), ...ring[j]);
    }
  }
  leaves.forEach((v, i) => m.parts.flat(v, colors[i], { rough: .87 }));
}

function lowWall(m, f, stone) {
  plain(m, f, 0, f.L, -.95, foot, stone);
  let x = 0;
  for (let j = 0; j < 10; j++) {
    const a = j === 9 ? 25.38 : 1.018 + j * 2.681, b = j === 9 ? 29.42 : a + 1.428;
    const bright = ['#8da3b1', '#8197a8', '#899eac'];
    plain(m, f, x, a, foot, 9.58, stone);
    pane(m, f, a, b, foot, 9.58, 3, j === 9 ? 3 : 1, stone, j === 9 ? bright : glass, .538);
    if (m.fine && j < 9) {
      // 상가의 창 위 갈색 판은 유리 앞으로 나온다.
      block(m, f, a - .012, b + .012, 3.413, 5.486, -.51, .168, '#73564a', steel, 'flrtu');
      if (j === 6) wordmark(m, f, 'BUFFET', (a + b) / 2, 3.74, .183, .092, white, {
        spacing: .223, stretch: 1.214, thick: .131, depth: .033, finish: steel,
      });
      block(m, f, a + .069, b - .069, 7.07, 7.426, -.511, -.324, '#39383d', steel, 'ftu');
      block(m, f, b + .515, b + .646, 2.51, 2.987, 0, .179, '#483d36', steel, 'flrtu');
    }
    x = b;
  }
  plain(m, f, x, 29.58, foot, 9.58, stone);
  plain(m, f, 45.046, f.L, foot, 9.58, stone);
  plain(m, f, 29.58, 45.046, 4.04, 9.58, stone);
  entry(m, f, stone);
  plain(m, f, 0, f.L, 9.58, 11.88, stone);
  grid(m, f, 0, f.L, 11.88, 15.84, { rows: 1, cols: 16, w: 1.48, h: 2.36,
    storey: 3.96, sill: .092, wall: stone, split: 2, bar: 1.68, line: .085,
    tones: ['#886d45', '#435669', '#69818d'], frame: black, seed: 348 });
  x = 0;
  for (const [a, b, count] of [[.85, 7.73, 8], [9.08, 15.76, 8], [17.07, 23.76, 7],
    [25.18, 32.05, 8], [33.65, 43.85, 12]]) {
    plain(m, f, x, a, 15.84, 19.839, stone);
    pane(m, f, a, b, 15.84, 19.839, 2, count, stone, glass, .276);
    x = b;
  }
  plain(m, f, x, f.L, 15.84, 19.839, stone);
  plain(m, f, 0, f.L, 19.839, rooms, stone);
  joints(m, f, 9.58, 11.88, 7, 1, '#928978', { line: .042 });
  const rib = wall([29.58, 0], [45.046, 0]);
  joints(m, rib, 5.367, 9.58, 13, 1, '#948a7d', { line: .036 });
}

function arrival(m, stone) {
  const pale = m.finish('stone-large', '#aca292');
  const pitch = 44.91 / 16;
  for (let i = 0; i < 16; i++) {
    const a = .117 + i * pitch, b = a + pitch;
    const start = x => foot - .067 - x * .00515;
    for (const [z, w, t] of [[0, 1.52, 0], [1.52, 4.08, 1]]) {
      const y0 = t ? start(a) : foot, y1 = t ? start(b) : foot;
      m.poly([[a, foot, z], [b, foot, z], [b, y1, w], [a, y0, w]], i % 2 ? pale : stone, [0, 1, 0]);
      for (const x of i === 0 ? [a] : i === 15 ? [b] : []) {
        m.poly([[x, foot, z], [x, t ? start(x) : foot, w], [x, -.68, w], [x, -.68, z]], stone, [i === 0 ? -1 : 1, 0, 0]);
      }
    }
    m.sheet(front, [[a, -.68, 4.08], [b, -.68, 4.08], [b, start(b), 4.08], [a, start(a), 4.08]], stone);
    if (!m.fine) continue;
    const mid = a + .5 * pitch;
    block(m, front, mid - .109, mid + .109, .167, .457, 2.235, 2.47, '#564a43', steel, 'flr');
    block(m, front, mid - .104, mid + .104, .411, .48, 2.229, 2.477, '#efece7', lamp, 'ft');
  }
  if (m.fine) for (const x of [1.4, 7.56, 13.82, 20.9, 27.27]) {
    crate(m, x - .56, x + .56, -.56, .498, 2.59, 3.73, '#83796d', steel, '#54503a');
    planter(m, x, .498, 3.16, 4.61, .93, 11 + x);
  }
}

// 낮은 동 뒤의 지하 주차장. 지붕 오른쪽 끝에서 보면 OUT P IN이 한 줄로 읽힌다.
function garage(m, stone) {
  const frame = m.finish('metal-cassette', '#3e4649');
  const walls = sides(cover), y = 4.39;
  for (const [i, g] of walls.entries()) {
    if (i === 2 || i === 1) continue;
    const isDoor = i === 3;
    const cols = isDoor ? 4 : Math.ceil(g.L / 1.52);
    glazed(m, g, 0, g.L, 3.12, y, {
      rows: 1, cols, line: .11, spandrel: 0, frame: '#31383b',
      tones: ['#323d40', '#3c4040', '#4a5554'], seed: i,
    });
    m.slab(g, 0, g.L, 2.676, 3.12, -.17, 0, frame, 'f');
    if (!isDoor) plain(m, g, 0, g.L, -.91, 2.676, stone);
    else {
      // 출입구를 양 끝 문설주 사이에서만 안으로 들인다. 뒤에 꺾이는 외벽까지 침범하지 않는다.
      plain(m, g, .16, g.L - .16, -.91, 2.676, frame, -3);
      reveal(m, g, .16, g.L - .16, -.91, 2.676, -3, 0, stone, 'lrt');
      for (const x of [0, g.L / 2, g.L - .16]) m.slab(g, x, x + .16, -.91, 2.676, -.32, 0, frame, x === g.L / 2 ? 'flr' : 'f');
      wordmark(m, g, 'OUT', .997, 3.24, .012, .272, white, { thick: .15 });
      wordmark(m, g, 'P', 2.881, 3.246, .012, .49, white, { thick: .173 });
      wordmark(m, g, 'IN', 4.62, 3.267, .012, .281, white, { thick: .161 });
    }
    if (m.fine) for (let j = 0; j < cols; j++) {
      const x = j * g.L / cols;
      m.slab(g, x, x + .082, 3.12, y, 0, .096, frame, 'flr');
    }
  }
  surface(m, cover, y, frame);
  if (m.fine) {
    for (let i = 0; i < 19; i++) for (let j = 0; j < 4; j++) {
      const x = 13.424 + i * 1.5, z = -33.653 + j * 1.323;
      deck(m, front, x, x + 1.405, y + .059, z, z + 1.223, (i + j) % 3 ? '#334647' : '#374a4b');
    }
  }
}

function parking(m, f, stone) {
  // 나란히 서는 반금속 글자와 길이가 다른 세로 막대 일곱 개.
  const bronze = '#af7848', u = 3.41;
  plain(m, f, 0, f.L, 3.614, lower, stone);
  plain(m, f, 0, .344, -.85, 3.614, stone);
  plain(m, f, 9.973, f.L, -.85, 3.614, stone);
  const dark = m.finish('concrete', '#343232');
  reveal(m, f, .344, 9.973, -.85, 3.614, -4.11, 0, dark, 'lrt');
  plain(m, f, .344, 9.973, -.85, 3.614, dark, -4.11);
  wordmark(m, f, 'AMANTI', u, 6.072, .012, .589, bronze, {
    spacing: .16, thick: .11, depth: .11, stretch: 1.409, finish: gold,
  });
  wordmark(m, f, 'HOTEL SEOUL', u, 5.393, .012, .303, bronze, {
    spacing: .172, thick: .14, depth: .094, stretch: 1.159, finish: gold,
  });
  if (m.fine) {
    for (let i = -3; i <= 3; i++) {
      const x = u + i * .153;
      block(m, f, x - .051, x + .051, 6.78, 7.628 - Math.abs(i) * .156, .004, .137, bronze, gold, 'flrtu');
    }
    joints(m, f, 3.614, lower, 27, 27, '#8e8476', { line: .02 });
    for (const x of [2.98, 7.25]) block(m, f, x, x + .404, 3.568, 3.626, -1.85, -1.42, '#eeede9', warm, 'fu');
  }
}

function terraces(m, stone) {
  const y = 57.55;
  roof(m, high, y, 58.76, stone, m.finish('concrete', '#568173'));
  for (const x of [1.2, 35.9]) coolers(m, x, x + 6.6, -8.85, -1.35, y, 1.55, 2);
  crate(m, 8.8, 33.35, y, y + 1.7, -9.5, -1.5, '#a7a79e');
  for (let i = 0; i < 3; i++) {
    const x = 9.2 + i * 8.05;
    deck(m, front, x, x + 7.4, y + 1.78, -8.85, -2.1, '#37463f');
  }
  // 등급 사진에서 정면 오른쪽으로 길이가 비슷한 설비 두 개가 지붕보다 높이 솟아 보인다.
  for (const x of [31, 38.33]) {
    crate(m, x, x + 5.36, y, 61.39, -1.45, -.76, '#666c70', steel, '#939693');
    if (m.fine) {
      for (let j = 0; j < 12; j++) {
        const h = 58.9 + j * .192;
        block(m, front, x + .133, x + 5.227, h, h + .087, -.764, -.638, '#4e565e', steel, 'ft');
      }
    }
  }
  roof(m, rear, 16.49, lower, stone, m.finish('wood', '#bcaa8c'));
  pool(m, 18.62, 33.38, -24.18, -16.42, 16.52, '#68a3b8', '#c5bda9');
  if (m.fine) for (const x of [43.7, 47.65]) crate(m, x, x + 3.6, 16.502, 17.82, -26.8, -24.1, '#5d5c55');
}

function terraceWalls(m, stone) {
  const row = sides(rear);
  for (const [j, f] of row.entries()) {
    if (!j) continue;
    if (j === 6) {
      parking(m, f, stone);
    } else if (j === 4) {
      // 큰길 옆으로 들어가면 수영장 아래에 작은 유리문이 보인다.
      plain(m, f, 0, f.L, 3.23, lower, stone);
      plain(m, f, 0, 1.563, -.85, 3.23, stone);
      plain(m, f, 3.98, f.L, -.85, 3.23, stone);
      plain(m, f, 1.563, 3.98, -.85, .21, stone);
      pane(m, f, 1.563, 3.98, .21, 3.23, 1, 2, stone, ['#748b96', '#657b88']);
    } else plain(m, f, 0, f.L, -.85, lower, stone);
  }
}

export function amantiSeoul(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c3bcb6', .22, .251);
  const dark = m.finish('stone-large', '#595456', .223, .23);
  const [f, right, back, left] = sides(high);
  roomWall(m, f, dark);
  rightSide(m, right, stone, dark);
  backWall(m, back, stone);
  plain(m, left, 0, left.L, -.95, crest, stone);
  lowWall(m, f, m.finish('stone-large', '#d9d8de', .14, .145));
  arrival(m, stone);
  terraceWalls(m, stone);
  terraces(m, stone);
  garage(m, stone);
  return m.build('아만티 호텔 서울');
}
