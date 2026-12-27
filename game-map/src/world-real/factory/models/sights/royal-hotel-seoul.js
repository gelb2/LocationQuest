// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 명동길과 마주한 좁은 끝 벽이 정면이다. 동쪽 별동은 길 안쪽으로 가며 넓어진다.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, grid, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { coolers, drum, plinth, rect, roof, soffit, surface } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const tower = [[0, -3], [14.3, -3], [14.65, -51.25], [.3, -51.25]];
const annex = [[14.8, 0], [20.15, 0], [20.25, -16.75], [25.65, -17.8], [27, -32.75], [15, -32.35]];
export const footprint = [tower, annex];

const sill = 1.26, eave = 4.9, head = 13.47, ledge = 17.84;
const glass = ['#556570', '#3b4347', '#353d3d', '#414b4c'];
const amber = '#ffdc9b', lamp = { rough: .34, metal: .18, glow: 1.2 }, name = 'ROYAL HOTEL SEOUL';

function top(m, stone) {
  const y = 78.84, green = m.finish('concrete', '#578572', .38, .35);
  const house = rect(.75, 13.45, -28.2, -17.6);
  roof(m, tower, y, 79.23, stone, green);
  plinth(m, house, y, 89.75, stone, green);
  coolers(m, 7.25, 12.1, -25.475, -17.775, 89.77, 2.05, 2);
  if (!m.fine) return;
  for (const [x, z, r] of [[2.1, -19.45, 1.09], [3.5, -36.4, .79]]) {
    const base = x < 3 ? 89.75 : y;
    m.parts.bar(m.place([x, base, z]), m.place([x, base + 1.4, z]), r, '#e3e1d5', { sides: 16 });
  }
  for (const z of [-47.5, -33.5]) deck(m, front, 2.35, 12.3, y + .045, z, z + .15, '#96aa99');
  for (const x of [2.35, 12.15]) deck(m, front, x, x + .15, y + .045, -47.35, -33.5, '#96aa99');
  crate(m, 5.9, 6.7, 89.75, 90.35, -27.7, -18.2, '#82998f');
}

// 21층 식당은 객실 위에 둘렀다. 옛 사진의 왕관과 옥탑 상호는 쓰지 않는다.
function rooms(m, stone) {
  const rim = m.finish('metal-cassette', '#42454a');
  const [end, east, north, west] = sides(tower);
  grid(m, east, 0, east.L, ledge, 75.8, {
    cols: 12, rows: 16, w: 2.1, h: 1.56, depth: .24, split: 3,
    sill: .94, storey: 3.62, tones: glass, frame: '#312d29', wall: stone, bandIn: .049, seed: 63,
  });
  for (const f of [end, north, west]) plain(m, f, 0, f.L, ledge, 75.8, stone);
  for (const f of [end, east]) {
    plain(m, f, 0, f.L, 75.8, 76.09, rim);
    glazed(m, f, 0, f.L, 76.09, 78.84, {
      rows: 1, cols: f === end ? 7 : 24, frame: '#383532', line: .11,
      spandrel: .14, tones: ['#7793a2', '#95a5ac', '#708896'], seed: 61,
    });
    plain(m, f, 0, f.L, 78.84, 79.23, rim);
  }
  for (const f of [north, west]) plain(m, f, 0, f.L, 75.8, 79.23, rim);
  top(m, m.finish('concrete', '#867d70'));
}

// 벽돌 한 장씩 엇갈려 비운다. 가로줄과 벽돌 사이를 따로 만들고 안쪽 벽을 물린다.
function grille(m, a, b, y0, y1, columns, rows, brick) {
  const out = 2.35, step = (b - a) / columns, dy = (y1 - y0) / rows;
  const shadow = m.finish('brick', '#402e24');
  plain(m, front, a, b, y0, y1, shadow, m.fine ? out - .138 : out);
  if (!m.fine) return;
  for (let j = 0; j < rows; j++) {
    const y = y0 + j * dy, clear = y + .61 * dy;
    m.slab(front, a, b, clear, y + dy, out - .14, out, brick, 'fu');
    for (let i = 0; i <= columns; i++) {
      const x = a + step * (i - (j % 2 ? .5 : 0));
      const u = Math.max(x, a), v = Math.min(b, x + step * .53);
      if (v > u + .001) plain(m, front, u, v, y, clear, brick, out);
    }
  }
}

function screen(m, brick) {
  for (const [lo, hi] of [[5.43, 6.15], [6.94, 7.98], [10.47, head]]) {
    plain(m, front, -4.84, 19.79, lo, hi, brick, 2.35);
  }
  plain(m, front, -4.84, -4.27, 7.98, 10.47, brick, 2.35);
  plain(m, front, 12.24, 19.79, 7.98, 10.47, brick, 2.35);
  grille(m, -4.27, 12.24, 7.98, 10.47, 59, 18, brick);
  grille(m, -4.84, 19.79, 6.15, 6.94, 146, 8, brick);
  if (m.fine) {
    for (const [lo, hi] of [[5.43, 6.15], [6.94, 7.98], [10.47, head]]) {
      for (let y = lo + .09; y < hi; y += .105) {
        block(m, front, -4.84, 19.79, y, y + .024, 2.351, 2.369, '#8a6953', steel, 'f');
      }
    }
    for (let y = 8.06; y < 10.47; y += .105) {
      block(m, front, 12.24, 19.79, y, y + .024, 2.351, 2.369, '#8a6953', steel, 'f');
    }
  }
  block(m, front, -4.91, 19.86, head - .073, head + .04, 2.09, 2.43, '#584a40', steel, 'flrtu');
}

// 길 앞의 돌 간판은 두 끝이 위로 좁아진다. 앞면 글자는 높은 차양의 글자보다 작다.
function marker(m, ash) {
  const plan = rect(6.82, 15.35, 5.03, 5.88), y = 1.365, upper = 2.57;
  plinth(m, plan, -.4, y, m.finish('stone-large', '#bbb6aa'));
  const low = rect(7.06, 15.08, 5.14, 5.76), cap = rect(7.45, 14.7, 5.14, 5.76);
  for (const [i, f] of sides(low).entries()) {
    const j = (i + 1) % 4;
    m.poly([[low[i], y], [low[j], y], [cap[j], upper], [cap[i], upper]].map(([[x, z], h]) => [x, h, z]),
      ash, [f.nx, 0, f.nz]);
  }
  surface(m, cap, upper, ash);
  if (!m.fine) return;
  wordmark(m, front, name, 8.86, 2.16, 5.777, .135, '#d6d5ca', { spacing: .12, stretch: .93, depth: 0 });
  for (let i = 0; i < 4; i++) {
    const x = 7.793 + i * 2.13;
    const point = h => m.place([x, h, 5.821]);
    m.parts.bar(point(y - .031), point(y + .019), .05, amber, { sides: 8, ...lamp });
  }
  // 둥근 테와 R자.
  const r = .104;
  for (let i = 0; i < 14; i++) {
    const at = a => m.place([7.81 + r * Math.cos(a), 2.227 + r * Math.sin(a), 5.785]);
    m.parts.bar(at(i * Math.PI / 7), at((i + 1) * Math.PI / 7), .012, '#e7e2d4', { sides: 5 });
  }
  wordmark(m, front, 'R', 7.82, 2.152, 5.783, .155, '#e7e2d4', { depth: 0 });
}

function passage(m, brick, ash) {
  const a = -4.94, b = 19.84, lip = 4.55;
  const entry = rect(a, b, -3.66, lip);
  plinth(m, entry, eave, 5.43, m.finish('metal-rib', '#483e39'), m.finish('concrete', '#b4ae9e'));
  soffit(m, entry, eave, m.finish('metal-cassette', '#c09463'));
  wordmark(m, front, name, 7.64, m.fine ? 5.4 : 4.9, m.fine ? lip + .032 : lip - .026, .56, '#edeae1', {
    spacing: .135, stretch: .93, depth: .096, thick: .105,
  });
  block(m, front, a, b, eave, eave + .064, lip, lip + .056, amber, lamp, 'f');
  // 왼쪽 주차 통로 안쪽은 진입로를 사이에 두고 현관보다 깊다.
  const lobby = wall([-.8, -4.56], [18.1, -4.56]);
  shopfront(m, lobby, 0, lobby.L, sill, 4.46, {
    bay: 1.07, frame: '#4f3d30', plane: 0, bar: 2.61, tones: ['#342e26', '#523f31', '#655139', '#312b24'],
  });
  drum(m, front, 3.72, sill, -4.04, 1.01, 3.1, { color: '#53412e', glass: '#40372f' });
  const post = m.finish('stone-large', '#494642'), step = m.finish('stone-large', '#b2ab9c');
  for (const x of [-.27, 6.92, 11.8, 17.56]) {
    plinth(m, rect(x - .49, x + .49, -3.84, -2.82), sill, 4.46, post, null);
    if (!m.fine) continue;
    m.slab(front, x - .55, x + .55, sill, sill + .118, -3.884, -2.76, ash, 'flrt');
    block(m, front, x - .13, x + .13, 2.83, 3.53, -2.82, -2.716, '#564630', steel, 'flrtu');
    block(m, front, x - .093, x + .093, 2.91, 3.45, -2.716, -2.67, amber, lamp, 'flrtu');
  }
  plinth(m, rect(-.87, 18.1, -4.66, 2.36), 4.46, eave, m.finish('metal-cassette', '#966e47'), null);
  soffit(m, rect(-.87, 18.1, -4.66, 2.36), 4.46, m.finish('metal-cassette', '#926f4d'));
  plain(m, front, -4.84, -.8, -2, eave, ash, -9.1);
  plain(m, wall([-.8, -4.56], [-.8, -9.1]), 0, 4.54, -2, eave, brick);
  plain(m, front, 18.1, 19.79, -2, eave, brick, -4.56);
  soffit(m, rect(-4.84, -.8, -9.1, -3.66), eave, brick);
  m.slab(front, -4.84, -4.35, -1.1, eave, -9.1, -2.86, brick, 'fr');
  plain(m, wall([-4.81, -2.86], [-4.81, 2.44]), 0, 5.3, -.86, sill, step);
  // 서쪽 보도에서 계단을 오르면 왼쪽 통로와 차도가 만난다. 도로는 오른쪽이 높다.
  const platform = [[-4.81, 2.44], [19.79, 2.44], [19.78, -4.55], [-.81, -4.55], [-.81, -9.08], [-4.81, -9.08]];
  surface(m, platform, sill, step);
  for (const f of sides(platform).slice(1, 5)) plain(m, f, 0, f.L, -2, sill, step);
  const rise = [[-2.75, .061], [0, .25], [4, .522], [7, .745], [11, .98], [15, 1.22], [19.79, 1.43]];
  for (let i = 1; i < rise.length; i++) {
    const [x, h] = rise[i - 1], [r, y] = rise[i];
    const p = [x, h, 6.18], q = [r, y, 6.18], u = [x, sill, 2.44], v = [r, sill, 2.44];
    m.poly([p, q, u], step, [0, 1, 0]);
    m.poly([q, v, u], step, [0, 1, 0]);
    m.poly([[x, -1, 6.18], [r, -1, 6.18], q, p], step, [0, 0, 1]);
    if (i === 1) m.poly([p, u, [x, -1, 2.44], [x, -1, 6.18]], step, [-1, 0, 0]);
    if (i === rise.length - 1) m.poly([q, v, [r, -1, 2.44], [r, -1, 6.18]], step, [1, 0, 0]);
  }
  plain(m, front, -4.84, -2.75, -.8, sill, step, 2.44);
  for (let i = 0; i < 6; i++) {
    const height = sill - .239 * i, z = 2.44 + .4 * i;
    m.slab(front, -4.84, -2.75, -.7, height, z, z + .4, step, 'flt');
    if (m.fine) block(m, front, -4.77, -2.82, height - .109, height - .04, z + .4, z + .425, amber, lamp, 'f');
  }
  if (m.fine) for (let i = 0; i < 11; i++) {
    const x = a + 1.07 + 2.26 * i;
    for (const [y, z] of [[eave, 3.64], [x < -.87 || x > 18.1 ? eave : 4.46, .94]]) {
      block(m, front, x - .083, x + .083, y - .03, y, z - .08, z + .08, amber, lamp, 'fu');
    }
  }
  if (m.fine) {
    // 낮은 금속판 줄과 높은 줄 사이에 띠 모양 조명이 돈다.
    const seam = (d, x, y, z, depth) => block(m, front, x, y, d - .023, d, z, depth, '#634c39', steel, 'u');
    for (let i = 0; i < 23; i++) {
      const x = a + .635 + i * 1.067;
      seam(eave, x, x + .029, 2.39, 4.54);
      if (x > -.87 && x < 17.99) seam(4.46, x, x + .029, -4.542, 2.36);
    }
    for (const d of [-2.66, -1.37, .13, 1.427]) {
      block(m, front, -.858, 18.08, 4.411, 4.457, d, d + .024, '#6c5443', steel, 'u');
    }
    for (const z of [-2.75, 2.327]) {
      block(m, front, -.817, 18.071, 4.397, 4.458, z, z + .064, amber, lamp, 'fu');
    }
    for (let i = 0; i < 14; i++) {
      const x = -.436 + i * 1.364;
      const point = h => m.place([x, h, -1.82]);
      m.parts.bar(point(4.406), point(4.483), .078, amber, { sides: 8, ...lamp });
    }
  }
  marker(m, ash);
}

function lower(m, brick, stone) {
  const main = [[-4.84, 2.35], [19.79, 2.35], [20.24, -32.41], [15.3, -32.32],
    [15.34, -51.6], [-3.86, -51.6], [-4.84, -47.82]];
  const fourth = [[-.05, -2.93], [14.35, -2.93], [14.46, -14.9], [15.12, -15.1],
    [15.16, -51.4], [-3.65, -51.4], [-4.38, -47.52], [-4.38, -13.3], [.01, -13.3]];
  const ash = m.finish('stone-large', '#454746'), floor = m.finish('concrete', '#66655c');
  const wing = [[19.39, 0], ...annex.slice(1, 5), [19.9, -32.54]];
  plinth(m, wing, -2, 7.36, stone, null);
  roof(m, wing, 6.6, 7.36, ash, m.finish('concrete', '#444a43'), .17);
  const walls = sides(main);
  for (let i = 1; i < walls.length; i++) {
    const f = walls[i];
    if (i === 1) {
      plain(m, f, 0, f.L, eave, head, brick);
      plain(m, f, 6.91, f.L, -2, eave, brick);
    } else if (i === walls.length - 1) {
      plain(m, f, 0, f.L, eave, head, brick);
      plain(m, f, 0, f.L - 5.21, -2, eave, brick);
    } else plain(m, f, 0, f.L, -2, head, brick);
  }
  surface(m, main, head, floor, [fourth]);
  plinth(m, fourth, head, ledge, stone, floor, [tower]);
  screen(m, brick);
  passage(m, brick, ash);
}

export function royalHotelSeoul(lib, place) {
  const m = new Mason(lib, place);
  const stone = m.finish('brick', '#a9a299', .34, .36);
  lower(m, m.finish('brick', '#cea789', .34, .21), stone);
  rooms(m, stone);
  return m.build('로얄호텔서울');
}
