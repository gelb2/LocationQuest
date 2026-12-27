// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 정면이 삼일대로다. 수치지도에서 잰 저층부와 각을 둥글게 깎은 객실동을 따로 쌓는다.
import { front } from '../mason.js';
import { PanelMason } from './parts-hotel4-metal.js';
import { crate, deck } from '../curtain.js';
import { arc, block, glazed, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { wordmark } from './parts-hotel4-type.js';
import { coolers, doors, joints, pad, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[.45, -1.95], [32.15, 0], [32.15, -34.8], [0, -34.45]];
const wing = [[1.73, -5.65], [30.75, -5.65], [30.75, -33.45],
  ...arc(2.73, -31.7, 1.75, -90, -180, 5), ...arc(1.73, -6.4, .75, 180, 108, 4)];
export const footprint = [base];

function crown(m, stone) {
  const y = 93.65, ash = m.finish('concrete', '#9c9e97', .23, .4);
  roof(m, wing, y, 94.95, ash, m.finish('concrete', '#424847'), .46);
  if (m.fine) {
    const paint = '#f4f2e9';
    for (let i = 0; i < 8; i++) {
      const x = 29.88 - 3.64 * i;
      for (const z of [-5.82, -33.24]) {
        crate(m, x - .52, x + .52, 94.95, 95.09, z - .5, z + .5, paint, steel);
      }
    }
    for (const x of [30.53, 1.21]) for (let i = 0; i < 7; i++) {
      const z = -29.92 + 3.4 * i, right = x < 2 && z > -25.8 && z < -14.2 ? 1.37 : x + .5;
      crate(m, x - .5, right, 94.95, 95.09, z - .54, z + .54, paint, steel);
    }
    for (const z of [-6.6, -32.52]) {
      crate(m, 1.12, 1.91, 94.95, 95.09, z - .45, z + .45, paint, steel);
    }
  }
  const core = rect(1.4, 25, -25.8, -14.2);
  const landing = pad(m, 7.1, -20, y + 3.6, 11.1, { border: false, base: '#a5aaa8', turn: Math.PI / 2, inset: true });
  const panel = rect(13.65, 23.8, -24.85, -16.25);
  plinth(m, core, y, y + 3.6, ash, stone, [landing, panel]);
  // 한 층 높은 기계실 위에 판과 헬기장이 맞닿아 있다.
  panels(m, 13.65, 23.8, -24.85, -16.25, y + 3.6, 6, 9, '#384e57', '#b5b6ad', .12);
  coolers(m, 6.2, 10.9, -30.6, -26.15, y, 1.98, 2);
  coolers(m, 12.6, 16.9, -30.6, -26.15, y, 1.8, 2);
  const green = m.finish('stucco', '#596442', .25, .3);
  plinth(m, [[27.45, -12.9], [8.85, -12.9], [5.15, -10.8], [3.15, -10.8], [3.15, -7], [27.45, -7]],
    y, y + .46, ash, green);
  if (!m.fine) return;
  for (const z of [-21.6, -19.4, -17.2]) m.parts.bar(m.place([12.5, y + 3.65, z]),
    m.place([12.5, y + 4.1, z]), .65, '#d9d8d4', { sides: 12 });
  for (const x of [16.8, 18.8, 20.8, 22.8]) crate(m, x, x + 1.35, y, y + 1.65, -30.7, -26.3, '#878b8b');
  for (const x of [2.1, 3.65]) crate(m, x, x + 1.37, y, y + 1.65, -30.7, -26.3, '#9c9c98');
  deck(m, front, 25.15, 28.05, y + .06, -26, -13.2, '#8d8b79');
}

// 안내판 위아래에 창이 드러난다. 흰 세로 기둥은 안내판에 가린 부분만 끊는다.
const silver = '#d8dce0', edge = '#475b6b', glass = ['#97b6d3', '#6d8aaa', '#415f81', '#bdcfdf', '#7793b2'];
function lotte(m, f, u, y, depth, size, lit = false, paint = ['#273340', '#823b3b']) {
  const opt = { depth: Math.min(.22 * size, .22), edge: '#43424a', thick: .133, spacing: .125, stretch: 1,
    finish: lit ? { glow: 2.2, rough: .35, metal: .41 } : { glow: .09, rough: .34, metal: .43 } };
  wordmark(m, f, 'LOTTE', u - 3.22 * size, y, depth, size, lit ? '#d3e9ff' : paint[0], opt);
  wordmark(m, f, 'City Hotels', u + 2.24 * size, y + .043 * size, depth, .88 * size,
    lit ? '#e9f8ff' : paint[1], { ...opt, spacing: .113, stretch: .95, thick: .126 });
}

function frame(m, f, a, b, cols, west, stone) {
  const pos = i => west && i > 0 ? b - (cols - i) * 3.859 : a + (b - a) * i / cols;
  const stop = west ? b : 21.38;
  const blue = ['#205294', '#335f9b', '#2a4b7e', '#3d669d'];
  glazed(m, f, a, stop, 83.13, 87.27, { cols: west ? 16 : 12, plane: -.39, frame: '#405270', line: .069,
    rows: 1, tones: blue, spandrel: .27 });
  glazed(m, f, a, b, 87.27, 94.95, { cols: cols * 2, plane: -.37, frame: '#667789', line: .078,
    rows: 1, tones: glass, spandrel: 0 });
  m.slab(f, a, b, 87.27, 88.89, -.41, 0, stone, west ? 'ftu' : 'f');
  if (west) {
    block(m, f, a, b, 87.27, 88.89, 0, .038, '#abbed6', steel, 'flrtu');
    for (let i = 1; i < cols; i++) {
      block(m, f, pos(i) - .64, pos(i) + .64, 87.27, 88.89, .038, .053, '#b2bcc8', steel, 'flr');
    }
  }
  if (!west) {
    m.slab(f, .41, stop, 87.27, 88.89, -.41, 0, stone, 'tu');
    m.box(27.1, 30.75, 83.07, 83.13, -33.45, -27.03, stone, 't');
    m.box(27.1, 30.75, 87.27, 87.31, -33.45, -27.03, stone, 'u');
    m.slab(f, stop, b, 83.13, 87.27, -3.65, 0, stone, 'l');
    m.slab(f, stop, b, 83.13, 87.27, -3.66, -3.65, stone, 'f');
    m.slab(f, b - 1.1, b - .72, 83.13, 87.27, -.78, -.41, stone, 'flr');
    const view = wall([30.75, -33.45], [27.1, -33.45]);
    m.slab(view, 0, 3.65, 83.13, 84.39, -.12, 0, stone, 'f');
    m.slab(view, .12, 3.65, 83.13, 84.39, -.12, 0, stone, 't');
    m.slab(f, stop, b, 83.13, 84.39, -.12, .03, stone, 'ft');
  }
  for (let i = 0; i <= cols; i++) {
    const u = pos(i), wide = pos(i + 1) - u, lo = Math.max(a, u - .64), hi = Math.min(u + .64, b);
    if (u < stop + .01 && (i % 2 || i === 0 || i === cols)) {
      m.slab(f, lo, hi, 83.13, 87.27, -.39, .026, stone, i === cols ? 'fl' : i ? 'flr' : 'fr');
    }
    m.slab(f, lo, hi, 88.89, 94.95, -.37, .045, stone, i === cols ? 'fl' : i ? 'flr' : 'fr');
    if (i === cols || !m.fine) continue;
    block(m, f, u + wide / 2 - .06, u + wide / 2 + .06, 88.89, 94.95, -.37, -.19, '#5b6266', steel, 'flr');
    block(m, f, hi, u + wide - .64, 93.82, 94.95, -.37, -.24, '#263038', steel, 'fu');
    if (!west) {
      block(m, f, hi, hi + .32, 88.89, 94.95, -.37, .065, silver, steel, 'fr');
    }
  }
  if (!west) return;
  m.slab(f, a + 3.52, b - 5.49, 90.64, 92.94, .005, .169, stone, 'flrtu');
  lotte(m, f, 13.36, 91, .175, 1.73);
}

// 두 열마다 그림자가 나뉘도록 층 띠와 세로 기둥을 유리보다 앞에 놓는다.
function rooms(m, f, a, b, cols, stone, west) {
  const mid = '#95abc4';
  const pos = i => west && i > 0 ? b - (cols - i) * 3.859 : a + (b - a) * i / cols;
  for (let i = 0; i < cols; i++) {
    const lo = pos(i), hi = pos(i + 1);
    glazed(m, f, lo, hi, 18.04, 83.13, { cols: west ? 3 : 2, plane: -.24, frame: edge, line: .051, seed: i + 4,
      rows: 21, tones: glass, spandrel: .68, dark: [mid, '#a1b4c8'], room: 3 });
  }
  if (m.fine) for (let j = 0; j < 21; j++) {
    const y = 18.04 + 65.09 / 21 * j;
    block(m, f, a, b, y, y + .61, -.233, -.081, mid, steel, 'ftu');
    block(m, f, a, b, y + .666, y + .735, -.092, -.026, '#4d5c68', steel, 'ftu');
    block(m, f, a, b, y + 2.91, y + 3.06, -.223, -.112, '#46525e', steel, 'ftu');
  }
  for (let i = 0; i <= cols; i++) {
    const x = pos(i), h = west ? .432 : .245;
    const left = i ? x - h : a, right = i === cols ? b : x + h;
    m.slab(f, left, right, 18.04, 83.13, -.24, west ? .075 : .031, stone, west && i === cols ? 'fl' : 'flr');
    if (west && i === cols) m.slab(f, left, right, 18.04, 83.13, 0, .075, stone, 'r');
    if (!m.fine || i === 0 || i === cols) continue;
    for (let j = 0; j < 21; j++) {
      const y = 18.04 + 65.09 / 21 * j;
      block(m, f, left, right, y, y + .022, 0, west ? .084 : .046, '#7e8994', steel, 'f');
    }
  }
}

function facade(m, stone) {
  const corner = m.panel('#b8c3ce', .32, .32);
  const ff = sides(wing), f = ff[0], right = ff[1];
  rooms(m, f, 0, f.L, 8, stone, true);
  frame(m, f, 0, f.L, 8, true, stone);
  // 남쪽 객실 창 네 칸을 감싸는 흰 벽에 가는 세로 홈이 한 층씩 어긋난다.
  rooms(m, right, 7.52, 21.65, 4, stone, false);
  for (const [a, b] of [[0, 7.52], [21.65, right.L]]) {
    plain(m, right, a, b, 18.04, 83.13, corner);
    for (let i = 1; i < 4; i++) {
      const x = a + (b - a) * i / 4;
      if (!m.fine) {
        block(m, right, x - .043, x + .043, 18.04, 83.13, 0, .01, edge, steel, 'f');
        continue;
      }
      for (let j = 0; j < 21; j++) {
        const y = 18.04 + 65.09 / 21 * j, offset = j % 2 ? -.32 : .21;
        block(m, right, x + offset - .071, x + offset + .071, y, y + 3.082, 0, .025, edge, steel, 'f');
      }
    }
  }
  frame(m, right, 0, right.L, 8, false, stone);
  for (const [i, face] of ff.entries()) {
    if (i < 2) continue;
    if (i === 2) {
      // 동쪽 객실동은 유리의 가로 띠가 좁고 흰 기둥이 굵다.
      const step = face.L / 8;
      glazed(m, face, 0, face.L, 18.04, 83.13, { cols: 8, rows: 21, plane: -.247, tones: glass,
        dark: ['#94a5ae', '#abbec9'], spandrel: 1.446, line: .128, frame: '#354454' });
      for (let k = 0; k <= 8; k++) {
        const u = k * step;
        m.slab(face, Math.max(0, u - .408), Math.min(face.L, u + .408), 18.04, 83.13,
          -.247, .043, stone, k === 0 ? 'fr' : k === 8 ? 'fl' : 'flr');
      }
      if (m.fine) for (let j = 0; j < 21; j++) {
        const y = 18.04 + 65.09 / 21 * j;
        block(m, face, 0, face.L, y, y + 1.396, -.248, -.071, '#a7b4bf', steel, 'ftu');
      }
      plain(m, face, 3.65, face.L, 83.13, 87.27, stone);
      plain(m, face, 0, face.L, 87.27, 94.95, stone);
    } else plain(m, face, 0, face.L, 18.04, 94.95, stone);
    if (face.L > 5) {
      if (i !== 2) joints(m, face, 18.04, 83.13, 21, 8, '#a6afb5');
      m.slab(face, 0, face.L, 87.27, 88.89, 0, .083, stone, 'ftu');
    }
  }
}

// 굽힌 몸의 단면을 잇는다. 가슴과 목의 단면은 등이 기운 각도를 따라 함께 기울인다.
// 작은 삼각형을 표면에서 살짝 띄우면 그 사이로 밝은 철망이 보인다.
function greeting(m) {
  const frame = [], panes = [[], [], []], n = m.fine ? 10 : 5;
  const triangle = (a, b, c, shade) => {
    frame.push(...m.place(a), ...m.place(b), ...m.place(c));
    if (!m.fine) return;
    const [u, v, w] = b.map((x, i) => x - a[i]), [x, y, z] = c.map((x, i) => x - a[i]);
    const normal = [v * z - w * y, w * x - u * z, u * y - v * x];
    const bias = .0045 / Math.hypot(...normal);
    for (const p of [a, b, c]) {
      panes[shade].push(...m.place(p.map((d, i) => .93 * d + .07 * (a[i] + b[i] + c[i]) / 3 + normal[i] * bias)));
    }
  };
  const tube = rows => {
    const rings = rows.map(([x, y, z, rx, rz, t = 0], j) =>
      Array.from({ length: n }, (_, i) => {
        const a = i * 2 * Math.PI / n + (j % 2 ? .29 : 0), dy = Math.sin(a) * rz;
        return [25.69 + x + Math.cos(a) * rx, y - dy * Math.sin(t), z + dy * Math.cos(t)];
      }));
    for (let j = 1; j < rings.length; j++) {
      const lo = rings[j - 1], hi = rings[j];
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        triangle(lo[i], hi[i], hi[k], (2 * i + j) % 3);
        triangle(lo[i], hi[k], lo[k], (i + j) % 3);
      }
    }
    for (const j of [0, rings.length - 1]) {
      const ring = rings[j], [x, y, z] = rows[j], end = [25.69 + x, y, z];
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        triangle(end, ring[j ? k : i], ring[j ? i : k], 1);
      }
    }
  };
  for (const d of [-1, 1]) {
    tube([[d * .21, .334, 4.05, .189, .49], [d * .21, .469, 4.03, .207, .49],
      [d * .205, .61, 3.85, .157, .24], [d * .205, .91, 3.79, .147, .17],
      [d * .195, 1.37, 3.75, .23, .262], [d * .205, 1.96, 3.83, .217, .276],
      [d * .223, 2.52, 3.72, .251, .304], [d * .224, 3.16 + .009 * d, 3.59, .28, .35]]);
    tube([[d * .42, 3.04, 3.26, .115, .135], [d * .48, 3.24, 3.23, .172, .216],
      [d * .57, 3.51, 3.27, .146, .184], [d * .589, 4.05, 3.6, .166, .185, .48],
      [d * .55, 4.55, 4.04, .195, .237, .62], [d * .498, 4.79, 4.23, .19, .204, .72]]);
  }
  tube([[0, 2.87, 3.62, .399, .315], [0, 3.27, 3.61, .521, .402, .08],
    [0, 3.61, 3.7, .48, .32, .34], [0, 4.05, 3.92, .536, .362, .55],
    [0, 4.5, 4.22, .63, .411, .67], [0, 4.81, 4.47, .614, .352, .79],
    [0, 4.945, 4.63, .26, .225, .86], [0, 5.09, 4.805, .195, .21, .86],
    [0, 5.18, 4.92, .31, .37, .87], [0, 5.39, 5.15, .341, .4, .93],
    [0, 5.53, 5.35, .245, .308, .93], [0, 5.6, 5.44, .121, .132, .93]]);
  m.parts.flat(frame, m.fine ? '#c4f4fa' : '#54afc5', { rough: .34, metal: .34, glow: .88 });
  panes.forEach((group, i) => {
    if (group.length) m.parts.flat(group, ['#5cb9d5', '#6dbfd6', '#4dacc8'][i], { ...steel, glow: .32 });
  });
}

const trim = '#7c8287', sill = '#51565e', steelBlue = ['#4d6879', '#566b7c', '#445d71'];
const slab = [[.45, -1.95], [32.15, -1.95], [32.15, -34.8], [0, -34.45]];
function upperLobby(m, stone) {
  const flanks = sides(slab);
  m.floor(slab, 18.04, m.finish('concrete', '#5c6564'));
  soffit(m, slab, 11.18, stone);
  for (const [i, f] of flanks.entries()) {
    const known = i < 3;
    if (known) {
      glazed(m, f, 0, f.L, 12.95, 15.39, { bay: 1.07, rows: 1, plane: 0, spandrel: .16, line: .065,
        tones: ['#314962', '#28415e', '#3d546e'], frame: '#405566' });
    } else plain(m, f, 0, f.L, 12.95, 15.39, stone);
    for (const [y, h, count] of [[11.18, 12.95, 7], [15.39, 18.04, 10]]) {
      plain(m, f, 0, f.L, y, h, stone);
      block(m, f, 0, f.L, y, h, 0, .055, '#62717c', steel, 'f');
      if (!m.fine) continue;
      for (let j = 0; j < count; j++) {
        const low = y + (h - y) / count * j;
        block(m, f, 0, f.L, low, low + .118, .055, .209, '#a0aab1', steel, 'ftu');
      }
      for (let j = 1; j < 22; j++) {
        const u = f.L * j / 22;
        block(m, f, u - .036, u + .036, y, h, .055, .242, '#576775', steel, 'flr');
      }
    }
  }
}

// 삼일대로 쪽 2층 테라스와 원기둥. 유리문은 큰 차양에서 7.52m 들어간다.
function welcome(m, stone) {
  const silver = m.panel('#b9b3ac', .39, .27);
  const ceiling = m.panel('#d1bba8', .42, .26);
  const pavement = m.finish('stone-large', '#b9b7ae', .55, .55);
  const top = .325, x = 17.51, low = 6.26;
  const canopy = rect(x, 29.58, -8.25, -.39);
  const southwest = wall([29.58, -.39], [29.58, -8.25]);
  const side = wall([x, -.6], [x, -7.91]), more = wall([22.18, -7.91], [22.18, -17.21]);
  const foyer = ['#72838d', '#647785', '#84979e'];
  m.box(x, 27.09, -1.2, top, -17.21, .84, pavement);
  // 남측 기둥 앞 보도는 조각상 앞보다 약 14cm 높다.
  m.box(27.09, 32.15, -1.2, .467, -17.21, .84, pavement);
  m.box(x, 29.58, low, 8.08, -8.25, -.39, silver);
  soffit(m, canopy, low, ceiling);
  m.box(29.58, 32.07, low, 7.08, -8.25, -7.82, silver, 'frtu');
  m.box(29.58, 32.07, 6.74, 7.32, -2.49, -2.09, silver, 'frtu');
  shopfront(m, side, 0, side.L, top, low, { bay: 1.04, plane: 0, bar: 2.31, frame: sill, tones: steelBlue });
  shopfront(m, front, x, 22.18, top, low, { bay: 1.26, plane: -7.91, bar: 2.31, frame: sill, tones: foyer });
  shopfront(m, more, 0, more.L, top, low, { bay: 1.23, plane: 0, bar: 2.31, frame: sill, tones: foyer });
  doors(m, front, 20.63, top, -7.88, 2.78, 2.35, { handles: true, trim, frame: '#484c50', glass: foyer });
  m.box(22.18, 32.08, -1.2, low, -22.91, -17.21, m.finish('stone-large', '#857561'), 'fr');
  m.box(22.18, 32.08, low, 8.08, -17.21, -8.25, silver, 'fru');
  shopfront(m, front, x, 22.18, 8.08, 11.18, { bay: 1.31, plane: -7.91, bar: 2.4, frame: sill, tones: foyer });
  shopfront(m, more, 0, more.L, 8.08, 11.18, { bay: 1.62, plane: 0, bar: 2.4, frame: sill, tones: foyer });
  shopfront(m, side, 0, side.L, 8.08, 11.18, { bay: 1.03, plane: 0, bar: 2.4, frame: sill, tones: steelBlue });
  for (const [a, z] of [[23.89, -1.83], [23.89, -7.26], [31.56, -3.38], [31.56, -8.96],
    [31.56, -18.61], [31.56, -26.81]]) {
    const inFront = a < 29;
    const post = (y, h) => m.parts.bar(m.place([a, y, z]), m.place([a, h, z]), .432, '#b8b6ae',
      { sides: m.fine ? 14 : 6, ...steel });
    post(inFront ? top : -.84, inFront ? low : 11.18);
    if (inFront) post(8.08, 11.18);
  }
  for (let i = 0; i < (m.fine ? 8 : 2); i++) {
    const d = m.fine ? .312 : 1.248, z = -13.23 - i * d;
    m.box(26.37, 31.11, top, top + .45 * d * (i + 1), z - d, z, pavement);
  }
  const garden = m.finish('stucco', '#58703f');
  for (const [a, b] of [[12.57, 17.38], [20.15, 26.78]]) {
    m.box(a, b, -1.06, .324, 1.66, 4.68, garden);
    if (b > 20) m.box(26.78, 27.09, -1.06, .635, 1.66, 4.68, pavement);
  }
  lotte(m, front, 24.65, 6.83, -.376, .597, true);
  if (!m.fine) return;
  for (let i = 0; i < 6; i++) {
    const a = .19 + i * 1.178;
    block(m, side, a, a + 1.065, top, 1.84, .016, .04, '#c9c9b9', steel, 'flrt');
  }
  block(m, front, 19.31, 22.14, 2.679, 2.814, -7.87, -7.74, '#d1a76a', steel, 'flrtu');
  block(m, front, 19.44, 22.11, 2.689, 2.71, -7.74, -7.728, '#ffe9af', { glow: 1.25 }, 'f');
  for (const a of [19.25, 22.25]) {
    block(m, front, a, a + .065, top, low, -7.891, -7.752, '#69543f', steel);
  }
  crate(m, 22.27, 24.16, top, top + .43, -13.74, -12.01, '#968674');
  for (const a of [22.64, 23.01, 23.64]) {
    m.parts.bar(m.place([a, top + .43, -12.83]), m.place([a, 1.56, -12.83]), .05, '#64472e', { sides: 5 });
    m.parts.ball([.58, .9, .62], m.matrix([a, 1.68, -12.83]), '#596b3d');
  }
  for (const [f, a, b, d] of [[front, x, 29.58, -.39], [southwest, 0, southwest.L, 0]]) {
    const count = Math.round((b - a) / 1.097);
    block(m, f, a + (f === front ? 0 : .14), b, 9.15, 9.226, d - .14, d - .05, sill, steel, 'ftu');
    block(m, f, a + (f === front ? 0 : .13), b, 8.206, 8.239, d - .124, d - .081, sill, steel, 'ftu');
    for (let j = 0; j < count; j++) {
      const u = a + (b - a) / count * (j + .44);
      block(m, f, u, u + .014, low, 8.08, d, d + .009, '#5c626b', steel, 'f');
      block(m, f, u - .017, u + .023, 8.08, 9.29, d - .114, d - .018, sill, steel, 'flr');
    }
  }
  const lamp = (a, z, y) => m.parts.bar(m.place([a, y - .024, z]), m.place([a, y, z]), .093,
    '#fff4c8', { glow: 1.65, sides: 7, ...steel });
  for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
    const a = 18.29 + i * 1.73, z = -1.04 - j * 1.55;
    if (Math.abs(a - 23.89) > .62 || j !== 4) lamp(a, z, low);
  }
  for (let j = 1; j < 11; j++) {
    const a = x + 1.097 * j, z = -.39 - 1.12 * j;
    crate(m, a - .006, a + .006, low - .012, low - .003, -8.25, -.39, '#897f71');
    if (j < 7) crate(m, x, 29.58, low - .009, low - .002, z - .008, z + .008, '#897f71');
  }
  block(m, front, 25.13, 25.61, 2.26, 2.51, -17.21, -17.19, '#4b4949', steel);
  wordmark(m, front, '362', 25.37, 2.3, -17.185, .151, '#f0e9d5', { depth: .014 });
  crate(m, 22.38, 22.78, .324, 1.78, 3.41, 3.82, '#36383a');
  block(m, front, 22.439, 22.72, .51, 1.67, 3.82, 3.842, '#fff6cc', { glow: 1.89, ...steel });
  for (let i = 0; i < 2; i++) {
    const a = 24.6 + i * 1.66;
    m.parts.bar(m.place([a, .324, 4.19]), m.place([a, .412, 4.19]), .106, '#eafcff',
      { sides: 8, glow: 1.99 });
  }
}

// 동쪽 진입로에서 세븐일레븐 옆 호텔 문을 본다. 수치지도의 좁고 긴 별도 윤곽이 차양이다.
function shopEntrance(m, stone, f) {
  const foot = .139, hood = 3.707, floor = 5.985, back = -1.154;
  const pillar = '#b5aaa0', lintel = '#c6c2bc', brass = '#946152';
  const soft = ['#b4c6be', '#a0b9b2', '#9baea9', '#a4b7b1'], bright = '#fff4da';
  const lobby = ['#607078', '#69787a', '#82959a', '#71878b'];
  const on = (u, y, w) => m.place(m.on(f, u, y, w));
  // 낮은 층 유리문과 기둥 사이로 차양이 이어진다. 보도에서 보이는 문턱도 넣는다.
  m.slab(f, 0, f.L, -1.174, foot, back, .014, stone, 'ft');
  m.slab(f, 0, f.L, foot, floor, back, 0, stone, 'lr');
  m.slab(f, 0, f.L, floor, floor + .07, back, 0, stone, 'u');
  shopfront(m, f, 0, 18.067, foot, floor, { bay: 1.316, plane: back, bar: 2.584,
    frame: '#303b3c', tones: lobby });
  shopfront(m, f, 18.067, 26.84, foot, floor, { bay: 1.079, plane: back, bar: 2.47,
    frame: '#343f42', tones: ['#627879', '#637782', '#738889'] });
  plain(m, f, 26.84, f.L, foot, floor, stone, back);
  glazed(m, f, 0, f.L, floor, 11.18, { cols: 24, rows: 1, plane: 0, frame: '#556467',
    line: .059, spandrel: 1.699, dark: soft, tones: ['#b7d1d4', '#b2c6c8', '#c5dcdd'] });
  if (m.fine) for (let i = 0; i < 24; i++) {
    const a = f.L * i / 24, y = i % 2 === 0 ? 9.858 : 9.065;
    block(m, f, a, a + f.L / 24, y, y + .056, .015, .052, '#575d59', steel, 'f');
  }
  for (const u of [1.79, 10.753, 18.094, 25.541, 30.847]) {
    const low = u === 1.79 || u === 30.847;
    const w = low ? -.524 : -.766;
    m.parts.bar(on(u, foot, w), on(u, low ? floor : hood + .094, w), low ? .401 : .511,
      pillar, { sides: m.fine ? 16 : 6, rough: .62 });
  }
  const hoodWall = wall([23.12, -37.85], [6.43, -37.44]);
  // 동쪽 처마는 객실동과 재료가 다르다. 앞테는 은회색이고 아래는 회갈색이다.
  const edge = m.panel('#e2dcd6', .36, .28), soffitPanel = m.panel('#d1bba8', .42, .26);
  m.slab(hoodWall, 0, hoodWall.L, hood, 3.987, -4.283, 0, edge, 'flrt');
  m.slab(hoodWall, 0, hoodWall.L, hood, 3.987, -4.283, 0, soffitPanel, 'u');
  // 차양 앞의 입체 글자 아래로 뒷받침을 둔다.
  const u = 9.159;
  block(m, hoodWall, 5.973, 11.724, 3.966, 4.397, -.101, -.013, '#c5b8ae', steel, 'flrt');
  lotte(m, hoodWall, u, 4.053, .003, .449, false, ['#b47e69', '#a95d42']);
  if (!m.fine) return;
  const handle = { trim: lintel, frame: '#444844', glass: lobby, handles: true };
  doors(m, f, 13.277, foot, back + .129, 2.352, 2.544, handle);
  doors(m, f, 19.419, foot, back + .134, 1.459, 2.474, handle);
  doors(m, f, 21.881, foot, back + .127, 1.943, 2.46, { ...handle, glass: ['#afa987', '#918d70'] });
  block(m, f, 20.492, 25.118, 2.626, 3.546, back, -1.049, '#201e1a', steel, 'flrtu');
  wordmark(m, f, '7-ELEVEN', 22.821, 2.864, -1.041, .452, bright, { thick: .18, stretch: 1.043, spacing: .189, depth: .029 });
  for (const a of [20.598, 24.495]) {
    for (const [j, color] of ['#ba3024', '#117559', '#e7782f'].entries()) {
      block(m, f, a, a + .476, 2.792 + .22 * j, 2.895 + .22 * j, -1.049, -1.011, color, steel, 'f');
    }
  }
  block(m, f, 16.273, 16.84, 1.456, 2.233, back + .008, back + .087, '#93674e', steel, 'flrt');
  block(m, f, 16.355, 16.761, 1.585, 1.633, back + .1, back + .118, '#6c4e3a', steel, 'f');
  block(m, f, 26.043, 27.512, foot, 3.611, back, back + .099, '#296699', steel, 'fr');
  block(m, f, 27.624, 28.838, foot, floor, back, -.031, '#403f44', steel, 'flr');
  block(m, f, 24.678, 28.629, foot, .542, -.159, 1.108, '#476036', { rough: .87 }, 'flrt');
  for (let j = 1; j < 28; j++) {
    const x = .596 * j;
    block(m, hoodWall, x, x + .014, hood - .011, hood, -4.09, -.164, '#736759', steel, 'u');
  }
  for (let i = 0; i < 8; i++) for (const z of [-.901, -3.337]) {
    const x = 1.184 + 2.052 * i;
    m.parts.bar(m.place(m.on(hoodWall, x, hood - .033, z)), m.place(m.on(hoodWall, x, hood, z)),
      .099, bright, { glow: 1.32, sides: 8 });
  }
  // 새겨진 L의 고리와 꼬리. 낮 사진에서 보이는 갈색 마름모와 분리한다.
  const pts = [], xy = (x, y, z) => m.place(m.on(hoodWall, 6.231 + x, 4.257 + y, z));
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, r = .289 + .028 * Math.cos(a * 4);
    pts.push(xy(Math.cos(a) * r, Math.sin(a) * r, .079));
  }
  const face = [];
  for (let i = 1; i < 23; i++) face.push(...pts[0], ...pts[i], ...pts[i + 1]);
  m.parts.flat(face, brass, steel);
  const path = [[-.061, -.067], [-.018, -.033], [.03, .044], [.034, .132], [.005, .177], [-.048, .183],
    [-.079, .126], [-.072, .037], [-.028, -.082], [.03, -.137], [.089, -.13], [.126, -.063]];
  for (let i = 1; i < path.length; i++) {
    m.parts.bar(xy(...path[i - 1], .092), xy(...path[i], .092), .014, bright, { sides: 5, glow: .93 });
  }
}

function podium(m, stone) {
  const side = wall([0, -34.45], [.45, -.6]), rear = sides(base)[2];
  const returnWall = wall([32.15, -22.91], [32.15, -34.8]);
  plain(m, side, 0, side.L, -1.2, 11.18, stone);
  joints(m, side, .17, 11.18, 4, 12, '#abb1b4');
  plain(m, returnWall, 0, returnWall.L, -1.2, 11.18, stone);
  shopEntrance(m, stone, rear);
  shopfront(m, front, .45, 17.51, -1.2, 5.46, { bay: 1.22, plane: -.6, bar: 3.8,
    frame: '#30363b', tones: ['#253642', '#303c46', '#324756'] });
  glazed(m, front, .45, 17.51, 5.46, 11.18, { rows: 1, cols: 14, plane: -.6, tones: steelBlue,
    spandrel: 1.22, line: .069, frame: '#4b565a' });
  block(m, front, .45, 17.51, 5.46, 6.79, -.565, -.524, '#9aa9ac', steel, 'ftu');
  block(m, front, .45, 17.51, 9.44, 11.18, -.565, -.52, '#92a2a7', steel, 'ftu');
  if (m.fine) {
    for (let i = 0; i < 14; i++) {
      const x = .45 + 1.218 * i;
      block(m, front, x, x + .044, 5.46, 11.18, -.52, -.441, trim, steel, 'flr');
    }
  }
  m.box(.45, 17.51, 11.13, 11.18, -1.95, -.6, stone, 'tu');
  m.box(22.18, 32.08, 8.08, 11.18, -22.91, -17.21, stone, 'fr');
  upperLobby(m, stone);
  welcome(m, stone);
}

export function lotteCityMyeongdong(lib, place) {
  const m = new PanelMason(lib, place), stone = m.panel('#c3ced9', .32, .32);
  podium(m, stone);
  facade(m, stone);
  crown(m, stone);
  greeting(m);
  return m.build('롯데시티호텔 명동');
}
