// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 영동대로의 굽은 객실동. 안과 밖의 반지름을 따로 재어 중심에서 뻗은 선으로 두 벽을 잇는다.
import { PanelMason } from './parts-hotel4-metal.js';
import { arc, block, glazed, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, plinth, rect, roof, soffit, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const podium = [[5.7, -17.2], [10.15, -13.45], [16.15, -10.75], [30.8, -7.95], [30.15, -4.55],
  [34.75, -3.85], [38.25, -4.6], [40.7, -6.2], [42.9, -9.3], [43.6, -12.8], [45.3, -12.8], [45.3, -11.1],
  [42, -3.1], [45.55, -1.55], [53.7, -.15], [75.4, -.15], [75.2, -27.85], [49.4, -27.8], [44.75, -29.1],
  [39.75, -32.2], [37.5, -34.65], [34.95, -39.1], [35.55, -40.85], [31, -47.7], [29.25, -47.8],
  [19.5, -56.95], [12.45, -60.95], [10.7, -59.85], [1.55, -40], [.1, -34.55], [.4, -27.6], [2.25, -22.25]];
const top = 53.964, low = 15.422, hall = 6.373, sill = 11.124, crown = 54.193;
const wing = [[42, -3.1], [65.23, 1.547], [75.4, -.15], [74.853, -18.87], [47.65, -18.87], [43.76, -12.83]];
const bay = [[26.873, -9.675], [31.06, -8.998], [35.013, -8.516], [37.91, -7.76],
  [40.37, -8.32], [40.787, -12.321]];
const curve = n => [...arc(-10, -15.3, 51, 3.349, -62.1, n), ...arc(-10, -15.3, 37.3, -62.1, 8.17, n).slice(0, n), ...bay];
const entry = n => arc(21.931, -31.945, 21.947, 201.61, 105.296, n);
export const footprint = [podium];

const silver = '#979b9f', black = '#1b2131', gold = '#b39150', light = '#fff9d7';
const blue = ['#0e4072', '#133d70', '#113c71', '#103e73', '#11426f', '#103e6e'];
const evening = ['#50627b', '#405574', '#566581', '#425675', '#4c5b71'];
const night = ['#2c3348', '#232b39', '#313b4b', '#293040'];
const brass = { rough: .26, metal: .51 }, lamps = { rough: .35, glow: 1.36, metal: .19 };
const sky = { rough: .276, glow: -.33, metal: .38 };

// 사진에서 보이는 두 높이의 곡선을 같은 중심에서 펼친다.
function covers(m, y) {
  const length = m.fine ? 14 : 5;
  const outer = (r, a, b) => arc(-10, -15.3, r, a, b, length);
  const brown = m.finish('metal-cassette', '#665b51'), paving = m.finish('concrete', '#b09d8a');
  plinth(m, [...outer(49.42, -59.65, -39.02), ...outer(44.93, -39.02, -59.65)], y, y + .43, brown);
  plinth(m, [...outer(37.14, -44.97, 4.36), ...outer(31.03, 4.36, -44.97)], low, low + .125, paving);
  if (!m.fine) return;
  const ash = m.finish('concrete', '#8f8976');
  for (const [x, z, r] of [[11.09, -33.63, 3.18], [16.61, -23.35, 2.68]]) {
    const disk = radius => arc(x, z, radius, 0, 360, 24).slice(0, -1);
    plinth(m, disk(r), low, low + .052, ash);
    plinth(m, disk(r * .65), low + .052, low + .088, paving);
    plinth(m, disk(r * .29), low + .088, low + .122, ash);
  }
  for (const [a, b, x, z] of [[32.5, 35.67, -33.5, -30.4], [35.54, 37.1, -26.1, -19.99],
    [12.91, 15.49, -51.31, -48.64], [37.074, 38.81, -18.58, -15.7]]) {
    plinth(m, rect(a, b, x, z), y, y + .68, ash, m.finish('metal-cassette', silver));
  }
}

function skyline(m, curved, stone) {
  const y = 52.881;
  covers(m, y);
  roof(m, curved, y, top, stone, m.finish('concrete', '#528273'));
  roof(m, wing, 53.258, crown, stone, m.finish('concrete', '#b8b9b0'));
  coolers(m, 57.8, 71.752, -17.2, -11.85, 53.258, 1.09, 5);
  coolers(m, 31.1, 35.55, -24, -13.95, y, 2.65, 4);
  if (m.fine) {
    plinth(m, rect(27.009, 34.877, -28.711, -25.198), y, y + 1.354, stone);
    plinth(m, rect(47.674, 54.147, -17.046, -9.155), 53.258, 56.1, stone);
  }
  for (const [x, z] of [[28.2, -35.9], [25.95, -33.6], [30.75, -33.7], [28.2, -31.75]]) {
    m.parts.bar(m.place([x, y - .08, z]), m.place([x, y + 2.1, z]), 1.25, '#d0d0bf', { sides: m.fine ? 14 : 6 });
  }
}

// 곡면 한 조각의 유리와 허리띠. 멀리서는 같은 층의 유리를 이어서 그린다.
function ribbon(m, f, end, stone, cols, palette, corner) {
  const bands = [];
  for (let j = 0; j < 9; j++) {
    const y = 14.239 + 2.991 * j;
    bands.push([y, y + 1.544, palette]);
  }
  bands.push([41.406, 44.112, palette], [46.157, 48.596, night], [50.348, 51.124, night]);
  const start = m.fine ? 0 : 1;
  let floor = low;
  for (let i = start; i < bands.length; i += !m.fine && i < 8 ? 2 : 1) {
    const [a, b, tones] = bands[i], topEdge = !m.fine && i < 8 ? b + .883 : b;
    const bottom = Math.max(floor, a);
    if (bottom > floor + .004) plain(m, f, 0, end, floor, bottom, stone);
    glazed(m, f, 0, end, bottom, topEdge, { rows: 1, cols, tones, spandrel: 0, frame: '#747987',
      line: .037, finish: sky, seed: f.ox + i * 4, plane: -.047 });
    if (m.fine) {
      block(m, f, 0, corner ? end - .063 : end, topEdge - .038, topEdge, -.054, .016, '#818492', steel, 'ft');
      block(m, f, 0, corner ? end - .063 : end, bottom, bottom + .037, -.054, .016, '#696d71', steel, bottom === low ? 'f' : 'fu');
    }
    floor = topEdge;
  }
  plain(m, f, 0, end, floor, top, stone);
}

function title(m, f, side) {
  const arcText = side && m.fine ? {
    fine: true, parts: m.parts, place: p => m.place(p),
    on: (face, u, y, w) => {
      const a = u / 37.3, r = 37.3 - w;
      return [-10 + r * Math.cos(a), y, -15.3 + r * Math.sin(a)];
    },
  } : m;
  const small = (u, y, h, t, z) => wordmark(arcText, f, 'HOTEL', u, y, z, h, light,
    { thick: .144, spacing: .157, stretch: t, depth: .146, edge: '#70624f', finish: lamps });
  const big = (u, y, h, t, z) => wordmark(arcText, f, 'RIVIERA', u, y, z, h, light,
    { spacing: .114, thick: .158, stretch: t, depth: .199, edge: '#675441', finish: lamps });
  if (!side) {
    small(4.459, 56.266, .714, .921, .012);
    big(9.121, 56.213, 1.313, .826, .012);
  } else if (m.fine) {
    small(-10.977, 51.514, .95, 1.123, .082);
    big(-2.773, 51.422, 1.606, 1.119, .087);
  } else {
    for (const [j, u] of [-16, -9, -3, 3].entries()) {
      const [p, q] = arc(-10, -15.3, 37.277, u - 3, u + 3, 1);
      const g = wall(p, q);
      block(m, g, 0, g.L, 51.703, 52.036 + (j ? .247 : 0), -.09, .009, light, lamps, 'f');
    }
  }
}

function guest(m, plan, count, stone) {
  const walls = sides(plan), last = count * 2;
  // 긴 오목면 위로 층마다 48장의 유리판이 휜다.
  for (const [i, f] of walls.entries()) {
    if (i >= count + 1 && i <= last + 1) {
      ribbon(m, f, f.L, stone, i > last ? 5 : 3, blue, i === last);
      if (m.fine) {
        for (const [a, b] of [[44.112, 46.157], [48.596, 50.348], [51.124, top]]) {
          for (const u of [0, f.L / 2]) block(m, f, u, u + .017, a, b, -.03, .011, silver, steel, 'f');
        }
      }
    } else if (i === last + 2) {
      plain(m, f, 0, f.L, low, top, stone);
      for (let j = 0; j < (m.fine ? 11 : 5); j++) {
        const bottom = 14.112 + j * (m.fine ? 3.115 : 6.23);
        glazed(m, f, 2.282, 3.196, bottom, bottom + (m.fine ? 1.525 : 2.318),
          { plane: .026, cols: 2, rows: 1, line: .082, spandrel: 0, tones: evening, frame: black });
      }
    } else if (i === last + 3) {
      glazed(m, f, 0, f.L, low, 48.885, { cols: 4, rows: 14, spandrel: .248, tones: night, frame: black });
      plain(m, f, 0, f.L, 48.885, top, stone);
    } else plain(m, f, 0, f.L, low, top, stone);
  }
  title(m, walls[last], true);
  soffit(m, plan, low - .037, stone);
}

function east(m, stone, shadow) {
  const [f, g, ...others] = sides(wing);
  for (const h of others) plain(m, h, 0, h.L, sill, crown, h === others.at(-1) ? shadow : stone);
  for (const h of [f, g]) {
    const from = h === f ? 3.144 : .758, end = h.L - (h === f ? .535 : 1.78);
    plain(m, h, 0, from, sill, crown, stone);
    plain(m, h, end, h.L, sill, crown, stone);
    let prev = sill;
    for (let j = 0; j < 12; j++) {
      const y = 14.02 + 3.238 * j, high = y + (j < 7 ? 1.389 : 1.704);
      plain(m, h, from, end, prev, y, stone);
      glazed(m, h, from, end, y, high, { cols: h === f ? 25 : 8, rows: 1, spandrel: 0, tones: evening,
        line: .047, frame: '#727275', seed: 710 + j + h.L, finish: sky, room: 4 });
      prev = high;
    }
    plain(m, h, from, end, prev, crown, stone);
    if (m.fine && h === f) {
      for (let j = 0; j < 45; j++) {
        const u = 1.336 + .492 * j;
        block(m, h, u, u + .224, sill + .07, sill + .631, -.04, .023, '#39434f', steel, 'f');
      }
    }
  }
  // 간판 쪽이 높은 옥상. 윗부분은 경사진 두께를 앞뒤로 닫는다.
  const edge = 58.247;
  const section = [[0, edge], [8.224, edge - .036], [19.39, crown]];
  for (const [i, [a, y]] of section.slice(0, -1).entries()) {
    const [b, z] = section[i + 1];
    const front = [[a, crown, 0], ...(i ? [] : [[b, crown, 0]]), [b, z, 0], [a, y, 0]];
    m.sheet(f, front, stone);
    m.sheet(f, front.map(([x, h]) => [x, h, -1.213]), stone, [0, 0, -1]);
    m.sheet(f, [[a, y, 0], [b, z, 0], [b, z, -1.213], [a, y, -1.213]], stone, [0, 1, 0]);
  }
  m.slab(f, 0, f.L, crown, edge, -1.213, 0, stone, 'l');
  glazed(m, f, 3.156, 12.282, crown + .021, 55.918, { cols: 5, rows: 1, spandrel: 0, frame: black, tones: night, plane: .018 });
  title(m, f, false);
  soffit(m, wing, sill, shadow);
}

// 황동 테두리 안의 검은 격자는 두 겹의 마름모를 반 칸씩 어긋나게 놓는다.
function lace(m, f, y0, y1) {
  const ink = '#272724';
  block(m, f, 0, f.L, y0, y1, -.39, -.284, '#6d695d', steel, 'f');
  if (!m.fine) return;
  const pitch = f.L / 4;
  const thread = (a, b, out) => {
    const p = b[0] - a[0], q = b[1] - a[1], s = .018 / Math.hypot(p, q);
    const cut = ([x, y], k) => [x - k * q * s, y + k * p * s, out];
    m.leaf(f, [cut(a, -1), cut(b, -1), cut(b, 1), cut(a, 1)], ink, matt);
  };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const d = (y1 - y0) / 3, x = pitch * (i + .5), y = y0 + d * (j + .5);
    const pts = [[x - pitch * .493, y], [x, y - d * .469], [x + pitch * .493, y], [x, y + d * .469]];
    for (let k = 0; k < 4; k++) thread(pts[k], pts[(k + 1) % 4], -.241 + k * .008);
    thread([x - .109, y], [x + .109, y], -.175);
    thread([x, y - .112], [x, y + .112], -.169);
  }
  block(m, f, -.037, .061, y0, y1, -.316, -.127, ink, steel, 'flr');
}

function vestibule(m, plan, stone) {
  const faces = sides(plan), back = 5.118;
  const close = (p, d) => [21.931 + (p[0] - 21.931) * (1 - d / 21.947), -31.945 + (p[1] + 31.945) * (1 - d / 21.947)];
  const room = plan.map(p => close(p, back));
  const detail = m.fine ? 1 : 0;
  const entryFaces = faces.slice(0, plan.length - 1);
  for (const [i, f] of entryFaces.entries()) {
    const g = wall(room[i], room[i + 1]);
    plain(m, f, 0, f.L, 8.916, low, stone);
    if (detail) for (const h of [10.29, 11.745, 13.118, 14.442]) block(m, f, 0, f.L, h, h + .026, 0, .014, '#6f6c68', steel, 'f');
    if (detail) block(m, f, 0, .02, 8.917, low, 0, .023, '#615e57', steel, 'f');
    if (i === 0 || i > entryFaces.length - 3) {
      plain(m, f, 0, f.L, -1.97, 8.916, stone);
      continue;
    }
    lace(m, f, hall + .336, 8.548);
    const left = plan[i], right = plan[i + 1];
    const ledge = [left, right, close(right, .463), close(left, .463)];
    surface(m, ledge, hall + .336, stone);
    soffit(m, ledge, 8.546, stone);
    m.slab(f, 0, f.L, 8.546, 8.916, -.497, .028, m.finish('metal-cassette', gold), 'f');
    block(m, f, 0, f.L, hall, hall + .336, -.452, .036, gold, brass, 'f');
    const underside = [right, left, room[i], room[i + 1]];
    soffit(m, underside, hall + .018, stone);
    plain(m, g, 0, g.L, -2.06, -.799, stone);
    const glass = ['#44494b', '#424a4e', '#434c53', '#42474e'];
    glazed(m, g, 0, g.L, -.796, 2.455, { rows: 2, cols: 2, line: .098, spandrel: 0, tones: glass, frame: black, finish: { ...sky, glow: -.67 } });
    glazed(m, g, 0, g.L, 2.455, hall, { rows: 2, cols: 2, line: .092, spandrel: 0, tones: evening, frame: black });
    block(m, g, 0, g.L, 2.73, 3.235, .009, .193, '#282725', brass, 'ftu');
    if (i === 1 || i === entryFaces.length - 3) {
      const along = wall(i === 1 ? left : room[i + 1], i === 1 ? room[i] : right);
      plain(m, along, 0, along.L, -1.939, hall, stone);
    }
    if (i === Math.round(entryFaces.length * .384) || i === Math.round(entryFaces.length * .476)) {
      doors(m, g, g.L * .5, -.781, .014, g.L - .05, 2.935, { trim: gold, frame: '#85643e', handles: true });
    }
  }
  const at = (deg, y, r) => {
    const a = deg * Math.PI / 180;
    return m.place([21.931 + r * Math.cos(a), y, -31.945 + r * Math.sin(a)]);
  };
  for (const [deg, r] of [[196.1, 20.77], [178.48, 17.021], [162.3, 20.774], [144.352, 20.965], [125.31, 20.833], [113.94, 20.621]]) {
    const bar = (y, high, radius, color) => m.parts.bar(at(deg, y, r), at(deg, high, r), radius,
      color, { ...brass, sides: m.fine ? 16 : 5 });
    bar(-1.984, hall + .012, .421, gold);
    if (m.fine) {
      bar(-1.002, .379, .446, '#272628');
      for (const y of [.382, 1.749, 3.174, 4.628]) bar(y, y + .042, .429, '#604e3f');
    }
  }
  const plaque = wall([6.54, -24.566], [8.954, -20.716]);
  block(m, plaque, .617, 3.586, 2.64, 3.211, -.589, .021, '#443c2e', steel, 'flrtu');
  wordmark(m, plaque, '호텔 리베라', 2.119, 2.777, .039, .278, gold,
    { spacing: .183, thick: .137, depth: .044, stretch: .964, finish: lamps });
}

// 차량 진입로 위의 둥근 천장과 안쪽에 밝은 원판을 둔다.
function dome(m) {
  if (!m.fine) return;
  const at = (radius, a, y) => m.place([3.715 + Math.cos(a) * radius, y, -24.956 + Math.sin(a) * radius]);
  for (const [r, y, h, tone] of [[2.24, hall - .12, hall + .017, '#64503a'], [1.91, hall - .189, hall - .113, '#b29976'],
    [1.644, hall - .204, hall - .186, '#523f2c'], [1.221, hall - .284, hall - .201, '#f2daa1']]) {
    m.parts.bar(at(0, 0, y), at(0, 0, h), r, tone, { ...brass, sides: 28 });
  }
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * .2 * i;
    m.parts.bar(at(1.37, a, hall - .212), at(1.744, a, hall - .211), .052, gold, { ...brass, sides: 5 });
  }
}

function poles(m) {
  if (!m.fine) return;
  const flag = (a, r, y, k) => {
    const q = a * Math.PI / 180, x = 21.931 + r * Math.cos(q), z = -31.945 + r * Math.sin(q);
    const pt = (u, v, d) => m.place([x + u * Math.sin(q) + d * Math.cos(q), y + v, z - u * Math.cos(q) + d * Math.sin(q)]);
    const tall = y > 19;
    m.parts.bar(pt(0, low - y - .032, 0), pt(0, .123, 0), tall ? .05 : .033, '#bbb8b6', { sides: 5, ...steel });
    const point = (i, j) => {
      const v = i / 4, w = Math.sin(v * 4.9 + k);
      return pt(v * (tall ? 1.471 : .843), -.326 * v - (tall ? .854 : .505) * j + .139 * w * v, -.171 * w * v);
    };
    const cloth = [];
    for (let j = 0; j < 4; j++) {
      const p = [point(j, 0), point(j + 1, 0), point(j + 1, 1), point(j, 1)];
      cloth.push(...[0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0].flatMap(i => p[i]));
    }
    const color = tall ? '#ddd7bc' : ['#c7b8a3', '#8e3034', '#3e4f80', '#908468'][k % 4];
    m.parts.flat(cloth, color, matt);
  };
  for (let i = 0; i < 16; i++) flag(200 - 5.91 * i, 21.47, 17.51, i);
  for (let i = 0; i < 3; i++) flag(161 - 7.233 * i, 21.182, 19.435, i + 2);
}

function eastLobby(m, stone, shadow) {
  const [f, end] = sides(wing);
  const first = wall([31.42, -7.631], [42, -3.1]);
  const ash = m.finish('metal-cassette', '#7d7b78');
  for (const g of [first, f, end]) {
    plain(m, g, 0, g.L, 5.68, sill, stone);
    if (m.fine) joints(m, g, 5.68, sill, 4, Math.round(g.L / 1.217), '#73757a', { line: .021 });
    const n = g === f ? 4 : 2;
    for (let j = 0; j < n; j++) {
      const u = (j + .27) * g.L / n;
      m.slab(g, u - .343, u + .343, -1.77, 5.684, -1.482, -.319, ash, 'flr');
      if (m.fine) block(m, g, u - .227, u + .227, .596, 1.357, -.349, -.276, '#ffde99', lamps, 'ft');
    }

    glazed(m, g, 0, g.L, -.496, 5.68, { plane: -5.291, cols: 4 * n, rows: 2, spandrel: .303,
      frame: black, tones: ['#40474f', '#485058', '#414850', '#4c535c'], finish: { ...sky, glow: -.934 } });
    plain(m, g, 0, g.L, -1.934, -.496, stone, -5.291);
  }
  soffit(m, [[31.42, -7.631], ...wing.slice(0, 3), [74.53, -5.39], [65.219, -3.87], [43.498, -8.271], [33.522, -12.54]],
    5.68, shadow);
  const short = wall(wing[2], podium[16]);
  plain(m, short, 0, short.L, -.993, sill, stone);
  m.slab(end, 0, end.L, -.457, 5.68, -5.291, 0, ash, 'r');
  const gap = wall(bay[3], wing[0]);
  glazed(m, gap, 0, gap.L, sill, 52.17, { cols: 6, rows: 13, spandrel: .662, tones: night, frame: black });
  const seam = wall(bay[4], wing[5]);
  plain(m, seam, 0, seam.L, sill, 52.17, ash);
  plain(m, gap, 0, gap.L, 5.677, sill, stone);
  plain(m, seam, 0, seam.L, -.993, sill, ash);
  const plate = [bay[3], wing[0], wing[5], bay[4]];
  surface(m, plate, 52.17, ash);
  soffit(m, plate, sill, ash);
}

function monument(m, stone) {
  // 진입로 섬의 흰 돌 두 쪽과 둘 사이의 빈 곳을 사진에서 보이는 높이까지 연다.
  const base = wall([2.013, -19.604], [3.043, -16.72]);
  m.slab(base, 0, base.L, -1.913, .896, -1.742, .012, stone, 'flrt');
  const pale = m.finish('stone-large', '#dedacb', .056, .129);
  for (const [a, b, c, d, y] of [[.326, 1.593, .443, 1.496, 5.23], [1.874, 2.685, 1.742, 2.483, 4.812]]) {
    const front = [[a, .894, -.249], [b, .894, -.269], [d, y, -.436], [c, y, -.611]];
    const rear = front.map(([x, h, z]) => [x, h, z - .576]);
    m.sheet(base, front, pale);
    m.sheet(base, rear, pale, [0, 0, -1]);
    for (let k = 1; k < 4; k++) {
      const next = (k + 1) % 4;
      m.sheet(base, [front[k], front[next], rear[next], rear[k]], pale, [[0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][k]);
    }
  }
  m.slab(base, 1.106, 2.354, 4.589, 5.075, -.961, -.491, pale, 'frtu');
}

function lower(m, entryWall, stone, shadow) {
  const count = entryWall.length, face = [...entryWall, ...podium.slice(3, 10),
    [45.3, -12.8], [49.4, -27.8], ...podium.slice(18, 28)];
  const faces = sides(face);
  const bed = m.finish('concrete', '#83827b');
  surface(m, face, low, bed);
  // 경사지 쪽은 보도 높이에 맞춰 기단 윗선을 따라 완만한 턱을 낸다.
  plinth(m, podium, -2.112, -.993, bed);
  const apron = sides(podium);
  const grade = [-.868, -.845, -.856, -.825, -.782, -.73, -.514, -.314, -.074, .154,
    .186, .168, -.431, -.518, -.319, .084];
  const rise = [...grade, ...Array(12).fill(-.993), .088, -.124, -.583, -.799];
  for (const [i, g] of apron.entries()) {
    if (i >= 3 && i < 10 || i >= 15 && i < 28) continue;
    const y = rise[i], z = rise[(i + 1) % apron.length], d = i >= 10 && i <= 14 ? 4.64 : 1.038;
    m.sheet(g, [[0, -.993, 0], [g.L, -.993, 0], [g.L, z, 0], [0, y, 0]], bed);
    m.sheet(g, [[0, y, 0], [g.L, z, 0], [g.L, z - .041, -d], [0, y - .041, -d]], bed, [0, 1, 0]);
  }
  for (let i = count - 1; i < faces.length; i++) {
    const g = faces[i];
    if (i === count - 1) {
      glazed(m, g, 0, g.L, -.932, hall, { cols: 10, rows: 2, tones: ['#495666', '#4c5b68', '#445364'], spandrel: .136, finish: { ...sky, glow: -.76 } });
      plain(m, g, 0, g.L, hall, low, stone);
    } else if (i < count + 6) {
      plain(m, g, 0, g.L, -.993, hall, stone);
      glazed(m, g, 0, g.L, hall, 8.519, { rows: 1, cols: 2, spandrel: 0, tones: evening, frame: black });
      plain(m, g, 0, g.L, 8.519, low, stone);
    } else plain(m, g, 0, g.L, -.993, low, stone);
  }
  const behind = [[43.65, -12.859], [75.32, -12.86], [75.2, -27.85], [49.4, -27.8]];
  plinth(m, behind, -.993, sill, shadow, bed);
  vestibule(m, entryWall, stone);
  eastLobby(m, stone, shadow);
  dome(m);
  poles(m);
  monument(m, shadow);
}

export function rivieraSeoul(lib, place) {
  const m = new PanelMason(lib, place);
  const stone = m.panel('#848b93', .32, .32), base = m.panel('#878482', .34, .29);
  const shadow = m.finish('stone-large', '#403d41', .258, .22);
  const count = m.fine ? 16 : 8, plan = curve(count);
  lower(m, entry(m.fine ? 22 : 10), base, shadow);
  guest(m, plan, count, stone);
  east(m, stone, shadow);
  skyline(m, plan, stone);
  return m.build('호텔 리베라 서울');
}
