// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 강남대로의 수영장 뒤로 옥탑이 솟고 뒤편 마지막 칸에서 폭이 줄어든다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, planter, plinth, pool, rect, reveal } from './parts-hotel4.js';

const main = [[0, 0], [21.4, 0], [21.4, -34.1], [11.3, -34.1], [11.3, -39.8], [0, -39.8]];
export const footprint = [main];

const base = 76.39, peak = 79.97, silver = '#a2acac', white = '#e0deda', wood = '#8e705a';
const lit = { glow: 1.26, metal: .29, rough: .4 }, dark = '#282a30', red = '#bf2a44';
const ink = '#323a43', pane = { glow: -.36, metal: .32, rough: .16 };
const rim = [[0, 0], [21.4, 0], [21.4, -11.62], [0, -11.62]];

function parapet(m, f, length, bays, stone, water = false) {
  const step = (length - 1.24) / bays;
  for (let j = 0; j <= bays; j++) {
    const u = step * j, v = !j && !water ? 1.054 : u + 1.24;
    if (water || j) {
      const outline = [[u, 0], [v, 0], [v, -1.054], [u, -1.054]].map(([x, d]) => {
        const [px, , pz] = m.on(f, x, 0, d);
        return [px, pz];
      });
      plinth(m, outline, base, peak, stone);
      if (m.fine && (!water || j > 0 && j < bays)) {
        const back = f.nx < 0 ? wall(outline[3], outline[2]) : wall(outline[2], outline[3]);
        block(m, back, .497, .753, base + 2.017, base + 2.341, -.039, .211, ink);
        for (const y of [base + 2.354, base + 2.008]) {
          block(m, back, .542, .708, y, y + .032, .149, .214, '#ffca78', lit, 'fu');
        }
      }
    }
    if (j === bays) continue;
    const edge = u + step;
    if (!m.fine) {
      block(m, f, v, edge, base, peak - 1.071, -.395, -.343, '#556c77', pane, 'f');
      continue;
    }
    const mid = (v + edge) / 2;
    // 1.1m 유리 난간 위로 보이는 금속 가로살. 물 쪽에서 보이는 안쪽도 만든다.
    const opposite = { ...f, nx: -f.nx, nz: -f.nz };
    for (const face of [f, opposite]) {
      const d = face === f ? -.732 : .751;
      block(m, face, v, edge, base, base + 1.12, d, d + .027, '#59838c', pane, 'f');
      for (let k = 0; k < 5; k++) {
        const y = base + 1.123 + k * .349;
        block(m, face, v, edge, y, y + .04, d + .02, d + .068, '#56616a', steel, 'f');
      }
      block(m, face, mid - .02, mid + .02, base + 1.12, base + 2.56,
        d + .045, d + .088, '#434747', steel, 'f');
    }
  }
}

function chairs(m) {
  const point = (x, h, z) => m.place([x, base + h, z]);
  for (let i = 0; i < 12; i++) {
    const a = 2.288 + i * 1.416, b = a + .729, y = base + .332;
    const cover = m.finish('metal-cassette', i % 3 === 0 ? '#cfc9bf' : white);
    m.poly([[a, y, -6.199], [b, y, -6.199], [b, y, -7.52], [a, y, -7.52]], cover, [0, 1, 0]);
    m.poly([[a, y, -7.52], [b, y, -7.52], [b, y + .526, -8.189], [a, y + .526, -8.189]], cover, [0, 1, 1]);
    if (!m.fine) {
      m.poly([[a, base, -7.36], [b, base, -7.36], [b, y, -7.36], [a, y, -7.36]], cover, [0, 0, 1]);
      continue;
    }
    for (const x of [a, b]) {
      const legs = [[.332, -6.199], [.034, -6.526], [.034, -7.19], [.332, -7.52], [.035, -7.883], [.035, -8.241]];
      for (let j = 1; j < legs.length; j++) {
        m.parts.bar(point(x, ...legs[j - 1]), point(x, ...legs[j]), .023, '#dbdcd8', { sides: 4, cap: false });
      }
    }
  }
  for (const x of [3.225, 6.531, 9.83, 13.137, 16.444, 19.069]) {
    const peak = point(x, 1.966, -8.077);
    const shade = (i, j) => point(x + i * 1.086, 1.66, -8.077 + j * .966);
    const corners = [shade(-1, 1), shade(1, 1), shade(1, -1), shade(-1, -1)];
    for (const [j, p] of corners.entries()) {
      const q = corners[(j + 1) % 4];
      m.parts.flat([...p, ...q, ...peak, ...q, ...p, ...peak], j % 2 ? '#eee8d3' : white, matt);
    }
    m.parts.bar(point(x, -.02, -8.077), peak, .038, silver, { sides: m.fine ? 6 : 3 });
  }
}

function ladders(m) {
  for (const [x, z] of [[2.953, -6.189], [17.16, -6.189]]) {
    const at = (u, y, w) => m.place([x + u, base + y, z + w]);
    for (const u of [0, .472]) {
      const parts = [[0, 0], [.645, 0], [.793, .081], [.816, .258], [.681, .384], [-.139, .467]];
      for (let i = 1; i < parts.length; i++) {
        m.parts.bar(at(u, ...parts[i - 1]), at(u, ...parts[i]), .028, silver, { sides: 5, ...steel });
      }
    }
  }
}

function skyline(m, stone) {
  const y = base - .42;
  const grey = m.finish('stone-large', '#585453', .11, .163);
  // 대로에서 세던 위쪽 일곱 기둥이 수영장 둘레까지 이어진다.
  m.floor(main, y, m.finish('wood', '#816854'));
  const path = [[0, 0], [21.4, 0], [21.4, -21.36], [0, -21.36]];
  plinth(m, path, y, base, stone, m.finish('wood', wood), [rect(1.86, 19.499, -6.32, -.924)]);
  pool(m, 1.86, 19.499, -6.32, -.924, y, ['#0b4485', '#3594bd', '#5ac7d4', '#49adcf', '#6cc9d5'], '#aaa396', .301);
  const apron = sides(rim);
  parapet(m, apron[0], 21.4, 6, grey, true);
  parapet(m, apron[1], 11.55, 3, grey);
  parapet(m, { ...wall([0, 0], [0, -11.62]), nx: -1 }, 11.55, 3, grey);
  chairs(m);
  // 수영장에서 본 옥탑과 그 뒤로 항공 사진에 이어지는 낮은 지붕.
  const roof = rect(10.27, 17.81, -16.52, -12.72);
  plinth(m, rect(7.15, 18.35, -24.35, -16.522), y, 79.984, grey, m.finish('concrete', '#afa48c'));
  plinth(m, roof, y, 82.45, grey, m.finish('concrete', '#96937f'));
  coolers(m, 2, 7.4, -35.6, -28.6, y, 1.4, 2);
  coolers(m, 8.4, 18.6, -32.8, -27.7, y, 1.35, 3);
  if (!m.fine) return;
  ladders(m);
  for (const f of sides(roof)) {
    joints(m, f, base + .05, 82.396, 6, 10, '#434246', { line: .031 });
    for (let i = 0; i <= 5; i++) {
      const x = .103 + (f.L - .206) * i / 5;
      block(m, f, x - .021, x + .021, 82.45, 83.38, -.112, -.039, ink, steel, 'flr');
      block(m, f, x - .098, x + .098, 82.149, 82.33, -.018, .148, '#ffdcab', lit, 'flu');
    }
    for (const h of [82.63, 82.95, 83.32]) {
      block(m, f, .061, f.L - .061, h, h + .047, -.06, -.013, ink, steel, 'ft');
    }
  }
  for (let i = 0; i < 9; i++) deck(m, front, 1.21, 19.73, base + .017, -10.313 + i * .485, -10.292 + i * .485, '#554332');
}

const cap = 12.056, floor = 3.769, tint = ['#68788b', '#7a8ba2', '#677784', '#4b5d73'];
const slab = '#555b62', hotelWhite = '#f1efdf';

function flower(m, f, x, y, w, s) {
  block(m, f, x - .51 * s, x + .51 * s, y - .51 * s, y + .51 * s, w, w + s * .043, red, lit);
  if (!m.fine) return;
  for (const [ix, iy] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const path = [[.035, .035], [.057, .22], [.213, .373], [.432, .428],
      [.368, .227], [.198, .068], [.035, .035]];
    for (let j = 1; j < path.length; j++) {
      const point = ([a, b]) => m.place(m.on(f, x + a * s * ix, y + b * s * iy, w + .054 * s));
      m.parts.bar(point(path[j - 1]), point(path[j]), .022 * s, hotelWhite, { ...lit, sides: 4 });
    }
  }
}

// 정면의 마지막 창 위에만 두 줄로 상호를 달고 수영장 기둥까지 띠를 잇는다.
function roofName(m, f, start) {
  const depth = .182;
  wordmark(m, f, 'Hilton', start + 1.084, 73.427, depth, 1.334, hotelWhite,
    { thick: .114, serif: true, spacing: .155, stretch: .983, depth: .179 });
  wordmark(m, f, 'Garden Inn', start, 72.231, depth, .927, hotelWhite,
    { thick: .119, serif: true, spacing: .152, stretch: 1.071, depth: .122 });
  flower(m, f, start - 2.821, 74.126, depth, 1.521);
}

function hotelRooms(m, f, stone) {
  const end = f.L, frame = '#272f39';
  const clear = m.finish('metal-cassette', '#777f88', .19, .16);
  plain(m, f, 0, end, cap, cap + .527, stone);
  const w = (end - 1.011) / 6, first = 14.616, h = first + floor * 15;
  grid(m, f, .51, end - .501, first, h, { cols: 6, rows: 15, storey: floor, h: 2.21, w: 2.203, sill: .805,
    depth: .107, wall: stone, band: stone, bandIn: .043, line: .051, frame, tones: tint, sheer: .23, room: 1 });
  for (let i = 0; i <= 6; i++) {
    const u = .51 + w * i, a = i ? u - .601 : 0, b = i === 6 ? end : u + .601;
    if (i < 6) {
      const x0 = u + .58, x1 = u + w - .593;
      block(m, f, x0, x1, cap + .527, first, -.024, .012, dark, matt, 'f');
      if (m.fine) for (let j = 0; j < 13; j++) {
        const y = cap + .583 + j * .149;
        block(m, f, x0, x1, y, y + .035, 0, .143, '#41444b', steel, 'ft');
      }
    }
    m.slab(f, a, b, cap + .459, first + (i % 2 ? -.127 : floor + .813), 0, .431, clear, 'flru');
    // 사진처럼 이웃 두 판의 아랫면이 한 층씩 엇갈린다.
    for (let j = i % 2 ? 0 : 1; j < 15; j += 2) {
      const y = first + floor * j + .919;
      m.slab(f, a, b, y, Math.min(y + floor + .178, h + .179),
        0, .428, clear, m.fine ? 'flrtu' : 'flr');
    }
    if (!m.fine || i >= 6) continue;
    for (let j = 0; j < 15; j++) {
      const y = first + floor * j;
      block(m, f, u + 1.141, u + 1.196, y + .827, y + 2.99, -.113, -.065, frame, steel, 'f');
      if (j < 9) for (const v of [3.267, 3.568]) {
        block(m, f, u + .595, u + w - .592, y + v, y + v + .023, -.057, .016, slab, steel, 'f');
      }
    }
  }
  plain(m, f, 0, .51, first, h, stone);
  plain(m, f, end - .501, end, first, h, stone);
  plain(m, f, 0, end, h, base - .42, clear);
  block(m, f, 0, end, 71.831, 75.434, 0, .184, '#3a424b', matt, 'flrt');
  roofName(m, f, 10.731);
}

function flank(m, f, stone) {
  const last = 14.616 + floor * 15;
  // 강남대로 모서리 사진에서 보이는 세로창. 뒤쪽의 어두운 부분은 비워 둔다.
  plain(m, f, 0, f.L, cap, 14.616, stone);
  grid(m, f, 0, f.L, 14.616, last, { cols: 8, rows: 15, storey: floor, ends: [8.048, 3.051],
    h: 2.15, w: 1.427, sill: .808, depth: .037, bandIn: .021, wall: stone, band: stone,
    line: .064, frame: dark, tones: ['#263241', '#344458', '#566373'], sheer: .035, room: 1 });
  plain(m, f, 0, f.L, last, base - .42, stone);
  if (!m.fine) {
    for (let i = 0; i < 8; i++) {
      const x = 8.048 + i * 3.587;
      block(m, f, x, x + 2.174, 14.615, last, .051, .073, '#5e636b', matt, 'f');
    }
  }
  if (m.fine) {
    for (let i = 0; i < 9; i++) {
      const x = 8.048 + i * 3.587;
      block(m, f, x - .27, x + .27, cap + .429, last, -.008, .209, '#646974', matt, 'flrut');
    }
  }
}

const cafe = 10.24, beam = 7.385, threshold = 1.011;
const copper = ['#a46c37', '#8e633a', '#70492f', '#c3915b'];
const mint = ['#547e7e', '#4a6667', '#45696a', '#42656a'];
const neon = { glow: 1.54, metal: .18, rough: .39 };

function groundSigns(m, f) {
  block(m, f, 0, cafe, beam, 8.24, 0, .169, '#4b535e', matt, 'flrtu');
  flower(m, f, 2.11, 7.845, .167, .634);
  wordmark(m, f, 'Hilton Garden Inn', 5.488, 7.599, .162, .493, hotelWhite,
    { thick: .108, spacing: .137, serif: true, stretch: .981, depth: .108 });
  if (!m.fine) return;
  // 오른쪽 카페 위에는 서로 다른 두 색의 글자와 작은 프랑스어 악센트가 붙어 있다.
  wordmark(m, f, 'Cafe', 16.138, 5.089, .113, .372, '#ef5541',
    { spacing: .105, thick: .107, stretch: .887, depth: .029, finish: neon });
  block(m, f, 16.427, 16.514, 5.449, 5.527, .089, .14, '#ee583c', neon, 'f');
  wordmark(m, f, '253', 17.334, 5.085, .116, .359, '#fffbec',
    { spacing: .09, thick: .127, stretch: .892, depth: .028, finish: neon });
  for (const high of [7.873, 8.042]) {
    block(m, f, 14.229, 18.977, high, high + .027, .004, .098, '#203840', steel, 'fu');
  }
  wordmark(m, f, 'Garden Bistro', 16.61, 7.824, .102, .392, '#d8e5dd',
    { spacing: .154, thick: .095, serif: true, stretch: 1.068, depth: .026 });
  wordmark(m, f, 'RESTAURANT 2F', 17.479, 7.613, .102, .101, '#ebffeb',
    { spacing: .151, thick: .098, stretch: 1.09, depth: .027 });
  block(m, f, 11.369, 13.758, 3.615, 4.163, -.01, .202, '#303748', steel, 'flrtu');
  wordmark(m, f, 'CAFE 253', 12.563, 3.779, .198, .235, '#fff9ed',
    { spacing: .175, stretch: .951, depth: .025 });
}

function shop(m, f) {
  const right = f.L, color = '#152f36';
  const casement = (a, b, y, z, cols, colors, trim = color) => {
    glazed(m, f, a, b, y, z, { cols, rows: 1, tones: colors, spandrel: 0,
      frame: trim, line: .059, finish: { rough: .176, metal: .32, glow: -.487 }, seed: z * 6.417 });
  };
  casement(0, right, 8.539, cap - .138, 18, ['#75949e', '#56778c', '#8aaaba', '#8f9488', '#7c9098'], '#384653');
  casement(cafe, right, beam, 8.539, 10, mint);
  casement(0, cafe, 8.24, 8.539, 9, mint);
  block(m, f, 0, right, cap - .138, cap, -.25, .04, '#303539', steel, 'fu');
  casement(cafe, right, 5.039, beam, 10, mint);
  casement(cafe, right, 4.22, 5.039, 10, ['#668582', '#73908a', '#51615d']);
  casement(cafe, right, -1.84, threshold, 10, ['#425157', '#313938', '#3f494d']);
  casement(cafe, 11.382, threshold, 4.22, 1, mint);
  casement(11.382, 13.741, threshold, 4.22, 2, copper);
  casement(13.741, right, 2.23, 4.22, 7, copper);
  casement(13.741, right, threshold, 2.23, 7, ['#778888', '#889b98', '#889997']);
  doors(m, f, 12.56, threshold, .013, 2.237, 2.637,
    { frame: '#302827', trim: '#826849', glass: copper, handles: true });
  if (m.fine) {
    for (const y of [5.013, 7.33, 8.48, 10.656, 11.455]) {
      const x = y < 8.3 ? cafe : 0;
      block(m, f, x, right, y, y + .052, .002, .099, color, steel, 'fu');
    }
    for (let j = 0; j <= 10; j++) {
      const x = cafe + (right - cafe) * j / 10;
      block(m, f, x - .033, x + .033, threshold, 8.462, .009, .096, color, steel, 'flr');
    }
    for (const y of [1.166, 1.269, 2.096, 2.187]) {
      block(m, f, 13.744, right, y, y + .039, .01, .064, '#42534f', steel, 'f');
    }
    block(m, f, 11.238, 13.962, 4.205, 4.317, -.037, .926, '#718988', pane, 'flrtu');
    for (const x of [11.267, 12.563, 13.892]) {
      m.parts.bar(m.place([x, 4.848, .091]), m.place([x, 4.308, .82]), .026, silver, { sides: 5, ...steel });
    }
  }
  if (m.fine) {
    for (const x of [12.487, 13.614]) {
      block(m, f, x, x + .054, threshold, 3.531, .142, .251, '#95816c', steel, 'flr');
    }
    block(m, f, 12.367, 12.437, 1.841, 2.612, .128, .284, '#b3ada7', steel);
    block(m, f, 12.698, 12.768, 1.841, 2.612, .128, .284, '#b3ada7', steel);
    block(m, f, cafe + .102, 11.193, 2.35, 4.166, .017, .126, '#724c43', matt);
    for (let i = 0; i < 6; i++) {
      const high = 2.548 + i * .259;
      block(m, f, cafe + .238, 10.913, high, high + .031, .095, .149, '#c9b994', steel, 'f');
    }
  }
  groundSigns(m, f);
}

function lightbox(m, f) {
  const a = 6.791, b = 10.224, left = -4.811, right = .506, y = 4.428;
  block(m, f, a, b, y, 5.317, left, right, '#d6d6d3', steel, 'flrt');
  for (const x of [8.32, 10.015]) {
    block(m, f, x, x + .149, 5.317, beam, -.52, -.29, silver, steel, 'flr');
  }
  deck(m, f, a, b, y, left, right, '#735c44', matt, -1);
  if (!m.fine) return;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
    const u = a + .063 + i * 1.12, v = left + .031 + j * .884;
    deck(m, f, u, u + 1.09, y - .016, v, v + .849, '#ffe2ae', neon, -1);
  }
  block(m, f, .41, 1.659, 2.3, 3.219, .005, .07, '#354357', matt, 'flrt');
  block(m, f, .63, 1.418, 3.392, 3.798, .012, .086, '#283649', steel, 'flrt');
  wordmark(m, f, '253', 1.029, 3.517, .085, .136, '#ffffee', { depth: .022 });
  wordmark(m, f, 'PARKING', 1.029, 2.433, .067, .093, '#ffffee', { depth: .022 });
}

function portico(m, f, side, stone) {
  const enter = -4.81, mid = -9.481, back = -13.993;
  const pale = m.finish('stone-large', '#c8c2b5', .09, .156), shadow = m.finish('metal-cassette', dark);
  m.block([.39, 1.619, -1.357, .016], -.972, [.39, 1.619, -1.357, .016], beam, pale);
  m.block([.106, 1.336, mid - .886, mid], -.972, [.106, 1.336, mid - .886, mid], beam, pale);
  const inside = [wall([0, back], [6.783, back]), wall([6.783, back], [6.783, enter]),
    wall([6.783, enter], [cafe, enter]), wall([cafe, enter], [cafe, 0])];
  for (const [i, g] of inside.entries()) {
    plain(m, g, 0, g.L, -.99, threshold, shadow);
    glazed(m, g, 0, g.L, threshold, beam, { rows: 2, cols: [5, 7, 3, 4][i], tones: copper, frame: dark,
      line: .088, spandrel: .311, seed: 144.57 + i, finish: pane });
  }
  const door = inside[2];
  doors(m, door, 1.694, threshold, .018, 3.05, 3.258,
    { handles: true, trim: silver, frame: '#887a6e', glass: ['#ba9966', '#b58d59'], lip: .166 });
  reveal(m, door, .022, 3.402, threshold, 4.385, .022, .898, pale, 'lrt');
  if (m.fine) {
    for (const x of [.24, .588, 1.675, 2.781, 3.139]) {
      block(m, door, x, x + .065, threshold + .148, 4.204, .133, .261, '#c6b9a2', steel, 'flr');
    }
    for (const y of [1.647, 2.454, 4.22]) {
      block(m, door, .159, 3.204, y, y + .035, .102, .269, '#eadbc1', steel, 'ft');
    }
  }
  // 통로 바닥과 보행 안내선. 화단 턱 뒤로 돌아가도 기초가 드러나지 않는다.
  const path = [[0, 0], [cafe, 0], [cafe, enter], [6.783, enter], [6.783, back], [0, back]];
  plinth(m, path, -1.954, threshold, stone, pale);
  deck(m, f, 8.319, 8.617, threshold + .023, enter, 0, '#dcaa43');
  plain(m, side, 0, side.L + back, -2.05, beam, stone);
  glazed(m, side, side.L + back + 1.02, side.L, beam, cap, { cols: 10, rows: 1, spandrel: 1.062,
    tones: ['#71563f', '#9d8259', '#675e55'], frame: dark });
  plain(m, side, 0, side.L + back + 1.02, beam, cap, stone);
  deck(m, f, 0, cafe, beam, back, 0, '#332921', matt, -1);
  lightbox(m, f);
  if (!m.fine) return;
  for (let i = 0; i < 42; i++) {
    const x = .037 + i * .241;
    block(m, f, x, x + .048, beam - .121, beam, back, 0, '#76543b', matt, 'flru');
  }
  for (const x of [3.491, 5.661, 7.831]) for (const z of [-1.109, -4.586, -7.97, -11.283]) {
    block(m, f, x - .087, x + .087, beam - .141, beam - .07, z, z + .174, '#fff1c5', neon, 'fu');
  }
  m.block([.03, 1.465, mid, -2.98], threshold, [.03, 1.465, mid, -2.98], 1.398, shadow, 'fblrt');
  for (let i = 0; i < 3; i++) planter(m, .74, 1.362, -4.613 - i * 1.696, 1.302 + i * .22, .452, i * 3 + 2);
}

export function hiltonGardenGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b5afa5', .25, .35);
  const faces = sides(main);
  const grey = m.finish('stone-large', '#616a78', .156, .163);
  for (const f of faces.slice(1, -1)) plain(m, f, 0, f.L, -2.05, base - .42, grey);
  hotelRooms(m, faces[0], grey);
  flank(m, faces.at(-1), grey);
  shop(m, faces[0]);
  portico(m, faces[0], faces.at(-1), grey);
  skyline(m, stone);
  return m.build('힐튼 가든 인 서울 강남');
}
