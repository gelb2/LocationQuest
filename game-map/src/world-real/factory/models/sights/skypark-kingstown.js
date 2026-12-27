// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 동대문 현대시티타워. 두산타워를 바라보는 앞쪽 헬기장과 설비용 중정, 남쪽의 낮은 광장.
import { Mason } from '../mason.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, pad, panels, plinth, rect, rim, soffit, wrapBand } from './parts-hotel4.js';

const base = [[48.4, -7.15], [59.9, -7.2], [59.9, -1.65], [63.2, -1.65], [63.15, -7.15],
  [87.3, -7.15], [87.3, -1.85], [90.75, -1.85], [90.7, -7.3], [102, -7.45], [102.85, -11.3],
  [107.65, -11.3], [107.05, -56.3], [101.9, -56.35], [101.75, -61], [96.65, -61.3], [96.6, -66.6],
  [89.9, -66.45], [90.1, -63.9], [79.8, -63.75], [79.95, -66.4], [69.9, -66.1], [69.7, -64.3],
  [59.95, -64.15], [59.95, -66.35], [53.2, -66.2], [53.3, -60.6], [47.95, -60.6], [47.65, -55.25],
  [45.15, -55.35], [46.75, -12.15], [48.45, -12.2]];
const north = [[112.85, -21.75], [128.9, -21.9], [128.8, -65.65], [123.7, -65.65],
  [123.6, -67.05], [117.2, -67.15], [117.4, -61.15], [112.75, -61.2]];
const court = [[2.3, -27.1], [4.3, -26.9], [4.45, -25], [8.55, -24.8],
  ...Array.from({ length: 5 }, (_, i) => [[8.7 + i * 2.15, -22.7 + i * 2.05], [10.75 + i * 2.15, -22.7 + i * 2.05]]).flat(),
  [19.6, -12.25], [29, -12.35], [28.85, -14.45], [30, -14.4], [29.7, -48.45], [17.45, -48.4],
  [17.45, -50.5], [6.3, -50.45], [6.25, -44], [4.35, -44], [4.15, -39.85], [2.1, -39.55]];
const stairs = [[[15.1, 0], [16.5, -1.4], [12.3, -5.65], [10.9, -4.25]], [[2.5, -13.45], [3.55, -14.5], [1, -17], [0, -15.95]]];
const high = rect(48.35, 104.1, -61.1, -7.25);
const well = rect(64.1, 85, -54.45, -21.6);
export const footprint = [base, north, court, ...stairs];

// 평화시장 지붕 너머에 보이는 다섯 칸은 층이 낮아지면서 두 차례 앞으로 나온다.
const tones = ['#33444f', '#354653', '#374b57', '#425561'], crown = rect(48.35, 104.1, -61.95, -6.25);
function glassBays(m, f, a, b, y, h, rows, depth, stone) {
  const bay = (b - a) / 5;
  if (!m.fine) glazed(m, f, a, b, y, h, { cols: 5, rows, plane: depth, tones, spandrel: 1.28 });
  for (let k = 0; k < 5; k++) {
    const left = a + k * bay, right = left + bay;
    if (m.fine) glazed(m, f, left, right, y, h, { cols: 5, rows, plane: depth, seed: 51 + k, frame: '#242e38',
      line: .088, spandrel: (h - y) / rows * .39, tones, room: 5 });
    if (k) m.slab(f, left - .46, left + .46, y, h, depth, depth + (m.fine ? .57 : .073), stone, m.fine ? 'flrtu' : 'f');
  }
}

function market(m, f, lower, stone) {
  plain(m, lower, 0, lower.L, -.75, 35.3, stone);
  glassBays(m, lower, 0, lower.L, 35.3, 57.95, 5, 0, stone);
  for (const [a, b] of [[0, 5.19], [48.58, f.L]]) plain(m, f, a, b, 57.95, 70.55, stone);
  glassBays(m, f, 5.19, 48.58, 57.95, 70.55, 3, 1.41, stone);
  m.slab(f, 5.19, 48.58, 57.95, 70.55, 0, 1.41, stone, 'lrt');
  for (const [a, b] of [[0, 5.6], [48.17, f.L]]) {
    grid(m, f, a, b, 70.55, 91.2, { cols: 1, rows: 6, w: 2.77, h: 1.65, sill: .82, tones, wall: stone, line: .12, sheer: 0 });
    m.slab(f, a, b, 91.2, 95.12, -2, 0, stone, a ? 'fl' : 'fr');
  }
  glassBays(m, f, 5.6, 48.17, 70.55, 91.2, 6, 0, stone);
  for (let k = 1; k < 5; k++) {
    const pos = 5.6 + 8.514 * k;
    m.slab(f, pos - .46, pos + .46, 91.2, 95.12, -.62, .57, stone, 'flr');
  }
  m.slab(f, 4.9, 48.91, 70.28, 71, 0, 1.92, stone, 'flrtu');
}

function eastAbove(m, f, stone) {
  const pane = { wall: stone, tones, sheer: .025, line: .112 };
  // 옥상 아래의 세로 유리, 그 밑의 채광창, 평화시장에서 보이는 가는 창 두 줄.
  plain(m, f, 0, 6.55, 57.95, 91.2, stone);
  glazed(m, f, 6.55, 16.16, 75.5, 91.2, { cols: 5, rows: 5, tones, spandrel: .47, frame: '#2f3437', line: .09 });
  grid(m, f, 6.55, 16.16, 70.55, 75.5, { ...pane, cols: 1, rows: 1, w: 8.56, h: 1.46, sill: .68, split: 4 });
  grid(m, f, 6.55, 16.16, 57.95, 70.55, { ...pane, cols: 2, rows: 3, w: .98, h: 2.5, sill: .48 });
  plain(m, f, 16.16, 27.77, 57.95, 91.2, stone);
  grid(m, f, 27.77, 32.31, 70.55, 91.2, { ...pane, cols: 2, rows: 6, w: .93, h: 1.85, sill: .93 });
  grid(m, f, 27.77, 32.31, 57.95, 70.55, { ...pane, cols: 2, rows: 3, w: .93, h: 2.75, sill: .37 });
  plain(m, f, 32.31, 41.56, 57.95, 91.2, stone);
  grid(m, f, 41.56, 46, 57.95, 70.55, { ...pane, cols: 1, rows: 3, w: 2.28, h: 2.72, sill: .32 });
  plain(m, f, 41.56, 46, 70.55, 91.2, stone);
  plain(m, f, 46, f.L, 57.95, 91.2, stone);
  for (const [x, width, top, reach] of [[59.9, 3.3, 70.55, 5.6], [87.3, 3.45, 95.12, 5.4]]) {
    m.slab(f, x - 48.35, x - 48.35 + width, 57.95, top, -.025, reach, stone, 'flrt');
  }
  if (m.fine) for (let i = 0; i <= 10; i++) {
    const y = i <= 3 ? 57.95 + 4.2 * i : 70.55 + 3.442 * (i - 3);
    if (y < 91.2) block(m, f, 0, f.L, y, y + .126, 0, .04, '#938f8a', matt, 'f');
  }
}

// 평화시장 위로 아홉 줄이 보인다. 돌출부를 꺾어 가며 같은 높이로 맞춘다.
function cornerBands(m, faces, stone) {
  const h = 4.65, cap = 57.95, low = cap - h * 9;
  const white = m.finish('concrete', '#bbc3c9');
  for (const f of faces) {
    plain(m, f, 0, f.L, -.75, low, stone);
    glazed(m, f, 0, f.L, low, cap, { cols: Math.max(1, Math.round(f.L / 1.55)), rows: 9, tones: ['#58616c', '#4e5964'],
      frame: '#3d4853', line: .08, spandrel: .1 });
  }
  for (let j = 0; j < 9; j++) {
    const top = cap - j * h;
    wrapBand(m, faces, top - 1.15, top, .115, white);
  }
}

// 옥상과 광장의 글자는 건물에 붙어 있는 획만 그린다.
const lamp = { rough: .32, metal: .287, glow: 1.342 }, silver = '#a3abab', charcoal = '#1c232b';
const dark = ['#203240', '#1e3547', '#243544', '#273948'];
function oval(x, y, r, h) {
  return Array.from({ length: 13 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + h * Math.sin(i * Math.PI / 6)]);
}
const korean = {
  현: [[[2.1, 9.86], [3.4, 9.86]], [[.43, 8.55], [5.12, 8.55]], oval(2.77, 6.15, 1.81, 1.41),
    [[5.4, 7.05], [8.12, 7.05]], [[5.4, 5.52], [8.12, 5.52]], [[8.12, 9.81], [8.12, 2.72]], [[2.1, 3], [2.1, .43], [8.49, .43]]],
  대: [[[3.75, 8.61], [.56, 8.61], [.56, 1.79], [4.09, 1.79]], [[5.7, 9.45], [5.7, .71]],
    [[5.7, 5.67], [8.57, 5.67]], [[8.57, 9.79], [8.57, .41]]],
  시: [[[3.127, 8.82], [3.127, 6.49], [2.5, 4.63], [.31, 1.867]], [[2.87, 5.569], [5.96, 2.135]], [[8.2, 9.86], [8.2, .31]]],
  티: [[[5.556, 8.68], [.64, 8.68], [.64, 1.74], [5.84, 1.74]], [[.73, 5.36], [5.16, 5.36]], [[8.277, 9.78], [8.277, .41]]],
  아: [oval(2.956, 5.317, 2.348, 3.376), [[7.44, 9.73], [7.44, .37]], [[7.44, 5.726], [9.384, 5.726]]],
  울: [oval(4.623, 8.326, 2.787, 1.331), [[.297, 5.733], [9.026, 5.733]], [[4.623, 5.649], [4.623, 4.136]],
    [[1.718, 4.067], [7.731, 4.067], [7.731, 2.21], [1.718, 2.21], [1.718, .413], [7.978, .413]]],
  렛: [[[.54, 9.16], [3.532, 9.16], [3.532, 7.229], [.54, 7.229], [.54, 5.153], [3.937, 5.153]],
    [[4.58, 7.356], [6.117, 7.356]], [[6.117, 9.552], [6.117, 4.316]], [[8.685, 9.785], [8.685, 3.923]],
    [[4.978, 3.611], [4.741, 2.462], [3.745, 1.427], [1.697, .316]], [[4.672, 2.511], [8.046, .394]]],
  쇼: [[[4.669, 9.494], [4.49, 7.911], [3.15, 6.275], [1.045, 5.183]], [[4.49, 7.911], [5.842, 6.432], [8.1, 5.183]],
    [[.326, 1.062], [9.079, 1.062]], [[2.868, 4.19], [2.868, 1.117]], [[6.512, 4.19], [6.512, 1.117]]],
  핑: [[[.47, 9.321], [5.477, 9.321]], [[1.635, 9.15], [1.635, 5.491]], [[4.358, 9.15], [4.358, 5.491]],
    [[.47, 5.413], [5.637, 5.413]], [[8.112, 9.81], [8.112, 4.694]], oval(4.95, 2.183, 3.096, 1.808)],
  놀: [[[1.69, 9.736], [1.69, 7.604], [7.851, 7.604]], [[4.61, 7.603], [4.61, 5.746]], [[.4, 5.743], [9.122, 5.743]],
    [[1.704, 4.131], [7.845, 4.131], [7.845, 2.269], [1.704, 2.269], [1.704, .419], [8.027, .419]]],
  이: [oval(3.191, 5.304, 2.421, 3.41), [[8.156, 9.682], [8.156, .466]]],
  가: [[[.649, 8.731], [5.121, 8.731], [4.913, 6.472], [4.034, 4.277], [2.41, 2.718], [.624, 1.503]],
    [[7.624, 9.765], [7.624, .349]], [[7.624, 5.291], [9.22, 5.291]]],
  되: [[[5.458, 9.156], [.784, 9.156], [.784, 5.237], [5.722, 5.237]], [[3.21, 5.237], [3.21, 1.818]],
    [[.238, 1.818], [6.579, 1.818]], [[8.52, 9.651], [8.52, .385]]],
  다: [[[5.149, 8.582], [.525, 8.582], [.525, 1.917], [5.453, 1.917]], [[7.572, 9.644], [7.572, .426]], [[7.572, 5.56], [9.293, 5.56]]],
};
function hangul(m, f, text, u, y, w, size, color) {
  const drawing = [text.length * 1.109 - .141];
  for (let i = 0; i < text.length; i++) for (const path of korean[text[i]]) {
    drawing.push(path.map(([x, y]) => [1.109 * i + x * .1, y * .1]));
  }
  wordmark(m, f, text, u, y, w, size, color, { drawing, thick: .116, depth: .024, finish: lamp });
}
function letters(m, f, text, u, y, w, size, color = '#fcfbf6', stretch = 1) {
  return wordmark(m, f, text, u, y, w, size, color, { serif: true, stretch, thick: .151, depth: .026, finish: lamp });
}
function logo(m, f, u, y, w, r) {
  const center = d => m.place(m.on(f, u, y, w + d));
  m.parts.bar(center(-.045), center(.145), r, '#c72826', { sides: m.fine ? 18 : 8, caps: true });
  if (!m.fine) return;
  for (let i = -1; i <= 1; i++) {
    const d = i * .3 * r, h = (i ? .427 : .666) * r;
    const path = [[d - h - .086 * r, d + h], [d - h + .049 * r, d + h], [d + h + .068 * r, d - h], [d + h - .083 * r, d - h]];
    m.leaf(f, path.map(([a, b]) => [u + a, y + b, w + .17]), '#fff3d7', lamp);
  }
}

function skylineSign(m, f) {
  const start = 91.2;
  block(m, f, .13, f.L - .12, start, 99.584, -.08, .224, '#4c5661', steel, 'flr');
  if (m.fine) {
    for (let i = 0; i < 17; i++) {
      const y = start + .316 + .483 * i;
      block(m, f, .13, f.L - .122, y, y + .173, .219, .363, '#a3aaae', steel, 'ft');
    }
    for (let k = 0; k <= 12; k++) {
      const u = .168 + (f.L - .426) * k / 12;
      block(m, f, u, u + .125, start, 99.566, .219, .389, '#929da5', steel, 'flr');
    }
  }
  const w = m.fine ? .383 : .232;
  hangul(m, f, '현대시티아울렛', 12.806, 93.53, w, 2.962, '#d1dbda');
  logo(m, f, 28.798, 95.073, w, 1.734);
  letters(m, f, 'HOTEL', 33.843, 97.03, w, 1.071, '#f8f6f7', 1.292);
  letters(m, f, 'SKYPARK', 42.411, 93.171, w, 3.419, '#f5f7fa', 1.041);
}

// H의 위아래를 휘어지는 세 조각으로 나눈다. 아래층의 표시는 유리에 비친 색까지 겹쳐 보인다.
function lightH(m, f, u, y, w, width, height, k) {
  const reds = ['#db5944', '#ec8e49', '#dc3e37', '#d04489'];
  const blues = ['#2885ac', '#3354a5', '#639cc1', '#5146a4'];
  const colors = [reds[k % 4], blues[(k + 1) % 4], '#e5a747', '#31a3a1'];
  const line = (a, b, lo, hi, i) => block(m, f, u + a * width, u + b * width,
    y + height * lo, y + height * hi, w - .046, w + .023 + i * .006, colors[(i + k) % 4], lamp, 'f');
  line(-.49, -.432, .04, .96, 0);
  line(.432, .49, .04, .96, 1);
  for (const a of [-.206, .147]) {
    line(a, a + .059, .04, .422, 3);
    line(a, a + .059, .578, .96, 2);
  }
  line(-.206, .206, .422, .47, 0);
  line(-.206, .206, .53, .578, 1);
  if (!m.fine) return;
  line(-.424, -.398, .058, .933, 1);
  line(.394, .425, .058, .933, 3);
  line(-.139, .139, .396, .414, 2);
  line(-.139, .139, .585, .604, 0);
}

function poster(m, f) {
  block(m, f, 9.461, 23.592, 15.447, 35.044, 0, .219, '#343036', matt, 'flrtu');
  if (!m.fine) return;
  for (const x of [9.431, 23.518]) block(m, f, x, x + .167, 15.419, 35.066, .178, .29, '#d9d0c6', steel, 'flr');
  hangul(m, f, '쇼핑', 14.65, 29.589, .221, 3.434, '#e7a457');
  hangul(m, f, '놀이가', 16.579, 24.542, .221, 3.526, '#b94c5d');
  hangul(m, f, '되다', 14.543, 19.805, .221, 3.594, '#df6d54');
  block(m, f, 18.944, 19.474, 19.829, 20.362, .213, .28, '#df6d54', lamp, 'f');
  wordmark(m, f, 'HYUNDAI CITY OUTLETS', 15.71, 16.992, .229, .534, '#ece7df',
    { spacing: .092, stretch: .995, depth: .026 });
}

function mall(m, f) {
  poster(m, f);
  for (const [a, b] of [[.411, 8.694], [9.3, 16.952], [17.872, 25.487], [35.373, 42.76]]) {
    block(m, f, a, b, 10.96, 14.031, 0, .816, '#284344', steel, 'flrtu');
  }
  for (const [a, b] of [[.48, 24.773], [35.478, 42.605]]) {
    const count = Math.round((b - a) / 1.31);
    block(m, f, a, b, 3.543, 10.823, 0, .717, '#cccec9', steel, 'flrtu');
    glazed(m, f, a + .323, b - .323, 3.722, 10.447, { cols: count, rows: 2, line: .127, plane: .74,
      spandrel: .56, frame: '#9ba9a6', tones: ['#acc7bc', '#b5c7c4', '#98b6b0'], finish: { rough: .225, metal: .29, glow: .684 } });
    if (m.fine) for (let j = 0; j < 2; j++) for (let i = 0; i < count; i++) {
      const x = a + .395 + (.262 + i) * (b - a - .646) / count, y = 4.334 + j * 3.36;
      const color = ['#557587', '#bfb372', '#d9c7a5', '#679690', '#b76f68', '#b7a1b5'];
      block(m, f, x, x + .289, y, y + 2.283, .742, .827, color[(j * 23 + i * 5) % 6], lamp, 'f');
    }
    glazed(m, f, a, b, .091, 3.509, { cols: count, rows: 1, plane: .084, line: .091,
      frame: charcoal, spandrel: .595, tones: ['#594631', '#584637', '#786449'], finish: lamp });
    doors(m, f, (a + b) * .5, .082, .128, Math.min(b - a - .419, 4.58), 2.661, { trim: silver });
  }
  block(m, f, 24.898, 35.211, -.081, 53.265, -.019, 1.029, charcoal, steel, 'flrt');
  for (let j = 0; j < 4; j++) lightH(m, f, 30.061, .48 + j * 12.654, 1.044, 8.337, 11.686, j);
}

// 짧은 쪽 한가운데가 앞으로 접혀 나온 장식. 모양과 반사되는 면을 따로 나눈다.
function prism(m, f, center, y, r, k, depth = 0) {
  const shape = k % 2 ? [[-1, 0], [0, 1.24], [1, 0], [-.134, -1.25]] :
    k % 4 ? [[-1, -.84], [.536, 1.128], [.934, -.264]] : [[-1, .408], [.816, 1.062], [.641, -.916]];
  const colors = k % 3 === 1 ? ['#c8b471', '#7b613d', '#a88f56', '#dfc78d'] : ['#394769', '#bec1c7', '#304257', '#758796'];
  const point = ([a, b], d) => [center + a * r, y + b * r, depth + d];
  for (const [i, a] of shape.entries()) {
    const b = shape[(i + 1) % shape.length];
    m.leaf(f, [point(a, .018), point(b, .018), point([.06, -.021], .822)], colors[(k + i) % 4], steel);
  }
}

function blinds(m, faces, end, finish) {
  for (const f of faces) {
    plain(m, f, 0, f.L, -.75, 57.95, finish);
    if (m.fine) {
      for (let i = 0; i < 119; i++) {
        const y = 1.34 + .468 * i;
        block(m, f, 0, f.L, y, y + .178, 0, .042, '#62656a', steel, 'f');
      }
      for (let j = 1; j < 4; j++) {
        const u = f.L * j / 4;
        block(m, f, u, u + .063, .135, 57.93, 0, .082, '#37383d', steel, 'f');
      }
    }
  }
  const pale = m.finish('metal-cassette', '#cad4de', .19, .24);
  for (let j = 0; j < 9; j++) {
    const y = 57.95 - 4.65 * j;
    wrapBand(m, faces, y - 1.276, y, .137, pale);
  }
  if (!end) return;
  const f = end;
  logo(m, f, 3.51, 54.226, .173, 1.263);
  if (m.fine) {
    const turn = (u, y) => ({ fine: true, parts: m.parts, place: p => m.place(p),
      on: (_, h, x, d) => m.on(f, u + x, y - h, d) });
    for (const [title, x, y, size, tint] of [
      ['HOTEL SKYPARK', 2.516, 40.683, 1.867, '#f7f9fa'], ['KINGSTOWN', .859, 46.878, 1.388, '#a40f19'],
    ]) {
      const length = wordmark(turn(x, y), f, title, 0, 0, .211, size, tint,
        { depth: .221, spacing: .187, serif: true, thick: .146, edge: '#252932', finish: lamp });
      block(m, f, x + size * .472, x + size * .518, y - length / 2, y + length / 2,
        .035, .212, '#3e4145', steel, 'f');
    }
  } else {
    block(m, f, 2.671, 4.284, 29.047, 52.452, 0, .165, '#deddde', steel, 'f');
    block(m, f, .861, 1.997, 41.34, 52.261, 0, .166, '#92242b', steel, 'f');
  }
}

// 서쪽 승강기 위. 서남쪽에서 보면 가운데 돌출부가 호텔보다 조금 낮게 끝난다.
function westTop(m, upper, lower, stone) {
  const parapet = m.finish('metal-cassette', '#91969d', .236, .33);
  const buttress = (a, b, end, h) => {
    const start = wall(a, b);
    const d = wall(b, [b[0], end]), g = wall([a[0], end], a);
    for (const f of [d, g]) plain(m, f, 0, f.L, 57.95, h, stone);
    m.floor([a, b, [b[0], end], [a[0], end]], h, parapet);
    return start;
  };
  const middle = buttress(base[20], base[21], -61.08, 95.12);
  const next = buttress(base[24], base[25], -61.073, 70.55);
  plain(m, next, 0, next.L, 57.95, 70.55, stone);
  plain(m, middle, 0, middle.L, 57.95, 95.12, stone);
  const strip = (f, y, h) => {
    if (m.fine) {
      glazed(m, f, 2.114, 3.873, y, h, { cols: 2, rows: Math.round((h - y) / 4.137), line: .075, plane: .039,
        spandrel: .672, tones: ['#3b546d', '#415471'], frame: '#323c49' });
    } else block(m, f, 2.114, 3.873, y, h, 0, .055, '#37475a', steel, 'f');
  };
  strip(middle, 57.95, 93.49);
  strip(lower[20], 15.195, 57.95);
  const u = 104.1 - 69.9, v = 104.1 - 53.29;
  block(m, upper, u, v, 57.953, 70.545, -.018, 2.832, '#bcbab5', matt, 'flrt');
  if (m.fine) {
    glazed(m, upper, u + .428, v - .451, 70.55, 91.2, { cols: 7, rows: 6, plane: .065, line: .091,
      spandrel: .644, tones: dark, room: 2, frame: '#263648' });
    for (let j = 0; j < 9; j++) {
      const y = 17.056 + 4.65 * j;
      block(m, lower[19], .24, 1.867, y, y + 3.12, 0, .076, '#151c23', steel, 'f');
    }
  } else block(m, upper, u + .428, v - .451, 70.55, 91.2, 0, .065, '#273848', steel, 'f');
}

function flights(m, f, stone) {
  plain(m, f, 0, f.L, -.75, 57.95, stone);
  const step = 4.65;
  for (let j = 0; j < 24; j++) {
    const y = j * step * .5;
    const a = j % 2 ? f.L - .59 : .59, b = f.L - a;
    const p = (k, h) => m.place(m.on(f, a + (b - a) * k, y + step * .5 * k + h, 1.128 + .096 * (j % 2)));
    const low = Math.min(a, b), high = Math.max(a, b);
    m.parts.bar(p(0, .018), p(1, .018), .176, silver, { sides: 4 });
    if (!m.fine || j >= 12) continue;
    const left = j % 2 ? high - .536 : 0;
    block(m, f, left, left + 1.139, y - .158, y + .104, 0, 1.471, '#b5b4b0', steel, 'flrtu');
    m.parts.bar(p(0, .966), p(1, .966), .047, '#c3c8c6', { sides: 4 });
    for (let k = 0; k < 6; k++) {
      const x = low + (high - low) * k / 6;
      const h = y + step * .5 * (j % 2 ? 1 - (k + .5) / 6 : (k + .5) / 6);
      block(m, f, x, x + (high - low) / 6, h - .165, h, .039, 1.235, '#8d8f8d', steel, 'ft');
      m.parts.bar(p(k / 6, .063), p(k / 6, .983), .038, '#bfc1bd', { sides: 3 });
    }
  }
}

// 서쪽 4번 게이트에서 전용 승강기까지.
function westGate(m, wall, lift, south) {
  const w = .116, color = '#d8cbb0', high = 14.061;
  for (const f of [wall, south]) {
    glazed(m, f, 0, f.L, .121, 4.731, { cols: f === south ? 5 : 8, rows: 1, line: .115, plane: w, tones: dark,
      frame: '#312d27', spandrel: .173 });
    block(m, f, .07, f.L - .072, 4.811, high, 0, .198, '#313135', steel, 'flrtu');
  }
  block(m, lift, 0, lift.L, -.75, 15.192, -2.23, .235, '#20212b', steel, 'flrtu');
  lightH(m, lift, lift.L * .5, .381, .257, 8.612, 14.211, 3);
  for (const [i, a] of [2.186, 7.177].entries()) lightH(m, wall, a, 5.208, .219, 4.449, 8.263, i);
  block(m, lift, 0, lift.L, 15.192, 57.947, -2.231, .036, charcoal, steel, 'flrt');
  glazed(m, lift, 0, lift.L, 15.192, 57.912, { cols: 5, rows: 9, plane: .178,
    frame: '#2c3135', spandrel: .332, line: .117, tones: ['#435764', '#414c58', '#707980'] });
  doors(m, wall, 6.13, .16, .176, 4.831, 3.47, { trim: silver, handles: true });
  block(m, wall, 2.637, wall.L, 3.627, 4.749, 0, .838, '#2c4846', steel, 'flrtu');
  wordmark(m, wall, 'HYUNDAI CITY OUTLETS', 5.63, 3.891, .847, .352, '#f4f3e9', { depth: .024, spacing: .135 });
  if (m.fine) wordmark(m, wall, 'GATE 4', 9.16, 3.996, .854, .229, '#dededf', { depth: .022 });
  doors(m, south, 3.361, .114, .241, 2.698, 3.523, { trim: color, frame: '#5b432b', handles: true });
  block(m, south, .035, south.L - .032, 3.761, 4.756, 0, .846, '#423021', steel, 'flrtu');
  letters(m, south, 'HOTEL SKYPARK', 3.405, 4.214, .851, .379, '#fdf0e0', 1.065);
  letters(m, south, 'KINGSTOWN', 3.405, 3.863, .853, .194, color);
  if (!m.fine) return;
  for (const [txt, y, s] of [['YOUR', 10.51, .854], ['HOMELIKE', 9.324, .761], ['PLACE', 8.209, .828],
    ['HOTEL SKYPARK', 6.592, .313], ['KINGSTOWN', 6.078, .253]]) {
    wordmark(m, south, txt, 3.386, y, .211, s, '#ddd9d5', { depth: .025, spacing: .123 });
  }
  for (const x of [.316, 6.298]) block(m, south, x, x + .067, 5.301, 13.416, .2, .262, color, steel, 'f');
  for (const y of [5.252, 13.437]) block(m, south, .319, 6.364, y, y + .065, .2, .265, color, steel, 'f');
  for (const a of [0, 1]) block(m, south, a ? .489 : 5.862, a ? .91 : 6.277, .147, 3.714, .126, .519, color, steel, 'flrt');
}

function skyline(m, stone) {
  const y = 98.45, concrete = m.finish('concrete', '#bbbcb4');
  const plates = [rect(48.35, 64.1, -61.95, -6.25), rect(85, 104.1, -61.95, -6.25),
    rect(64.1, 85, -61.95, -54.45), rect(64.1, 85, -21.6, -6.25)];
  for (const area of plates) {
    m.floor(area, y, concrete);
    soffit(m, area, 95.12, stone);
  }
  rim(m, crown, y, 99.6, stone, .45);
  for (const f of sides(crown)) plain(m, f, 0, f.L, 95.12, 99.6, stone);
  for (const area of [rect(85, 104.1, -61.1, -7.25), rect(48.35, 64.1, -61.1, -7.25),
    rect(64.1, 85, -61.1, -54.45), rect(64.1, 85, -21.6, -7.25)]) m.floor(area, 91.2, concrete);
  for (const [i, p] of well.entries()) {
    const f = wall(well[(i + 1) % 4], p);
    plain(m, f, 0, f.L, 57.95, 91.2, stone);
    plain(m, f, 0, f.L, 95.12, 99.6, stone);
  }
  rim(m, well, y, 99.6, stone, -.45);
  for (const x of [51, 90.65]) {
    panels(m, x, x + 8.6, -50.25, -11.2, y + .09, 2, 9, '#466456', '#777e7d', .055, .09);
    coolers(m, x + .65, x + 7.95, -48.9, -41.2, y + .12, 1.5, 2);
    coolers(m, x + .65, x + 7.95, -18.9, -12.25, y + .12, 1.5, 2);
  }
  pad(m, 76.95, -14.45, y + .1, 13.45, { base: '#39604b', turn: Math.PI / 2 });
  if (m.fine) coolers(m, 87.85, 100.35, -59.65, -53.25, y, 1.45, 4);
}

// 광장 에스컬레이터 입구. 지상에서 보이는 아치와 내려가는 난간을 만든다.
function escalator(m) {
  const f = wall([12.9, -29.65], [14.02, -25.194]);
  const r = f.L * .5, front = .076, back = -9.271, low = 3.612;
  const shade = m.finish('metal-cassette', '#283033', .18, .284), arch = m.fine ? 16 : 6;
  const at = (x, y, d) => m.place(m.on(f, x, y, d));
  const p = (i, w) => {
    const a = i / arch * Math.PI;
    return [r - (r + .129) * Math.cos(a), low + 1.206 * Math.sin(a), w];
  };
  for (let i = 0; i < arch; i++) {
    const a = p(i, front), b = p(i + 1, front), c = p(i + 1, back), d = p(i, back);
    m.sheet(f, [a, b, c, d], shade, [a[1] - b[1], b[0] - a[0], 0]);
    m.sheet(f, [[r, low, front], a, b], shade);
    m.sheet(f, [[r, low, back], c, d], shade, [0, 0, -1]);
    if (m.fine) m.parts.bar(at(...a), at(...b), .049, '#837260', { sides: 5 });
  }
  const posts = m.fine ? 4 : 1;
  for (let i = 0; i <= posts; i++) {
    const w = -.078 - 9.073 * i / posts;
    for (const x of [.141, f.L - .141]) {
      m.parts.bar(at(x, .181, w), at(x, low + .042, w), .09, '#594d37', { sides: m.fine ? 7 : 4 });
    }
  }
  block(m, f, -.128, f.L + .128, 3.164, low, back, front + .061, '#322d29', steel, 'flru');
  if (!m.fine) return;
  wordmark(m, f, 'HYUNDAI CITY OUTLETS', r, 3.283, .145, .211, '#fff5d9',
    { spacing: .116, depth: .023, finish: lamp });
  block(m, f, .316, f.L - .316, .183, .219, back + .31, front, '#27292a', matt, 'ft');
  for (const x of [.436, r, f.L - .436]) {
    const curve = [[-.16, .297], [-.26, .93], [-.584, 1.162], [-2.218, 1.157], [-4.241, .248]];
    for (let j = 1; j < curve.length; j++) {
      const [d, y] = curve[j - 1], [w, top] = curve[j];
      m.parts.bar(at(x, y, d), at(x, top, w), .077, '#d0b379', { sides: 6 });
      m.sheet(f, [[x, .22, d], [x, y, d], [x, top, w], [x, .22, w]], shade, [1, 0, 0]);
    }
  }
  for (let j = 0; j < 8; j++) {
    const w = -.4 - j * 1.277;
    for (const x of [.954, 2.04, 3.11, 4.237]) {
      m.parts.bar(at(x, 3.129, w), at(x, 3.187, w), .094, '#ffdf9d', { sides: 5, caps: true, ...lamp });
    }
  }
}

function plaza(m, stone) {
  plinth(m, north, -.75, 5.2, stone, m.finish('concrete', '#656761'));
  plinth(m, court, -.75, .18, stone);
  for (const steps of stairs) plinth(m, steps, -.75, .35, stone);
  if (!m.fine) return;
  for (const [x, z] of [[20, -43.4], [23, -43.4], [20, -40.35], [23, -40.35], [18.45, -36.6], [12.6, -34.25], [9.35, -29.55]]) {
    const at = y => m.place([x, y, z]);
    m.parts.bar(at(.18), at(2.45), .07, '#716559', { sides: 5 });
    m.parts.bar(at(2.45), at(2.88), 1.34, '#ede6da', { end: .09, sides: 8 });
  }
}

export function skyparkKingstown(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c4c3be', .33, .41);
  soffit(m, high, 57.95, stone);
  const lower = sides(base), tower = sides(high);
  for (const [i, f] of lower.entries()) {
    if (i < 8 || (i > 11 && i < 25) || i === 27 || i === 28 || i === 31) plain(m, f, 0, f.L, -.75, 57.95, stone);
  }
  cornerBands(m, lower.slice(8, 11), stone);
  // 위층 바닥과 저층 윤곽의 교점에서 자른다. 네 방향으로 드러난 지붕만 남긴다.
  const ledges = [
    [...base.slice(0, 8), [90.70046, -7.25], [48.40099, -7.25]],
    [base[11], base[12], [104.1, -56.32864], [104.1, -11.3]],
    [...base.slice(15, 26), [53.29107, -61.1], [100.05, -61.1]],
    [...base.slice(27, 31), [48.35, -12.19706], [48.35, -60.6]],
  ];
  const roof = m.finish('concrete', '#70746e');
  for (const strip of ledges) m.floor(strip, 57.95, roof);
  for (const [i, f] of tower.entries()) if (i !== 1 && i !== 3) {
    if (i === 0) eastAbove(m, f, stone);
    else plain(m, f, 0, f.L, 57.95, 91.2, stone);
    if (i !== 0) plain(m, f, 0, f.L, 91.2, 95.12, stone);
    else for (const [a, b] of [[0, 6.6], [16, 17.2], [25.9, 27.3], [38.65, 39.9], [48.5, f.L]]) {
      m.slab(f, a, b, 91.2, 95.12, -.6, 0, stone, a === 0 ? 'fr' : b === f.L ? 'fl' : 'flr');
    }
  }
  market(m, tower[1], lower[11], stone);
  market(m, tower[3], lower[29], stone);
  skylineSign(m, sides(crown)[3]);
  mall(m, lower[29]);
  const louvre = m.finish('metal-cassette', '#515361', .285, .3);
  blinds(m, [lower[25]], lower[25], louvre);
  blinds(m, [lower[30]], null, louvre);
  flights(m, lower[26], m.finish('concrete', '#6d6c69'));
  westTop(m, tower[2], lower, stone);
  const shaft = wall(base[21], base[24]);
  westGate(m, lower[20], shaft, lower[24]);
  if (m.fine) {
    block(m, lower[18], .083, lower[18].L - .125, .136, 14.08, .012, .095, charcoal, steel, 'flrt');
    for (let j = 0; j < 2; j++) lightH(m, lower[18], 2.642 + 4.82 * j, 4.91, .115, 4.502, 8.361, j + 1);
    glazed(m, lower[18], .384, lower[18].L - .28, .177, 4.595, { cols: 6, rows: 1, plane: .109, tones: dark });
    block(m, lower[24], 2.279, 4.406, 11.6, 13.027, .192, .267, '#4f4540', steel, 'f');
    letters(m, lower[24], 'SP', 3.351, 11.88, .271, .74, '#a08967');
  }
  if (m.fine) {
    for (const [i, y] of [19.58, 26.917, 32.148].entries()) prism(m, lower[27], 2.984, y, 1.529, i + 2);
    for (const [i, y] of [31.11, 36.8, 45.21, 52.26].entries()) prism(m, lower[31], 2.261, y, 1.529, i);
    prism(m, tower[3], 51.63, 65.428, 1.681, 2);
  }
  skyline(m, stone);
  plaza(m, stone);
  escalator(m);
  return m.build('호텔 스카이파크 킹스타운 동대문·현대시티아울렛');
}
