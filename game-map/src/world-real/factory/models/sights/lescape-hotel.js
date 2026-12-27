// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 앞의 오각 모서리는 AK타워 업무동, 통로 건너 긴 벽은 호텔이다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, drum, joints, pad, panels, plinth, rect, reveal, roof, soffit } from './parts-hotel4.js';

const office = [[7.95, 0], [32.4, -10.75], [31.75, -25.2], [12.5, -25], [12.6, -21], [1.45, -15.35]];
const hotel = [[.3, -36.6], [48.2, -36.6], [52.75, -70.95], [30.45, -70.7], [30.5, -63.05], [16.95, -63.05], [16.85, -60.2], [0, -60.2]];
export const footprint = [office, hotel];

const offices = [[7.95, .3], [31.53, -9.9], [31.78, -25.16], [12.66, -25.02], [12.62, -20.64], [2, -14.55]];
const lounge = [[.45, -40.2], [48.2, -40.45], [51.35, -66.9], [30.45, -66.75],
  [30.5, -63.05], [16.95, -63.05], [16.85, -60.2], [0, -60.2]];
const rooms = [[.5, -42.05], [48.1, -43.3], [49.3, -51.55], [49.45, -65.2], [31, -65.2],
  [30.65, -62.2], [17.5, -62.1], [17.3, -60.45], [1, -60.45]];

// 마지막 창틀은 외벽 안쪽으로 35cm 들어간다. 그 뒤에 8cm 두께의 난간 벽을 남긴다.
const parapet = .35 + .08;

function officeRoof(m, stone) {
  const y = 99.9, gray = m.finish('metal-cassette', '#bfc3bf'), blue = '#415761';
  roof(m, offices, y, 101.05, stone, m.finish('concrete', '#7a8571'), parapet);
  const edges = sides(offices), face = edges[0], left = edges.at(-1);
  m.slab(face, .35, face.L - .45, 101.05, 101.28, -2.5, 0, gray, 'flr');
  const n = m.fine ? 24 : 1, w = (face.L - .8) / n;
  for (let i = 0; i < n; i++) deck(m, face, .38 + w * i, .32 + w * (i + 1), 101.28, -2.5, 0, blue);
  plinth(m, rect(13.2, 31.45, -24.6, -16.65), y, y + 3.8, stone, gray);
  panels(m, 13.55, 30.95, -19.25, -17, y + 3.84, 15, 1, blue);
  panels(m, 13.55, 20.35, -24.25, -19.33, y + 3.84, 6, 2, blue);
  if (!m.fine) return;
  coolers(m, 23.6, 30.3, -24.1, -19.95, y + 3.81, .82, 2);
  for (const d of [2.4, 6.65, 10.9, 14.7]) {
    for (const u of [.56, 4.8, 7.71]) {
      const a = -2.1 - d;
      m.slab(left, u, u + .14, y, y + 1.75, a, -d, gray);
      m.sheet(left, [[u, y, a], [u + .14, y, a], [u + .14, y + 1.75, a], [u, y + 1.75, a]], gray, [0, 0, -1]);
    }
    deck(m, left, .35, 8.2, y + 1.75, -2.1 - d, -d, blue);
    for (let i = 1; i < 8; i++) deck(m, left, .35 + i * .98, .395 + i * .98, y + 1.78, -2.1 - d, -d, '#abb4b6');
  }
  for (const d of [5.55, 13.98]) {
    const p = m.on(left, 4.6, y, -d);
    coolers(m, p[0] - 1.1, p[0] + 1.1, p[2] - 1, p[2] + 1, y, 1.58);
  }
}

function hotelRoof(m, stone) {
  const y = 75.25;
  roof(m, rooms, y, 76.45, stone, m.finish('concrete', '#656246'), parapet);
  const house = [[16.1, -52.5], [39.8, -53], [39.8, -64.6], [27.16, -64.6], [27.16, -61.62],
    [18.13, -61.62], [18.13, -57.78], [16.1, -57.78]];
  const landing = pad(m, 33, -58.58, 81, 11.2, { border: false, base: '#a7afb0', inset: true });
  plinth(m, house, y, 81, stone, stone, [landing]);
  panels(m, 24, 33.6, -51.28, -47.05, y + .7, 1, 2, '#41565a', '#777e7d', .055, .7);
  coolers(m, 19, 25.8, -61.1, -53.95, 81.02, 1.55, 3);
  coolers(m, 41.1, 47.85, -63.2, -57.4, y, 2.2, 2);
  if (!m.fine) return;
  for (const [x, z] of [[2.25, -52.6], [8.2, -44.35], [15.8, -44.55], [20.55, -44.61], [33, -44.95], [35.2, -45], [42.15, -45.28]]) {
    crate(m, x - .78, x + .78, y, y + .3, z - .8, z + .8, '#796f5d');
    m.parts.bar(m.place([x, y + .3, z]), m.place([x, y + .88, z]), .74, '#58654b', { sides: 9 });
  }
}

const ebony = '#393437', amber = '#f4dd9f', light = { rough: .3, glow: .84 };

// 정문과 기둥에 걸린 등은 아래쪽이 좁고 검은 갓을 썼다.
function lantern(m, f, x, y, z, pendant = false, bracket = .4) {
  const at = (h, w = z) => m.place(m.on(f, x, h, w));
  if (pendant) m.parts.bar(at(y), at(3.72), .025, ebony, { sides: 5 });
  else {
    m.parts.bar(at(y + .21), at(y + .21, bracket), .029, ebony, { sides: 5 });
    m.parts.bar(at(y - .58), at(y + .21), .032, '#60482a', { sides: 6 });
    m.parts.bar(at(y - .58), at(y - .58, bracket), .038, '#60482a', { sides: 5 });
  }
  m.parts.bar(at(y - .07), at(y), .082, ebony, { sides: 6, end: .15 });
  m.parts.bar(at(y), at(y + .22), .125, '#ffebbe', { sides: 8, end: .19, glow: 1.7 });
  m.parts.bar(at(y + .22), at(y + .39), .235, ebony, { sides: 6, end: .023 });
}

// 짧은 술과 긴 술을 번갈아 드리운 차양. 사진 한 칸에 긴 술이 열여덟 줄 보인다.
function fringe(m, f, a, b) {
  const dz = (b - a) / 36;
  for (const z of [.18, -.86]) {
    block(m, f, a, b, 3.60, 3.7, z - .048, z, amber, light, 'flrtu');
    for (let i = 0; i < 36; i++) {
      const x = a + dz * (i + .5), y = i % 2 ? 3.21 : 3.03, r = dz * .37;
      m.leaf(f, [[x - r, y, z], [x + r, y, z], [x + r, 3.60, z], [x - r, 3.60, z]], '#705038', steel);
      for (const u of [x - r, x + r]) {
        m.leaf(f, [[u - .016, y, z + .016], [u + .016, y, z + .016],
          [u + .016, 3.60, z + .016], [u - .016, 3.60, z + .016]], amber, light);
      }
      m.leaf(f, [[x - r, y, z], [x, y - .11, z], [x + r, y, z]], amber, light);
    }
  }
}

// 등급 사진의 마름모 망은 가는 두 대각선으로 짜고, 글자 아래에만 깐다.
function lattice(m, f, a, b) {
  const y = 4.402, h = 1.13, gap = .112;
  const left = a - .09, right = b + .09;
  for (let side = 0; side < 2; side++) for (let x = left - h; x < right; x += gap) {
    const l = Math.max(left, x), r = Math.min(right - .014, x + h);
    if (r - l < .025) continue;
    const py = u => y + (side ? x + h - u : u - x), w = side ? .296 : .278;
    const strip = [[l, py(l), w], [l + .014, py(l), w], [r + .014, py(r), w], [r, py(r), w]];
    m.leaf(f, side ? strip.reverse() : strip, side ? '#927760' : '#231d1c', steel);
  }
}

// 가운데 띠에 모인 천을 위에서 아래로 펼친다. 주름마다 금빛 배색을 가늘게 낸다.
function drapes(m, f, u, sign) {
  const levels = [[.812, 1.87, .52], [1.45, 2.34, .23], [1.69, 2.42, .19], [2.06, 2.03, .69],
    [2.54, 1.56, 1.18], [3.16, 1.18, 1.6], [3.72, .95, 1.93]];
  const silk = { rough: .79, metal: .04 };
  const point = ([y, left, width], j) => [u + sign * (left + width * j / 10), y, -1.94 + (j % 2) * .106];
  for (let i = 0; i + 1 < levels.length; i++) for (let j = 0; j < 10; j++) {
    const row = levels[i], next = levels[i + 1];
    const quad = [point(row, j), point(row, j + 1), point(next, j + 1), point(next, j)];
    const tone = i === 1 ? '#be955e' : j % 2 ? '#693720' : '#ad6d3f';
    m.leaf(f, sign === 1 ? quad : quad.reverse(), tone, silk);
  }
  const x = u + sign * 2.6;
  block(m, f, x - .068, x + .068, .812, 3.72, -1.97, -1.93, '#604128', steel, 'flr');
}

function rail(m, f, u) {
  const dark = '#362f30';
  block(m, f, u - 2.02, u + 2.02, 1.78, 1.866, -3.84, -3.68, dark, steel, 'flrtu');
  for (let i = 0; i <= 12; i++) {
    const x = u - 1.92 + i * .32;
    block(m, f, x - .022, x + .022, .812, 1.78, -3.79, -3.73, i % 3 ? '#967951' : dark, steel, 'flr');
  }
}

function doorway(m, f, dark, marble) {
  const floor = .812, rise = 1 / 7;
  const at = (x, y, z) => m.place(m.on(f, x, y, z));
  for (const x of [14.42, 21.58, 22.64, 29.8]) {
    block(m, f, x - .48, x + .48, -3.4, 4.375, -.15, .4, ebony, steel, 'flrt');
    block(m, f, x - .38, x + .38, 4.375, 6.07, -.15, .4, ebony, steel, 'flrt');
    for (const u of [x - .48, x + .38]) plain(m, f, u, u + .1, 4.375, 6.07, dark);
    if (!m.fine) continue;
    for (const y of [floor, 1.49, 4.265, 5.56]) {
      block(m, f, x - .522, x + .522, y, y + .11, .4, .53, '#403535', steel, 'flrtu');
    }
    for (let j = -2; j <= 2; j++) {
      const u = x + j * .15;
      block(m, f, u - .034, u + .034, 4.375, 5.56, .4, .51, '#473e3d', steel, 'flr');
    }
    for (const sign of [-1, 1]) {
      const edge = x + sign * .353;
      block(m, f, edge - .025, edge + .025, 1.6, 4.265, .4, .446, '#50423d', steel, 'flr');
    }
    lantern(m, f, x, 2.74, .87);
  }
  for (const [u, stairs] of [[18, false], [26.22, true]]) {
    const a = u - 3.1, b = u + 3.1;
    const edge = stairs ? -.32 : -.15;
    plain(m, f, a, b, -3.4, edge, marble);
    reveal(m, f, a, b, edge, 3.72, -5.54, -.15, dark, 'lr');
    reveal(m, f, a, b, edge, 3.72, -5.54, 0, dark, 't');
    m.slab(f, a, b, -3, floor, -5.54, stairs ? -2.1 : -3.58, marble, 'ft');
    if (!stairs) {
      m.sheet(f, [[a, edge, 0], [b, edge, 0], [b, floor, -3.58], [a, floor, -3.58]], marble, [0, 1, .2]);
    }
    if (stairs) {
      for (let j = 0; j < 7; j++) {
        const y = edge + (j + 1) * rise, z = -j * .3;
        m.slab(f, a, b, y - rise, y, z - .3, z, marble, 'ft');
        if (m.fine) {
          block(m, f, a, b, y - rise, y - .026, z, z + .012, '#65554c', steel, 'f');
          block(m, f, a, b, y - .026, y, z, z + .02, '#f1dfb4', steel, 'f');
        }
      }
    }
    shopfront(m, f, a, b, floor, 3.72, { plane: -5.54, frame: ebony,
      tones: ['#b57c40', '#e4bd77', '#cca370'], bay: .98, bar: 1.15 });
    block(m, f, a, b, 3.72, 6.07, 0, .21, ebony, steel, 'ftu');
    if (m.fine) {
      lattice(m, f, a, b);
      for (const y of [4.388, 5.517]) {
        block(m, f, a - .075, b + .075, y, y + .022, .261, .302, amber, light, 'f');
      }
    }
    block(m, f, a - .1, b + .1, 4.375, 5.56, .21, .26, '#4b3627', steel, 'f');
    wordmark(m, f, 'L’ESCAPE', u, 4.655, m.fine ? .306 : .26, .625, '#f5d795',
      { spacing: .224, thick: .168, stretch: .443, depth: .117, edge: '#765123' });
    if (stairs) drum(m, f, u, floor, -3.76, 1.74, 2.908, { crown: .53, color: '#655049', glass: '#e8b678' });
    if (!m.fine) continue;
    lantern(m, f, u, 2.81, -1.39, true);
    for (let k = 0; k < 6; k++) {
      const x = a + .504 + 1.035 * k;
      block(m, f, x - .039, x + .039, 3.647, 3.72, -2.165, -2.081, '#fff3c3', light, 'fu');
    }
    for (const wing of [-1, 1]) {
      const pos = u + wing * 2.795;
      block(m, f, pos - .25, pos + .25, .812, 3.72, -5.49, -5.02, '#664127', steel, 'flr');
      block(m, f, pos - .16, pos + .16, 2.022, 2.594, -5.02, -4.797, '#ffe3ac', { glow: 1.25 }, 'flrtu');
    }
    if (stairs) {
      // 출입구 양쪽으로 난 돌출 띠와 안쪽 유리문의 반사광.
      for (const sign of [-1, 1]) {
        for (const t of [.596, .674, .955, 1.258]) {
          const p = y => at(u + sign * 1.745 * Math.sin(t), y, -3.76 + 1.745 * Math.cos(t));
          m.parts.bar(p(.912), p(3.142), .017, '#d7bb88', { ...steel, sides: 4 });
        }
      }
      // 회전문 안쪽 두 날에 달린 가로 손잡이와 아랫막이.
      for (const angle of [.38, .38 - Math.PI / 2]) {
        const on = (d, y) => at(u + Math.sin(angle) * d, y, -3.76 + Math.cos(angle) * d);
        for (const y of [1.64, 1.81]) m.parts.bar(on(.13, y), on(1.58, y), .028, '#c7a969', { sides: 6 });
        const normal = [Math.cos(angle), -Math.sin(angle)];
        const atSide = i => {
          const d = i === 0 || i === 3 ? .11 : 1.58;
          return at(u + Math.sin(angle) * d - normal[0] * .018, i > 1 ? 1.61 : 1.17,
            -3.76 + Math.cos(angle) * d - normal[1] * .018);
        };
        m.parts.flat([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2].flatMap(atSide), '#72422c', steel);
      }
    }
    fringe(m, f, a, b);
    if (stairs) for (let j = 0; j < 14; j++) for (let k = 0; k < 3; k++) {
      if ((j + k) % 2) continue;
      deck(m, f, a + j * 6.2 / 14, a + (j + 1) * 6.2 / 14,
        floor + .022, -2.52 - .42 * k, -2.1 - .42 * k, '#35292b');
    }
    if (!stairs) {
      rail(m, f, u);
      // 왼쪽 황동 난간의 세로 기둥 세 곳에 작은 마름모가 이어진다.
      for (const t of [u - 1.92, u, u + 1.92]) for (let j = 0; j < 3; j++) {
        const y = 1.025 + .272 * j;
        for (const s of [-1, 1]) {
          const p = at(t + .119 * s, y, -3.661);
          for (const q of [-1, 1]) {
            m.parts.bar(p, at(t, y + .136 * q, -3.661), .015, '#b19765', { ...steel, sides: 4 });
          }
        }
      }
      block(m, f, u - 2.15, u + 2.18, 1.82, 1.893, -3.784, -3.638, '#c5ad7b', steel, 'flrtu');
      block(m, f, u - 1.12, u + 1.12, 1.7, 2.936, -5.46, -5.29, '#dfad62', light, 'f');
      block(m, f, u - 1.186, u + 1.186, 2.936, 3.025, -5.48, -5.155, ebony, steel, 'flrtu');
      for (let j = -2; j <= 2; j++) {
        const t = u + .56 * j;
        block(m, f, t - .034, t + .034, .83, 2.936, -5.29, -5.18, ebony, steel, 'flr');
      }
      for (let j = 0; j < 3; j++) {
        const y = 1.24 + .236 * j;
        block(m, f, u - 1.14, u + 1.14, y, y + .064, -5.17, -5.118, '#523c31', steel, 'ftu');
      }
      continue;
    }
    const corner = (x, z) => {
      const [u, , v] = m.on(f, x, 0, z);
      return [u, v];
    };
    for (const sign of [-1, 1]) {
      const edgeWall = sign === 1 ? wall(corner(b, -5.54),
        corner(b, -.15)) : wall(corner(a, -.15),
        corner(a, -5.54));
      const pos = sign === 1 ? 2.39 : 3;
      block(m, edgeWall, pos - .56, pos + .56, 1.8, 2.84, 0, .081, '#774d2c', steel);
      block(m, edgeWall, pos - .48, pos + .48, 1.86, 2.78, .081, .088, '#bf8c4d', light, 'f');
      lantern(m, edgeWall, pos, 2.51, .48, false, .088);
      drapes(m, f, u, sign);
      const x = u + sign * 2.3;
      block(m, f, x - .4, x + .4, floor, 1.34, -3.5, -2.6, ebony, steel);
      m.parts.bar(at(x, 1.34, -3.05), at(x, 2.93, -3.05), .39, '#364432', { sides: 12, end: .045 });
      for (let i = 0; i < 4; i++) {
        const z = -.22 - i * .57, center = u + sign * 2.63;
        const foot = edge + (2 * i + 1) * rise;
        block(m, f, center - .38, center + .38, foot, foot + .32, z - .31, z + .24, '#302525', steel);
        const color = i % 2 ? '#515431' : '#42482d';
        m.parts.bar(at(center, foot + .32, z), at(center, foot + .53, z), .235, color, { end: .34, sides: 9 });
        m.parts.bar(at(center, foot + .53, z), at(center, foot + .82, z), .34, color, { end: .135, sides: 9 });
      }
    }
  }
}

// 큰 유리 면 위에서만 일반 창이 한 번 더 이어진다. 사진의 호텔 오른쪽 끝은 좁은 수평 창이다.
const tint = ['#61779c', '#536883', '#526a8e', '#647d9d'];
const skin = { tones: tint, frame: '#4c5362', line: .063, seed: 35 };
const sill = { ...skin, depth: .2, split: 2, w: 1.77, h: 1.72, sill: .72, ends: [.35, .35] };

// 퇴계로 전면과 동쪽을 잇는 유리 모서리. 층마다 수평 돌 띠를 두 면에 이어 놓는다.
function corner(m, f, g, start, end, low, high, rows, stone) {
  // 두 벽의 법선을 더한 방향으로 안팎의 교점을 구한다.
  const t = (f.tx * g.nx + f.tz * g.nz) / (1 + f.nx * g.nx + f.nz * g.nz);
  const inset = -.55;
  for (const [side, first] of [[f, true], [g, false]]) {
    const left = depth => first ? start : -depth * t;
    const right = depth => first ? f.L + depth * t : end;
    glazed(m, side, left(inset), right(inset), low, high, {
      ...skin, tones: ['#253957', '#31405a'], frame: '#202638', cols: first ? 3 : 4, rows, spandrel: .28, plane: inset,
    });
    reveal(m, side, left(0), right(0), low, high, inset, 0, stone, first ? 'l' : 'r');
    const shelf = (y, dir, depth) => m.sheet(side, [
      [left(inset), y, inset], [right(inset), y, inset], [right(depth), y, depth], [left(depth), y, depth],
    ], stone, [0, dir, 0]);
    shelf(high, -1, 0);
    if (!m.fine) continue;
    for (let j = 1; j < rows; j++) {
      const y = low + (high - low) * j / rows, out = .045;
      plain(m, side, left(out), right(out), y - .1, y + .08, stone, out);
      shelf(y + .08, 1, out);
      shelf(y - .1, -1, out);
    }
  }
}

function slots(m, f, a, b, low, top, cols, stone) {
  const edge = Math.min(.51, (b - a) * .185);
  plain(m, f, a, a + edge, low, top, stone);
  plain(m, f, b - edge, b, low, top, stone);
  grid(m, f, a + edge, b - edge, low, top, { ...skin, wall: stone, cols, rows: 1, storey: top - low,
    sill: .32, h: top - low - .79, w: (b - a - edge * 2) / cols - .23, depth: .35, split: 1, tones: ['#252930'] });
}

function officeGlass(m, f, east, stone) {
  const low = 13.2, high = 89.68, upper = 97.87;
  const row = { ...sill, rows: 24, storey: (high - low) / 24, wall: stone };
  grid(m, f, 0, 10.35, low, high, { ...row, cols: 3 });
  grid(m, f, 15.45, 23.28, low, high, { ...row, cols: 2, ends: [.36, 0], seed: 9 });
  glazed(m, f, 10.35, 15.45, low, 83.3, { ...skin, cols: 5, rows: 22, spandrel: .34, fin: .083 });
  grid(m, f, 10.35, 15.45, 83.3, high, { ...row, cols: 2, rows: 2, ends: [.12, .12] });
  grid(m, f, 0, 23.28, high, upper, { ...row, rows: 1, storey: upper - high,
    cols: 7, h: 4.72, w: 1.75, sill: 1.21, bar: 1.15 });
  slots(m, f, 0, 23.28, upper, 101.05, 4, stone);
  corner(m, f, east, 23.28, 4.98, low, upper, 26, stone);
  slots(m, f, 23.28, f.L, upper, 101.05, 1, stone);
  slots(m, east, 0, 4.98, upper, 101.05, 1, stone);
  grid(m, east, 4.98, east.L, low, high, { ...row, cols: 2, w: 1.95, ends: [3.11, .1], seed: 17 });
  grid(m, east, 4.98, east.L, high, upper, { ...row, cols: 2, rows: 1, w: 1.95, ends: [3.11, .1],
    h: 4.33, sill: 1.2, storey: upper - high });
  plain(m, east, 4.98, east.L, upper, 101.05, stone);
  for (const [a, b] of [[6.45, 7.35], [east.L - .9, east.L]]) {
    m.slab(east, a, b, 101.05, 105.75, -1.26, .02, stone, 'flr');
    plainBack(m, east, a, b, 101.05, 105.75, -1.26, stone);
  }
  m.slab(east, 6.45, east.L, 105.75, 106.68, -1.26, .02, stone, 'flrtu');
  plainBack(m, east, 6.45, east.L, 105.75, 106.68, -1.26, stone);
}

function plainBack(m, f, a, b, low, top, z, stone) {
  m.sheet(f, [[a, low, z], [b, low, z], [b, top, z], [a, top, z]], stone, [0, 0, -1]);
}

// 호텔의 동쪽 면. 모서리 유리 뒤쪽에는 좁은 세로창과 세 칸의 객실창이 있다.
function guestGlass(m, f, angle, east, stone) {
  const lo = 24.75, a = 27.56, b = 67.08, c = 73.93, top = 76.45;
  const row = { ...sill, wall: stone, rows: 15, storey: (b - a) / 15, w: 1.94, h: 1.43, sill: .58 };
  for (const [x, y] of [[0, 14.15], [28.55, 42.73]]) {
    grid(m, f, x, y, lo, a, { ...row, rows: 1, cols: 3, h: 1.89, sill: .32, w: 2.4 });
    grid(m, f, x, y, a, b, { ...row, cols: 3, w: 2.24, seed: x + 21 });
  }
  glazed(m, f, 14.15, 28.55, lo, b, { ...skin, cols: 9, rows: 16, spandrel: .35, fin: .084 });
  grid(m, f, 0, 42.73, b, c, { ...row, rows: 1, cols: 10, storey: c - b, w: 2.15, h: 4.08, sill: .71, bar: 1.18 });
  slots(m, f, 0, 42.73, c, top, 5, stone);
  corner(m, f, angle, 42.73, 4.88, lo, c, 18, stone);
  slots(m, f, 42.73, f.L, c, top, 1, stone);
  slots(m, angle, 0, 4.88, c, top, 1, stone);
  plain(m, angle, 4.88, 5.76, lo, top, stone);
  grid(m, angle, 5.76, angle.L, lo, c, { ...row, cols: 1, rows: 18, w: 1.26, h: 1.76, depth: .51 });
  plain(m, angle, 5.76, angle.L, c, top, stone);
  const end = 10.33;
  grid(m, east, 0, end, lo, a, { ...row, rows: 1, cols: 3, h: 1.91, sill: .24, w: 1.61, ends: [0, 0] });
  grid(m, east, 0, end, a, b, { ...row, cols: 3, w: 1.61, ends: [0, 0], seed: 321 });
  grid(m, east, 0, end, b, c, { ...row, rows: 1, cols: 3, storey: c - b, w: 1.58, h: 4.28, sill: .62, ends: [0, 0] });
  slots(m, east, 0, end, c, top, 2, stone);
  grid(m, east, end, east.L, lo, c, { ...row, cols: 1, rows: 18, w: 2.14, h: 1.86, depth: .48, ends: [.12, .45] });
  slots(m, east, end, east.L, c, top, 1, stone);
}

function returnSides(m, walls, low, top, stone, rows, inter) {
  for (const f of walls) {
    plain(m, f, 0, f.L, low, top, stone);
    joints(m, f, low, top, rows, Math.round(f.L / inter), '#92938d', { line: .048 });
  }
}

function tower(m, ring, low, top, stone, hotelSide) {
  const [f, angle, east, ...others] = sides(ring);
  soffit(m, ring, low + .034, stone);
  if (hotelSide) {
    guestGlass(m, f, angle, east, stone);
    returnSides(m, others, low, top, stone, 19, 2.3);
  } else {
    officeGlass(m, f, angle, stone);
    returnSides(m, [east, ...others], low, top, stone, 27, 1.62);
  }
}

// 통로 건너쪽 업무동. 바깥의 돌기둥과 안으로 물린 유리 사이가 비어 있다.
function officeLobby(m, stone, cap) {
  const [f, g, ...rest] = sides(office);
  returnSides(m, rest, -3.4, 13.2, stone, 4, 2.2);
  const panes = { ...skin, rows: 2, cols: 9, plane: -1.25, spandrel: .58 };
  plain(m, f, 0, f.L, -3.4, -.32, stone);
  plain(m, f, 0, 1.7, -.32, 13.2, stone);
  plain(m, f, 19.85, f.L, -.32, 13.2, stone);
  plain(m, f, 1.7, 19.85, 4.25, 6.05, stone);
  plain(m, f, 1.7, 19.85, 11.9, 13.2, stone);
  reveal(m, f, 1.7, 19.85, 6.05, 11.9, -1.25, 0, stone);
  glazed(m, f, 1.7, 19.85, 6.05, 11.9, panes);
  reveal(m, f, 1.7, 19.85, -.32, 4.25, -2.05, 0, stone);
  shopfront(m, f, 1.7, 19.85, -.32, 4.25, { plane: -2.05, bar: 3.24, bay: 1.65 });
  doors(m, f, 9.44, -.3, -2.02, 3.81, 3.31, { handles: true, frame: '#534a41' });
  plain(m, g, 0, g.L, -3.4, 13.2, stone);
  for (const u of [1.85, 6.85, 12.3, 17.6]) {
    block(m, f, u, u + .55, -.31, 4.25, -.58, .05, '#969897', steel, 'flrb');
  }
  m.floor(office, 13.2, cap);
}

// 4층 파란 글씨 아래에 노란 벽이 두 층을 감싼다. 7층은 유리 난간 뒤로 물러난다.
function eastBase(m, f, terrace, stone) {
  const ochre = m.finish('metal-cassette', '#ab7c38'), red = m.finish('metal-cassette', '#ae583e');
  const blue = ['#345273', '#2d4866', '#375269'];
  const glass = { ...skin, cols: 19, rows: 1, spandrel: .3, tones: blue };
  const cap = { ...glass, plane: -.24 };
  plain(m, f, 0, f.L, -3.4, -.5, stone);
  for (const [a, b] of [[0, 4.05], [17.05, f.L]]) plain(m, f, a, b, -.5, 3.97, stone);
  reveal(m, f, 4.05, 17.05, -.5, 3.97, -1.58, 0, stone);
  shopfront(m, f, 4.05, 17.05, -.5, 3.97, { plane: -1.58, bar: 3.26, bay: 1.61 });
  doors(m, f, 9.8, -.49, -1.55, 3.2, 2.77, { frame: '#a8aaaa' });
  plain(m, f, 0, f.L, 3.97, 5.2, stone);
  glazed(m, f, 0, f.L, 5.2, 7.4, glass);
  grid(m, f, 0, f.L, 7.4, 12.78, { ...skin, rows: 2, cols: 5, wall: ochre, storey: 2.69,
    ends: [1.25, .85], sill: .69, h: 1.26, w: 4.96, depth: .3, split: 4 });
  m.sheet(f, [[0, 6.68, .03], [17.38, 5.65, .03], [f.L, 6.32, .03], [f.L, 7.45, .03], [0, 7.45, .03]], ochre);
  glazed(m, f, 0, f.L, 12.78, 15.27, glass);
  block(m, f, 0, f.L, 15.18, 15.64, 0, .55, '#d5d4cd', steel, 'flrtu');
  glazed(m, f, 0, f.L, 15.27, 19.85, { ...glass, rows: 2 });
  for (const [a, b] of [[0, .61], [8.67, 9.32], [22.2, 22.95], [f.L - .74, f.L]]) {
    block(m, f, a, b, 15.64, 17.4, .02, .35, '#bb694b', steel, 'flr');
  }
  block(m, f, 0, f.L, 17.4, 17.84, 0, .43, '#b65b3c', steel, 'flrtu');
  block(m, f, 0, f.L, 19.43, 19.84, 0, .39, '#b25a3f', steel, 'flrtu');
  wordmark(m, f, '서울하늘에치과', 11.55, 13.78, .017, .8, '#5a93db',
    { spacing: .39, thick: .11, depth: .03, stretch: 1.46, far: .18 });
  wordmark(m, f, '4F', 19.36, 13.99, .018, .56, '#97b5d6', { depth: .026, far: 0 });
  // 지붕 아래의 오목한 창은 기둥 높이에서 끝나고, 빗면이 바깥 지붕 끝까지 닿는다.
  const end = terrace.L;
  glazed(m, terrace, 0, end, 19.85, 24.54, { ...cap, cols: 17 });
  reveal(m, terrace, 0, end, 19.85, 24.75, -.24, 0, stone, 'lr');
  m.sheet(terrace, [[0, 24.54, -.24], [end, 24.54, -.24], [end, 24.75, 0], [0, 24.75, 0]], stone, [0, -1, 0]);
  for (const x of [0, 8.15, 19.5, terrace.L - 1.08]) m.slab(terrace, x, x + 1, 19.85, 24.54, -.23, .44, red, 'flrt');
  block(m, terrace, 0, terrace.L, 23.5, 24.16, .45, .58, '#ad5234', steel, 'flrtu');
  if (!m.fine) return;
  for (let k = 0; k <= 24; k++) {
    const u = .22 + (f.L - .44) * k / 24;
    block(m, f, u - .032, u + .032, 19.85, 20.84, -.25, -.18, '#c2c2ba', steel, 'flr');
  }
  block(m, f, .16, f.L - .16, 20.84, 20.92, -.25, -.18, '#c2c2ba', steel, 'flrtu');
}

// 현관에서 동쪽으로 걸으면 금속판을 접어 만든 모서리가 보인다.
function southeast(m, f) {
  const stone = m.finish('stone-large', '#a5a5a5');
  const red = m.finish('metal-cassette', '#c87b5f');
  const gold = m.finish('metal-cassette', '#ceb078');
  const d = 44.364, low = 3.75, floor = 6.68, top = 12.78;
  const pane = { ...skin, cols: 2, rows: 1, spandrel: 0, line: .071, plane: .014 };
  plain(m, f, 30.28, f.L, -3.4, low, stone);
  plain(m, f, 30.28, 31.5, low, 6.07, stone);
  glazed(m, f, 31.5, f.L, low, floor, { ...skin, cols: 16, rows: 1, spandrel: 0, tones: ['#5883aa', '#446b8a', '#3886ae'] });
  plain(m, f, 31.5, d, floor, 11.982, red);
  plain(m, f, 39.843, d, 11.982, 16.112, red);
  glazed(m, f, 31.5, 39.843, 11.982, 16.112, { ...skin, rows: 3, cols: 7, spandrel: 0 });
  plain(m, f, 31.5, d, 16.112, 16.63, red);
  glazed(m, f, 31.5, d, 16.63, 18.08, { ...skin, rows: 1, cols: 11, spandrel: 0 });
  plain(m, f, 31.5, d, 18.08, 19.85, red);
  glazed(m, f, d, f.L, top, 19.85, { ...skin, cols: 3, rows: 3, spandrel: .62 });
  const x0 = 44.689, x1 = 47.095;
  m.slab(f, d, x0, 6.68, top, 0, .39, gold, 'flr');
  m.slab(f, x1, f.L, 6.68, top, 0, .39, gold, 'flr');
  m.slab(f, d, f.L, 6.68, top, 0, .39, gold, 'tu');
  for (const [y, h] of [[6.68, 7.94], [9.146, 9.998], [11.718, top]]) {
    m.slab(f, x0, x1, y, h, 0, .39, gold, y < 7 ? 'ft' : y > 11 ? 'fu' : 'ftu');
  }
  glazed(m, f, x0, x1, 7.94, 9.146, pane);
  glazed(m, f, x0, x1, 9.998, 11.718, pane);
  if (!m.fine) return;
  for (const y of [4.31, 5.81]) block(m, f, 31.5, f.L, y, y + .049, .021, .043, '#324967', steel, 'f');
  for (let i = 0; i < 16; i++) {
    const x = 31.5 + 1.024 * i;
    block(m, f, x, x + .035, -.562, low, 0, .023, '#827f79', steel, 'f');
  }
  for (let i = 0; i < 4; i++) {
    const y = 2.92 - i * .836;
    block(m, f, 30.28, f.L, y, y + .022, 0, .037, '#757671', steel, 'f');
  }
  for (const x of [45.063, 46.331, 47.419]) {
    for (const [y, h] of [[6.68, 7.94], [9.146, 9.998], [11.718, top]]) {
      block(m, f, x, x + .024, y, h, .391, .409, '#977145', steel, 'f');
    }
  }
  const copper = '#ecc378';
  wordmark(m, f, 'L’ESCAPE', 47.232, 3.33, .042, .311, copper,
    { spacing: .22, stretch: .587, thick: .142, depth: .045, edge: '#754b26' });
  const a = (x, y) => m.place(m.on(f, x, y, .077));
  for (let i = 0; i < 5; i++) {
    const x = 37.814 + 2.177 * i, p = y => m.place(m.on(f, x, y, .531));
    m.parts.bar(p(-1.332), p(.483), .279, '#526036', { end: .313, sides: 7, rough: .86 });
    m.parts.bar(p(.483), p(1.655), .313, '#516c3a', { end: .146, sides: 7, rough: .86 });
    m.parts.bar(p(1.655), p(1.933), .146, '#577840', { end: .04, sides: 7, rough: .86 });
  }
  for (const y of [3.346, 3.57]) {
    m.parts.bar(a(46.146, 3.456), a(46.316, y), .026, copper, { sides: 6, glow: .93 });
  }
}

export function lescapeHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#e0e0df', .24, .31);
  const cap = m.finish('concrete', '#85857d');
  officeLobby(m, stone, cap);
  tower(m, offices, 13.2, 101.05, stone, false);
  const [f, east, ...backs] = sides(hotel);
  returnSides(m, backs, -3.4, 19.85, stone, 6, 2.2);
  for (const [a, b] of [[0, 13.94], [22.06, 22.16]]) plain(m, f, a, b, -3.4, 6.07, stone);
  glazed(m, f, 0, 31.5, 6.07, 19.85, { cols: 19, rows: 5, frame: '#53606a', spandrel: .65 });
  southeast(m, f);
  doorway(m, f, m.finish('metal-cassette', '#4f4340'), m.finish('stone-large', '#bfb5a5'));
  m.floor(hotel, 19.85, cap);
  const [frontage, terrace, ...returnWalls] = sides(lounge);
  eastBase(m, east, terrace, stone);
  glazed(m, frontage, 0, frontage.L, 19.85, 24.75, { cols: 28, rows: 1, frame: '#53606a', spandrel: .65 });
  for (const side of returnWalls) plain(m, side, 0, side.L, 19.85, 24.75, stone);
  m.floor(lounge, 24.75, cap);
  tower(m, rooms, 24.75, 76.45, stone, true);
  officeRoof(m, stone);
  hotelRoof(m, stone);
  return m.build('레스케이프 호텔과 AK타워');
}
