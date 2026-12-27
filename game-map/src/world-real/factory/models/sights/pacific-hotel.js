// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 퇴계로20길 앞 갈림길이 북쪽이다. 길의 경사에 맞춰 입구를 객실동 기준보다 낮춘다.
import { CylinderGeometry } from 'three';
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { arc, block, glazed, plain, shopfront, sides, steel } from './parts-hotel.js';
import { coolers, doors, joints, panels, planter, plinth, rect, reveal, roof, soffit, surface, wrapBand } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const plan = [[11.95, 0], [40.85, 0], [44.05, -9.25], [43.95, -47.1], [32.5, -46.75],
  [32.15, -43.8], [8.3, -43.6], [8.15, -45], [0, -43.25], [.3, -31.4], [9.4, -12.95], [9.75, -6.65]];
const hotel = [...plan.slice(0, 3), [43.98, -21.09]];
const left = plan.slice(-2);
const middle = [...hotel, [38.11, -21.09], [38.11, -42.22], [6.3, -42.22], [6.3, -34.65],
  [1.1, -34.65], [1.1, -30.05], ...left];
const park = [...hotel, [36.14, -21.09], [36.14, -42.22], [11.34, -42.22], [11.34, -25.4],
  [7.25, -25.4], [7.25, -19.2], ...left];
const highPlan = [...hotel, [11.34, -21.09], [9.43, -17.6], ...left];
const top = [...plan.slice(0, 3), [43.99, -17.61], [9.52, -17.61], ...left];
export const footprint = [plan];

// 지름이 큰 원통은 단면의 이음선까지 건물과 함께 돌린다.
function tank(m, x, z, bottom, top, r, end, color, sides, finish) {
  const shell = new CylinderGeometry(end, r, top - bottom, m.fine ? sides : 8);
  m.parts.add(shell, m.matrix([x, (bottom + top) / 2, z]), color, finish);
  shell.dispose();
}

function tower(m, x, z, y) {
  const drum = (r, low, high, color, end = r) => tank(m, x, z, y + low, y + high, r, end, color, 20, steel);
  drum(2.45, 0, 2.05, '#a49a85', 2.73);
  if (!m.fine) return;
  drum(2.74, 2.05, 2.28, '#d6c296');
  drum(1.6, 2.28, 2.38, '#4a4f4c');
  drum(.32, 2.38, 2.56, '#afa894');
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    m.parts.bar(m.place([x, y + 2.45, z]), m.place([x + 1.57 * Math.cos(a), y + 2.45, z + 1.57 * Math.sin(a)]), .1, '#86837a', { sides: 4 });
  }
}

function garden(m, stone) {
  const y = 25.84, floor = m.finish('concrete', '#857d6f', .38, .4);
  roof(m, top, y, crown, stone, floor);
  const terrace = 19.3;
  plinth(m, rect(21.96, 35.95, -42.08, -21.14), terrace, terrace + .41, stone, m.finish('concrete', '#938d7c'));
  plinth(m, rect(11.84, 20.85, -41.7, -21.19), terrace, terrace + 2.48, stone, m.finish('stone-large', '#dbc9ac'));
  plinth(m, rect(6.9, 11.84, -40.7, -35.52), 16.71, terrace + 2.48, stone);
  plinth(m, rect(6.9, 20.85, -40.7, -35.52), terrace + 2.48, terrace + 2.85, stone);
  coolers(m, 13.64, 19, -25.3, -21.78, terrace + 2.48, 1, 2);
  tower(m, 15, -13.3, y);
  tower(m, 21.65, -9.85, y);
  tank(m, 14.06, -8.55, y, y + 1.85, 1.85, 1.85, '#568ab5', 16);
  plinth(m, [[34.15, -5.75], [40.86, -5.75], [40.86, -8.53], [41.6, -8.53],
    [41.6, -15.95], [38.6, -15.95], [38.6, -12.32], [34.15, -12.32]], y, y + 1.95, stone);
  deck(m, front, 27.14, 33.54, y + .049, -17.08, -3.1, '#434e50');
  deck(m, front, 10.6, 26.88, y + .044, -16.85, -3.1, '#676254');
  plinth(m, rect(20.42, 26.67, -17, -13.84), y, y + .86, stone, m.finish('concrete', '#a89772'));
  plinth(m, rect(34.81, 38.49, -15.88, -12.4), y, y + 2.23, stone, m.finish('concrete', '#92b4a4'));
  panels(m, 11.4, 41.9, -20.9, -17.7, y + 1.15, 14, 2, '#566363', '#9fa6a0', .1);
  for (let i = 0; i <= 14; i += m.fine ? 1 : 7) crate(m, 11.4 + 2.17 * i, 11.54 + 2.17 * i, 22.94, y + 1.15, -20.9, -17.7, '#878982', steel, null);
  if (!m.fine) return;
  for (const x of [21.96, 35.68]) {
    crate(m, x, x + .27, terrace + .41, terrace + 1.35, -42.08, -21.14, '#c7b79a');
  }
  for (const z of [-42.08, -21.39]) {
    crate(m, 22.23, 35.68, terrace + .41, terrace + 1.35, z, z + .25, '#c7b79a');
  }
  for (const z of [-34.67, -27.52, -21.78]) {
    crate(m, 33.89, 35.21, terrace + .41, terrace + .6, z - .97, z, '#d8caaf');
  }
  for (const [x, z] of [[25, -38.5], [30.7, -38], [27, -33.4], [25.1, -28.8], [30.6, -29], [26.7, -23.6], [32.7, -23.7]]) {
    planter(m, x, terrace + .41, z, 2.25, .72, x * z);
  }
}

const ice = '#d4dbdc', gold = '#e2ba71', lamp = { glow: 1.26, rough: .34, metal: .25 };
const tones = ['#7c9aab', '#84a0b1', '#6e8796', '#9dadaf'];
const shade = ['#3c3535', '#443832', '#2d3743', '#50423a'];
const width = 28.9, band = 12.57, crown = 26.87;
const inner = 1.66, paving = -1.99, lip = 7.43;

function emblem(m, x, y, z, r, color, black) {
  const at = (u, v, w) => m.place([x + r * u, y + r * v, z + w]);
  m.parts.bar(at(0, 0, 0), at(0, 0, .078), r, black, { sides: m.fine ? 24 : 10, ...steel });
  if (!m.fine) return;
  for (let i = 0; i < 24; i++) {
    const edge = a => at(.93 * Math.cos(a), .93 * Math.sin(a), .095);
    m.parts.bar(edge(i * Math.PI / 12), edge((i + 1) * Math.PI / 12), .06 * r, color, { sides: 5, ...steel });
  }
  const path = [[-.68, -.31], [-.49, -.32], [-.31, -.19], [-.13, .29], [0, .45],
    [.17, .42], [.33, .09], [.48, -.16], [.67, -.17]];
  for (let i = 1; i < path.length; i++) {
    m.parts.bar(at(...path[i - 1], .118), at(...path[i], .118), .115 * r, color, { sides: 6, ...steel });
  }
}

function nameBoard(m, tile) {
  const plan = rect(10.92, 26.92, -6.41, -4.67);
  const board = m.finish('metal-rib', '#463c40'), f = sides(plan)[0];
  plinth(m, plan, 25.84, 31.85, tile, null);
  joints(m, f, crown, 31.85, 5, 10, '#8c7365');
  plinth(m, plan, 31.85, 35.25, board, board);
  if (m.fine) for (let i = 0; i < 88; i++) {
    const x = .05 + i * .182;
    block(m, f, x, x + .037, 31.85, 35.25, 0, .056, '#897c79', steel, 'fr');
  }
  block(m, f, -.06, 16.06, 35.16, 35.29, -.4, .11, '#a2998a', steel);
  wordmark(m, f, 'PACIFIC HOTEL', 8, 33.42, m.fine ? .055 : .011, 1.094, '#eeeade', {
    stretch: 1, thick: .13, spacing: .146, depth: .189,
  });
}

// 4~8층은 위아래로 흰 테가 있다. 두 짝 유리가 달린 객실 일곱 칸과 왼쪽 판벽을 구분한다.
function rooms(m, tile) {
  const [f, right] = sides(top), left = sides(top).at(-1);
  const brown = m.finish('metal-cassette', '#553f3d'), white = m.finish('metal-cassette', ice);
  const pitch = (crown - band) / 5;
  for (let j = 0; j < 5; j++) {
    const base = band + j * pitch, low = base + .7, high = low + 1.125;
    plain(m, f, 0, width, base, low, tile);
    plain(m, f, 0, width, high, base + pitch, tile);
    if (m.fine) {
      for (let i = 0; i < 7; i++) {
        const x = 5.89 + i * 3.55;
        const l = x - .845, r = x + .845;
        plain(m, f, i ? x - 2.705 : 0, l, low, high, brown);
        if (i === 6) plain(m, f, r, width, low, high, brown);
        reveal(m, f, l, r, low, high, -.163, 0, brown);
        const split = l + .992;
        block(m, f, l, r, low, high, -.26, -.163, '#342e2c', steel, 'f');
        block(m, f, l + .041, split - .042, low + .047, high - .047, -.163, -.139, tones[(j * 7 + i) % 4], { rough: .13, metal: .37, glow: -.22 }, 'f');
        block(m, f, split + .034, r - .036, low + .047, high - .047, -.163, -.139, shade[(j + i) % 4], { rough: .23, metal: .3, glow: -.29 }, 'f');
      }
      for (let i = 1; i <= 27; i++) {
        const x = width * i / 28;
        for (const [a, b] of [[base, low], [high, base + pitch]]) {
          block(m, f, x - .014, x + .014, a, b, 0, .028, '#8d806b', steel, 'f');
        }
      }
    } else {
      plain(m, f, 0, width, low, high, brown);
      for (let i = 0; i < 7; i++) {
        const x = 5.89 + i * 3.55;
        block(m, f, x - .8, x + .81, low, high, 0, .05, tones[(i + j) % 4], steel, 'f');
      }
    }
    for (const [face, a, b] of [[right, 0, 5.35], [left, left.L - 4.6, left.L]]) {
      plain(m, face, a, b, base, low, tile);
      plain(m, face, a, b, low, high, brown);
      plain(m, face, a, b, high, base + pitch, tile);
    }
    for (const y of [low - .102, high]) wrapBand(m, [left, f, right], y, y + .101, .074, white);
  }
  plain(m, right, 5.35, right.L, band, crown, tile);
  plain(m, left, 0, left.L - 4.6, band, crown, tile);
  wrapBand(m, [left, f, right], crown - .39, crown, .082, white);
  nameBoard(m, tile);
}

// 갈림길에서 오른쪽으로 접힌 커피점, 반대쪽으로는 길을 따라 두 줄의 작은 창이 남는다.
function lane(m, f, tile) {
  const dark = m.finish('metal-cassette', '#584d43');
  const edge = 16.96, end = 19.66;
  plain(m, f, 0, edge, -3.7, 3.68, tile);
  plain(m, f, end, f.L, -3.7, 3.68, tile);
  reveal(m, f, edge, end, -3.7, 3.68, -.67, 0, dark);
  plain(m, f, edge, end, -3.7, 3.68, dark, -.67);
  let prev = 3.68;
  const windows = [[10.69, 11.97], [12.94, 14.09], [17.35, 19.31]];
  for (const [y, h, count] of [[5.2, 1.13, 3], [8.13, 1.1, 3], [10.34, .59, 2]]) {
    plain(m, f, 0, f.L, prev, y, tile);
    let l = 0;
    for (const [a, b] of windows.slice(0, count)) {
      plain(m, f, l, a, y, y + h, tile);
      const d = m.fine ? -.18 : 0;
      if (m.fine) reveal(m, f, a, b, y, y + h, d, 0, tile);
      block(m, f, a, b, y, y + h, d - .05, d, '#383d3e', steel, 'f');
      if (m.fine) block(m, f, a + .08, b - .08, y + .075, y + h - .075, d, d + .013, '#465561', { rough: .17, glow: -.28 }, 'f');
      l = b;
    }
    plain(m, f, l, f.L, y, y + h, tile);
    prev = y + h;
  }
  plain(m, f, 0, f.L, prev, band, tile);
  joints(m, f, -2.8, 3.56, 4, 12, '#948373');
}

// 낮 사진과 밤 사진에 모두 남은 가는 깃대 열한 개. 접힌 천에서 드러나는 색만 칠한다.
function flags(m) {
  if (!m.fine) return;
  const red = '#b3433d', white = '#e2e3da', navy = '#334869', blue = '#225d99';
  const colors = [[red, white, navy], [blue, white, red], [navy, blue, white], [red, white, red],
    [navy, red, white], [white, navy, white], [red, white, red], [white, red, navy],
    [white, '#359060', red], [red, red, red], ['#2f302e', red, '#e5b73b']];
  for (const [i, cloth] of colors.entries()) {
    const x = 21.121 + i * 1.18, y = 14.677;
    m.parts.bar(m.place([x, 12.5, .598]), m.place([x, y + .17, .598]), .028, '#b6b8bc', { sides: 6, ...steel });
    const dx = i % 3 === 1 ? .25 : -.276;
    for (const [j, color] of cloth.entries()) {
      const a = y - j * .315, b = a - .315;
      const strip = (u, h) => [x + dx * (u + .3 * (y - h)), h + u * .132, .6 + .266 * u];
      const p = [strip(0, a), strip(.92, a), strip(.92, b), strip(0, b)];
      const order = [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2];
      m.parts.flat(order.flatMap(k => m.place(p[k])), color, { rough: .94 });
    }
  }
}

function ribbons(m, tile) {
  flags(m);
  // 굽은 양끝은 창 앞에 선 둥근 밤색 기둥을 따라 돈다.
  const path = [[9.18, -6.97], ...arc(11.4, .14, .62, 165, 90, 6), ...arc(41.95, .14, .62, 90, 15, 6), [43.98, -8.62]];
  const loop = [...path, [42.4, -8.47], [40.74, -.067], [12.04, -.067], [9.97, -6.91]];
  const faces = sides(loop).slice(0, path.length - 1), f = faces[7];
  const white = m.finish('metal-cassette', '#dfdfd9'), dark = m.finish('metal-cassette', '#5a423a');
  for (const g of faces) {
    for (const [lo, hi] of [[2.24, 3.88], [5.58, 8.13], [9.64, band]]) {
      plain(m, g, 0, g.L, lo, hi, tile);
    }
    if (g !== f) {
      for (const low of [3.88, 8.13]) plain(m, g, 0, g.L, low, low === 3.88 ? 5.58 : 9.64, dark);
    }
  }
  soffit(m, loop, 2.24, dark);
  surface(m, loop, band, tile);
  for (const [lo, hi] of [[2.24, 3.88], [5.58, 8.13], [9.64, band]]) {
    joints(m, f, lo, hi, lo > 9 ? 3 : 2, 16, '#937e69', { line: .034 });
    wrapBand(m, faces, lo, lo + .17, .051, white);
  }
  wrapBand(m, faces, band - .21, band, m.fine ? .127 : .059, white);
  for (const [lo, hi] of [[3.88, 5.58], [8.13, 9.64]]) {
    glazed(m, f, 0, f.L, lo, hi, {
      cols: 16, rows: 1, spandrel: .107, tones, plane: -.23, frame: '#47362f', line: .085, seed: 73,
    });
    reveal(m, f, 0, f.L, lo, hi, -.23, 0, dark);
    for (let i = 0; i < 9; i++) {
      const x = 11.38 + i * f.L / 8;
      m.parts.bar(m.place([x, lo, .52]), m.place([x, hi, .52]), .385, '#573e37', { ...steel, sides: m.fine ? 14 : 6 });
    }
  }
  emblem(m, 17.86, 11.15, .779, .467, '#423d2f', '#c1b38e');
  wordmark(m, front, '퍼시픽호텔', 21.28, 10.68, m.fine ? .788 : .768, .853, '#38352c', { spacing: .18, thick: .15, depth: .122, finish: steel });
}

// 퇴계로20길에서 보이는 밤색 천장, 가운데 유리 지붕과 별도로 선 두 기둥.
function gate(m) {
  const brown = m.finish('metal-rib', '#543c34'), frame = m.finish('metal-cassette', '#222629');
  const trim = m.finish('metal-cassette', '#a38963'), a = 16.78, b = 28.64, z = lip;
  const l = 19.6, r = 25.78, u = 22.71;
  const outer = rect(a, b, .17, z), sky = rect(19.86, 25.59, .89, 6.34);
  surface(m, outer, 2.62, frame, [sky]);
  for (const f of sides(outer)) plain(m, f, 0, f.L, inner, 2.62, brown);
  for (const f of sides(sky)) plain(m, f, 0, f.L, inner, 2.62, frame);
  const bottom = m.finish('metal-rib', '#4c372a');
  for (const panel of [rect(a, b, .17, .89), rect(a, b, 6.34, z), rect(a, 19.86, .89, 6.34), rect(25.59, b, .89, 6.34)]) {
    soffit(m, panel, inner, bottom);
  }
  deck(m, front, 19.86, 25.59, 2.58, .89, 6.34, '#698486');
  if (m.fine) {
    deck(m, front, 19.86, 25.59, 2.53, .89, 6.34, '#566961', { rough: .23, glow: -.45 }, -1);
    for (let i = 0; i < 7; i++) {
      const x = 19.86 + .955 * i;
      block(m, front, x - .043, x + .043, inner + .03, 2.55, .89, 6.34, '#4c3f38', steel, 'lru');
    }
    for (let i = 1; i < 6; i++) {
      const w = .89 + 5.45 * i / 6;
      block(m, front, 19.86, 25.59, inner, 2.55, w - .045, w + .045, '#594b3c', steel, 'fu');
    }
    for (const x of [a + .3, l - .27, r + .32, b - .4]) for (let i = 0; i < 8; i++) {
      const w = .74 + i * .863;
      block(m, front, x - .06, x + .06, inner - .04, inner, w - .06, w + .06, '#ffdf9f', lamp, 'fu');
    }
  }
  // 박공 양옆과 빗면. 삼각형 뒤도 막아 지붕에서 내려다볼 때 앞 글자가 비치지 않는다.
  m.slab(front, l, r, inner, 2.62, z, z + .138, frame, 'flr');
  const cap = [[l, 2.62], [r, 2.62], [u, 3.31]];
  for (const [w, n] of [[z + .138, 1], [z - .31, -1]]) {
    m.sheet(front, cap.map(([x, y]) => [x, y, w]), frame, [0, 0, n]);
  }
  for (const x of [l, r]) {
    m.poly([[x, 2.62, z - .31], [u, 3.31, z - .31], [u, 3.31, z + .138], [x, 2.62, z + .138]], trim, [0, 1, 0]);
  }
  block(m, front, a - .026, b + .026, inner, inner + .055, z + .001, z + .167, '#ae946c', steel, 'flrtu');
  emblem(m, u, 2.792, z + .138, .285, gold, '#353231');
  wordmark(m, front, 'PACIFIC HOTEL', u, 1.938, z + .153, .393, gold, { spacing: .16, thick: .13, stretch: .95 });
  for (const x of [19.09, 26.67]) {
    const at = y => m.place([x, y, 2.2]);
    const make = (bottom, top, radius, color) => m.parts.bar(at(bottom), at(top), radius, color, { ...steel, sides: m.fine ? 16 : 8 });
    make(-3.52, paving + .12, .668, '#71523a');
    make(paving + .12, inner - .17, .392, '#654c3a');
    make(inner - .17, inner, .593, '#a0794f');
    if (m.fine) {
      for (let i = 0; i < 8; i++) {
        const phi = i * Math.PI / 4;
        const point = y => m.place([x + .409 * Math.cos(phi), y, 2.2 + .409 * Math.sin(phi)]);
        m.parts.bar(point(paving + .12), point(inner - .17), .023, '#ffe5bc', { ...lamp, sides: 5 });
      }
    }
  }
  if (!m.fine) return;
  for (const [x, anchor] of [[l, 19.17], [r, 25.14]]) {
    block(m, front, anchor - .14, anchor + .14, 6.53, 6.8, .76, .88, '#363c38');
    m.parts.bar(m.place([anchor, 6.6, .88]), m.place([x, 2.62, z]), .027, '#7a746c', { ...steel, sides: 6 });
  }
}

function cafeSign(m, a, b, w, y, h) {
  const centre = (a + b) / 2 - (h > .3 ? 3.25 : -1.54);
  const panel = m.finish('metal-cassette', '#282630');
  m.slab(front, a, b, y - .36 * h, y + 1.45 * h, .015, w, panel, 'flrtu');
  const style = { thick: .19, stretch: 1.08, spacing: .158, depth: .084 * h, finish: lamp };
  wordmark(m, front, 'EDIYA COFFEE', centre, y, w + .014, h, '#f4fcfe', style);
  if (!m.fine) return;
  for (const v of [y - .245 * h, y + 1.228 * h]) {
    block(m, front, a + .103, b - .103, v, v + .04 * h, w + .009, w + .027, '#646769', steel, 'f');
  }
}

function lobby(m, tile) {
  const beige = m.finish('stone-large', '#a88a6a');
  plain(m, front, 11.95, 40.85, -3.7, paving, tile);
  const gateTones = ['#aa884a', '#725335', '#c09d56', '#936732'];
  shopfront(m, front, 11.95, 17.5, paving, 2.24, { tones: shade, plane: 0, bay: .96 });
  shopfront(m, front, 17.5, 28.56, paving, 2.24, { tones: gateTones, plane: 0, bay: .95, bar: 2.71 });
  doors(m, front, 22.75, paving, .011, 3.76, 2.96, {
    frame: '#6f583e', trim: '#bd9d65', handles: true, glass: ['#79552d', '#9d7848'], lip: .236,
  });
  shopfront(m, front, 28.56, 40.85, paving, 2.24, { tones, plane: 0, bay: .96, frame: '#332822' });
  cafeSign(m, 28.69, 42.3, 1.65, 2.364, .521);
  cafeSign(m, 35.25, 42.39, 2.45, 2.044, .256);
  const shadePanel = m.finish('metal-rib', '#37373a');
  m.slab(front, 28.58, 35.28, 1.26, 1.94, .031, 1.54, shadePanel, 'flrtu');
  m.slab(front, 35.28, 42.37, 1.65, 1.94, .032, 2.41, m.finish('metal-cassette', '#36393b'), 'flrtu');
  m.slab(front, 17.21, 28.68, -3.7, paving, .003, 1.97, beige, 'flrt');
  for (let i = 0; i < 5; i++) {
    const y = paving - i * .196, z = 1.97 + .34 * i;
    m.slab(front, 17.2, 28.69, -3.71, y, z, z + .34, beige, 'flrt');
    if (m.fine) block(m, front, 17.23, 28.66, y - .069, y - .032, z + .34, z + .372, '#d1a676', lamp, 'f');
  }
  gate(m);
}

// 객실동 정면과 양옆 두 모서리는 창을 낸 벽이다. 뒤로 물러나는 각 단은 여기서 따로 닫는다.
function steps(m, stone) {
  const floor = m.finish('concrete', '#968673');
  const lower = sides(plan);
  plain(m, lower[1], 0, lower[1].L, -3.7, band, stone);
  plain(m, lower.at(-1), 0, lower.at(-1).L, -3.7, band, stone);
  for (let i = 2; i < lower.length - 1; i++) {
    const f = lower[i];
    if (i === 9) lane(m, f, stone);
    else plain(m, f, 0, f.L, -3.7, band, stone);
  }
  for (const [ring, low, high] of [[middle, band, 16.71], [park, 16.71, 19.3], [highPlan, 19.3, 22.94], [top, 22.94, crown]]) {
    for (const f of sides(ring).slice(2, -1)) plain(m, f, 0, f.L, low, high, stone);
    if (ring !== top) surface(m, ring, high, floor);
  }
  surface(m, plan, band - .012, floor);
}

export function pacificHotel(lib, place) {
  const m = new Mason(lib, place), tile = m.finish('stone-large', '#c6b397', .31, .25);
  const stone = m.finish('stone-large', '#b6afa1', .44, .32);
  steps(m, stone);
  rooms(m, tile);
  ribbons(m, tile);
  garden(m, stone);
  lobby(m, tile);
  return m.build('퍼시픽호텔');
}
