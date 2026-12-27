// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 논현로에서 뒷길 쪽으로 본관, 연회장, 주차동이 차례로 놓인다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { arc, block, glazed, plain, shopfront, sides, steel } from './parts-hotel.js';
import { coolers, doors, panels, plinth, rect, roof } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const high = rect(2.7, 33.45, -19.8, 0);
const lower = [[2.7, 0], [33.45, 0], [33.45, -20], [30.35, -20], [30.35, -46.1],
  [5.55, -46.1], [5.55, -20.3], [2.7, -20.3]];
const parking = [[0, -46.2], [22.1, -46.2], [22.1, -68.45], [13.45, -80.95], [0, -80.95]];
export const footprint = [lower, parking];

function terraces(m, limestone) {
  const y = 53.7;
  roof(m, high, y, 54.9, limestone, m.finish('concrete', '#557465'));
  const count = m.fine ? 6 : 1;
  const garden = r => [...arc(12.65, -6.2, r, 180, 90, count), ...arc(22.12, -6.2, r, 90, 0, count),
    ...arc(22.12, -13.08, r, 0, -90, count), ...arc(12.65, -13.08, r, -90, -180, count)];
  const edge = m.finish('concrete', '#a99a80'), lawn = m.finish('stucco', '#427655');
  if (m.fine) {
    plinth(m, garden(2.62), y, y + .14, edge);
    plinth(m, garden(1.74), y + .14, y + .21, lawn);
  } else {
    m.floor(garden(2.62), y + .06, edge);
    m.floor(garden(1.74), y + .12, lawn);
  }
  if (m.fine) for (const x of [3.87, 28.72]) {
    plinth(m, rect(x, x + 3.62, -19.14, -15.46), y, y + 1.55, limestone);
    plinth(m, rect(x, x + 3.62, -3.82, -.64), y, y + 1.24, limestone);
  }
  for (const x of [3.86, 28.33]) coolers(m, x, x + 4.1, -15.36, -3.93, y, 1.45, 3);
  panels(m, 7.05, 28.6, -37.55, -20.5, 20.05, 7, 5, '#656867');
  plinth(m, rect(7.58, 28.55, -45.64, -39.36), 20, 22.55, limestone, m.finish('metal-cassette', '#43566c'));
}

const black = '#2c2929', brass = '#b39a71', lamp = { metal: .38, rough: .48, glow: 1.15 };
const tones = ['#7996af', '#839eb5', '#86a0b6', '#7693ae', '#849bb0'];
const dim = ['#303941', '#313940', '#374046', '#2d363a'];
const center = 18.075;
const bottom = 14.68, recessStart = 31.44, recessEnd = 45.91;
const frontEdge = .39, deep = -1.425;
const bands = ['#768fa4', '#8599ad', '#829ab1', '#728da3', '#879cad'];
const lip = '#686967';

function elevation(m, f, cuts, a, b, plane, columns, metal, returns = false) {
  const glow = { metal: .38, rough: .35, glow: -.7 };
  for (let j = 0; j < cuts.length - 1; j++) {
    const y = cuts[j], h = cuts[j + 1], mid = y + (h - y) * .545;
    m.slab(f, a, b, y, mid, plane - .186, plane, metal, m.fine ? (y === recessEnd ? 'ft' : 'ftu') : 'f');
    glazed(m, f, a, b, mid, h, { rows: 1, cols: columns, frame: '#474946', line: .061, plane: plane - .183,
      spandrel: 0, tones: returns ? dim : bands, seed: j * 73 + a, room: 3 });
    block(m, f, a, b, mid - .19, mid - .132, plane, plane + .065, '#707f84', glow, 'fu');
    if (!m.fine) continue;
    block(m, f, a, b, y, y + .102, plane, plane + .055, '#3b4140', steel, 'fu');
    for (let k = 1; k < columns; k++) {
      const u = a + (b - a) * k / columns;
      block(m, f, u - .019, u + .019, y + .1, mid - .24, plane, plane + .025, lip, steel, 'f');
    }
  }
}

function tower(m, metal, wall) {
  const [f, east, , west] = sides(high);
  const lowerRows = [bottom, 18.38, 21.99, 25.44, 28.66, recessStart];
  const alcove = [recessStart, 34.36, 37.23, 40.07, 43.05, recessEnd];
  const upper = [recessEnd, 49.385, 52.79];
  const a = 7.318, b = 28.832, left = 2.7, right = 33.45;
  elevation(m, front, lowerRows, left, right, frontEdge, 23, metal);
  elevation(m, front, alcove, left, a, frontEdge, 3, metal);
  elevation(m, front, alcove, b, right, frontEdge, 3, metal);
  elevation(m, front, alcove, a, b, deep, 15, metal, true);
  for (const [u, v] of [[left, a], [b, right]]) {
    m.slab(front, u, v, recessStart, recessEnd, deep - .19, frontEdge, metal, u === left ? 'r' : 'l');
  }
  m.slab(front, a, b, recessStart - .21, recessStart, deep - .185, frontEdge, metal, 't');
  m.slab(front, a, b, recessEnd, recessEnd + .15, deep - .185, frontEdge, metal, 'u');
  elevation(m, front, upper, left, right, frontEdge, 20, metal);
  m.slab(front, left, right, 52.79, 54.9, 0, .262, metal, 'ftu');
  const joints = [5.88, 9.46, 13.51, 17.25, 20.65, 23.84, 27.02, 30.31, 33.54, 36.67, 39.71, 42.99, 46.87, 50.85, 54.9];
  const panes = [4.66, 15.98], line = .895;
  plain(m, east, -frontEdge, east.L, -2.1, joints[0], wall);
  for (let j = 0; j < joints.length; j++) {
    const y = joints[j], h = joints[j + 1];
    if (h) {
      let p = -frontEdge;
      for (const u of panes) {
        plain(m, east, p, u, y, h, metal);
        glazed(m, east, u, u + line, y, h, { cols: 1, rows: 1, spandrel: 1.04, frame: black, tones: dim, seed: j * 3 });
        p = u + line;
      }
      plain(m, east, p, east.L, y, h, metal);
    }
    const height = j ? y - .198 : y;
    block(m, east, -frontEdge, east.L, height - .199, height, 0, .174, '#585652', steel, 'ftu');
    block(m, east, -frontEdge, east.L, height, height + .109, 0, .201, '#707f84', { ...lamp, glow: -.92 }, 'ftu');
  }
  for (const y of [53.645, 54.113]) {
    block(m, east, 5.016, 15.078, y, y + .054, 0, .127, '#494b45', steel, 'ftu');
  }
  wordmark(m, east, 'HOTEL ELIENA', 10.03, 53.27, .129, 1.021, '#f2ecd4',
    { stretch: .94, spacing: .205, thick: .11, serif: true, depth: .064 });
  plain(m, west, 0, west.L + frontEdge, -2.1, 54.9, wall);
  plain(m, sides(high)[2], 0, f.L, 20, 54.9, wall);
}

// 입구 아래쪽의 꽃잎 무늬와 다이아몬드 구멍을 뚫는다. 등과 짙은 바탕은 그 뒤에 둔다.
function lace(m, a, b, y, h, w, metal, rows) {
  const face = front, base = m.finish('metal-cassette', '#3b302b');
  plain(m, face, a, b, y, h, base, w - .123);
  if (!m.fine) {
    plain(m, face, a, b, y, h, metal, w);
    return;
  }
  const holes = [], cols = Math.round((b - a) / .222), sx = (b - a) / cols, sy = (h - y) / rows;
  for (let k = 0; k < rows; k++) {
    for (let i = 0; i < cols; i++) {
      const x = a + (i + .5) * sx, z = y + (k + .5) * sy;
      const points = (k + i) % 2 || rows < 4 ? 4 : 12;
      holes.push(Array.from({ length: points }, (_, j) => {
        const t = 2 * j * Math.PI / points, r = points === 4 || !(j % 2) ? .406 : .25;
        return [x + r * sx * Math.cos(t), z + r * sy * Math.sin(t)];
      }));
    }
    block(m, face, a, b, y + sy * (k + .205), y + sy * (k + .551), w - .121, w - .096, '#373638', { ...lamp, glow: -.59 }, 'f');
  }
  m.plate(face, [[a, y], [b, y], [b, h], [a, h]], holes, w, metal);
}

function sconce(m, u, y, w) {
  if (!m.fine) return;
  const at = (r, z) => m.place(m.on(front, u, y + r, w + z));
  block(m, front, u - .062, u + .062, y - .21, y + .21, w, w + .146, black, steel, 'flrtu');
  m.parts.bar(at(-.335, .149), at(.335, .149), .087, '#262329', { ...steel, sides: 9 });
  m.parts.bar(at(-.346, .149), at(-.328, .149), .077, '#f1c074', { ...lamp, sides: 9 });
}

function gateway(m, stone) {
  const spring = 9.11, foot = 1.12;
  const curve = r => Array.from({ length: m.fine ? 31 : 9 }, (_, i) => {
    const t = Math.PI * (1 - i / (m.fine ? 30 : 8));
    return [center + r * Math.cos(t), spring + r * Math.sin(t)];
  });
  const edge = r => [[center - r, foot], ...curve(r), [center + r, foot]];
  const a = 15.45, b = 20.7, r = 1.222, w = 1.23;
  const outline = [[a, foot], ...edge(r), [b, foot], [b, 13.15], [a, 13.15]];
  m.plate(front, outline, [], w, stone, { rim: 1.674 });
  m.slab(front, 15.31, 20.84, 13.15, 13.352, -.451, 1.381, stone, 'flrtu');
  m.slab(front, 15.45, 20.7, 13.352, 14.68, -.45, .842, stone);
  block(m, front, 15.228, 20.922, 14.58, 14.719, .84, 1.061, black, steel, 'flrtu');
  glazed(m, front, a, b, foot, 13.15, { cols: 4, rows: 2, frame: black, tones: dim, plane: -.447, spandrel: 1.29 });
  doors(m, front, center, foot, -.424, 2.32, 3.54, { handles: false, trim: '#766557' });
  block(m, front, center - r, center + r, 7.414, 7.95, -.425, 1.053, '#676262', steel, 'ftu');
  glazed(m, front, center - r, center + r, 4.695, 7.414, { cols: 2, rows: 1, frame: black, tones: dim, spandrel: .89, plane: 1.026 });
  glazed(m, front, center - r, center + r, 7.95, 9.09, { cols: 3, rows: 1, frame: '#b9bbac',
    plane: 1.035, spandrel: 0, line: .027, tones });
  if (!m.fine) return;
  for (const [j, width] of [.06, .107, .173, .212].entries()) {
    const p = edge(r + width - .042), q = edge(r + width);
    const z = w + .031 + .016 * (j % 2);
    const color = j % 2 ? '#786f63' : '#302e2d';
    for (let k = 1; k < p.length; k++) {
      const at = v => [...v, z];
      m.leaf(front, [at(p[k - 1]), at(q[k - 1]), at(q[k]), at(p[k])], color, steel);
    }
  }
  for (const u of [16.087, 20.063]) sconce(m, u, 7.398, w);
  for (let i = 0; i < 12; i++) {
    const y = 1.416 + i * .981;
    const span = y < spring ? 1.46 : y > 10.6 ? 0 : Math.sqrt(1.51 ** 2 - (y - spring) ** 2);
    for (const [x0, x1] of [[a, center - span], [center + span, b]]) {
      block(m, front, x0, x1, y, y + .02, w, w + .012, '#4b4a4b', steel, 'f');
    }
  }
  const serif = { serif: true, depth: .068, thick: .112, stretch: 1.08, spacing: .238, finish: lamp, edge: brass };
  wordmark(m, front, 'HOTEL', center, 11.972, 1.265, .419, '#e2d5af', serif);
  wordmark(m, front, 'ELIENA', center, 11.373, 1.265, .44, '#e2d5af', serif);
}

function arrivals(m, stone, metal) {
  const uprights = [2.99, 6.64, 9.78, 12.702, 15.45, 20.7, 23.448, 26.37, 29.51, 33.16];
  const foot = -2.1;
  for (const [i, u] of uprights.entries()) {
    if (i === 4 || i === 5) continue;
    const a = u - .29, b = u + .29;
    m.slab(front, a, b, foot, bottom, -.834, .94, stone, i === 0 ? 'fr' : i === 9 ? 'fl' : 'flr');
    if (i === 0 || i === 9) m.slab(front, a, b, foot, bottom, frontEdge, .94, stone, i === 0 ? 'l' : 'r');
    block(m, front, a - .077, b + .077, 14.594, 14.741, .91, 1.131, black, steel, 'flrtu');
    if (i && i < 9) sconce(m, u, 10.111, .94);
    if (!m.fine) continue;
    for (let j = 1; j < 13; j++) {
      const y = .96 + j * 1.04;
      block(m, front, a, b, y - .01, y + .01, .94, .954, '#424043', steel, 'f');
    }
  }
  for (let i = 0; i < 9; i++) {
    if (i === 4) continue;
    const a = i === 5 ? 20.7 : uprights[i] + .29, b = i === 3 ? 15.45 : uprights[i + 1] - .29;
    const drive = i === 8;
    if (drive) {
      m.slab(front, a - .43, a, foot, 5.57, -3.05, -.834, metal, 'r');
      m.slab(front, b, b + .43, foot, 5.57, -3.05, -.834, metal, 'l');
      m.slab(front, a, b, 5.526, 5.57, -3.05, -.834, metal, 'u');
      plain(m, front, a, b, foot, 5.57, m.finish('metal-cassette', '#19191c'), -3.048);
      block(m, front, a, b, 5.526, 5.74, -.834, .841, '#898e88', steel, 'ftu');
      block(m, front, a + .73, b - .73, 6.404, 7.425, .732, .791, '#434241', steel, 'flrtu');
      wordmark(m, front, 'P', (a + b) / 2, 6.585, .793, .651, '#f2eee6', { thick: .175, depth: .055 });
    } else {
      shopfront(m, front, a, b, foot, 6.038, { bay: 1.14, plane: -.811, bar: 6.37, tones: dim, frame: black });
    }
    glazed(m, front, a, b, 6.039, bottom, { cols: 2, rows: 2, spandrel: 1.067, tones: dim, plane: -.811, frame: black });
    m.slab(front, a, b, drive ? 5.74 : 5.973, 6.387, -.823, .729, metal, 'ftu');
    if (drive) m.slab(front, a, b, 6.387, 7.614, -.822, .736, metal, 'f');
    else lace(m, a, b, 6.387, 7.614, .725, metal, 6);
    lace(m, a, b, 10.986, 11.672, .725, metal, 3);
    for (const [low, high] of [[7.614, 8.058], [11.672, 12.069]]) {
      m.slab(front, a, b, low, high, -.812, .762, metal, 'ftu');
      glazed(m, front, a, b, high, high + 1.071, { cols: 3, rows: 1, spandrel: 0, line: .032, tones,
        frame: '#a3afad', plane: .705, seed: 9 * i });
      block(m, front, a, b, high + 1.071, high + 1.103, .689, .776, '#babdb6', steel, 'ft');
    }
    m.slab(front, a, b, bottom - .18, bottom, -.818, .82, metal, 'fu');
  }
  m.slab(front, 15.45, 20.7, foot, 1.12, -.84, 1.23, stone, 'flrt');
  gateway(m, stone);
}

export function elienaHotel(lib, place) {
  const m = new Mason(lib, place), limestone = m.finish('stone-large', '#aaa59e', .35, .45);
  const stone = m.finish('stone-large', '#5c6269', .28, .19);
  const metal = m.finish('metal-cassette', '#70868e');
  const hall = [[2.7, -19.8], [33.45, -19.8], ...lower.slice(2)];
  plinth(m, hall, -2.1, 20, limestone, m.finish('concrete', '#525b5e'));
  plinth(m, parking, -3.6, 15.5, m.finish('concrete', '#b3b0a5'), limestone);
  deck(m, front, .36, 7.32, 15.55, -70.5, -53.48, '#5b625c');
  tower(m, metal, limestone);
  arrivals(m, stone, m.finish('metal-cassette', '#4e555b'));
  terraces(m, limestone);
  return m.build('엘리에나 호텔');
}
