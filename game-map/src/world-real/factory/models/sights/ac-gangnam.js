// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 도로 쪽 낮은 식당과 같은 방향으로 꺾인 객실동 사이에 옥상 정원이 놓인다.
import { Mason } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { block, glazed, grid, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, drum, plinth, rect, roof, soffit, surface, wrapBand } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const main = [[0, 0], [26.4, 0], [35.05, -10.45], [18.55, -25], [9.7, -24.2], [5.3, -28.05], [.85, -28.2]];
export const footprint = [main];

const gate = [18.698, -25.205], end = [6.06, -28.273], tip = [.683, -28.312];
const base = [main[0], main[1], [35.33, -10.186], gate, [.76, -25.096]];
const tower = [[.18, -.47], [24.78, -.47], [30.78, -6.992], end, tip];
const nose = wall(end, tip), lobby = wall(base[3], base[4]);
const step = -.32, lintel = 8.322, high = 9.97;
const warm = { glow: 1.2, rough: .35, metal: .21 };
const brass = '#e4c579', ice = '#f5f5ee', shade = '#1d2530';
const lobbyGlass = ['#455561', '#46596a', '#4a5b69', '#455968'];
const reflection = ['#677e99', '#708ca9', '#5877a1', '#8b9fb5'];

function skyline(m, stone) {
  const y = 68.4, diagonal = sides(tower)[2];
  for (const g of sides(tower)) plain(m, g, 0, g.L, y, 69.5, stone);
  roof(m, tower, y, 69.5, stone, m.finish('concrete', '#686e65'));
  deck(m, diagonal, 1.45, diagonal.L - 1.22, y + .065, -4.85, -.9, '#454e51');
  plinth(m, rect(2.35, 8.5, -15.5, -2.3), y, 71.28, stone, m.finish('concrete', '#bbb6a8'));
  coolers(m, 10.3, 18, -10.3, -2.2, y, 1.7, 3);
  coolers(m, 2.5, 8.65, -23.5, -16.55, y, 1.75, 3);
}

function rooms(m, stone, streak) {
  const [back, east, f, sign, west] = sides(tower);
  const pitch = 2.855, height = 9.22 + pitch * 18;
  for (const g of [back, east, west]) plain(m, g, 0, g.L, 8.506, 68.4, stone);
  plain(m, f, 0, f.L, 8.506, 9.22, stone);
  // 작은 창 두 칸과 그 옆의 넓은 창. 위아래 돌띠가 끝의 짧은 벽까지 이어진다.
  const split = f.L - 6.09;
  const opts = { rows: 18, storey: pitch, wall: stone, band: streak, tones: reflection, frame: shade };
  grid(m, f, 0, split, 9.22, height, { ...opts, seed: 102, cols: 8, split: 1,
    ends: [.27, 0], sill: .31, h: 2.23, w: 2.39, line: .046, depth: .255 });
  grid(m, f, split, f.L, 9.22, height, { ...opts, seed: 104, cols: 2,
    ends: [.04, 1.67], sill: .655, h: 1.87, w: 1.112, line: .044, depth: .073 });
  plain(m, f, 0, f.L, height, 68.4, stone);
  plain(m, sign, 0, sign.L, 8.506, 68.4, stone);
  if (m.fine) {
    for (let j = 0; j <= 18; j++) {
      const y = 9.38 + pitch * j;
      m.slab(f, 0, f.L, y - .34, y + .156, 0, .037, streak, 'ftu');
      m.slab(sign, 0, sign.L, y - .34, y + .156, 0, .037, streak, 'ftu');
    }
    const bay = (split - .27) / 8;
    for (let i = 0; i < 8; i++) {
      const c = .27 + bay * (i + .5);
      for (let j = 0; j < 18; j++) {
        const y = 9.53 + pitch * j;
        for (const x of [c - .793, c + .793]) {
          block(m, f, x - .042, x + .042, y, y + 2.23, -.245, -.128, '#202933', steel, 'flr');
        }
      }
    }
  }
  skyline(m, stone);
}

function corner(m, stone, streak) {
  // 대형 간판 아래에 두 돌기둥을 세워 사이로 뒤 식당의 창이 보인다.
  const strip = rect(.683, 4.122, -28.312, -25.03);
  plinth(m, strip, 3.58, 8.506, stone, null);
  soffit(m, strip, 3.58, stone);
  for (const [a, b] of [[.683, 1.765], [3.183, 4.122]]) plinth(m, rect(a, b, -28.312, -25.03), -1.76, 3.58, stone, null);
  for (const h of [4.56, 7.381]) m.slab(nose, 1.942, nose.L, h, h + .517, 0, .051, streak, 'ftu');
  const c = 2.749;
  block(m, nose, c - 1.78, c + 1.78, 9.61, 13.35, .01, .17, '#135969', steel, 'flrtu');
  block(m, nose, c - 1.78, c + 1.78, 9.61, 10.35, .17, .195, '#8f949f', steel, 'ft');
  wordmark(m, nose, 'AC', c, 11.573, .176, 1.21, ice, { stretch: 1.36, spacing: .07, thick: .081, depth: .122 });
  if (m.fine) {
    wordmark(m, nose, 'HOTELS', c, 10.878, .183, .389, ice, { spacing: .245, stretch: 1.24, thick: .126 });
    wordmark(m, nose, 'MARRIOTT', c, 9.798, .202, .376, ice, { spacing: .116, stretch: 1.015, serif: true });
  }
}

function restaurant(m, stone, streak) {
  const [back, east, side, f, west] = sides(base);
  for (const g of [back, east, west]) plain(m, g, 0, g.L, -1.8, high, stone);
  for (const g of [f, side]) {
    const cols = g === f ? 14 : 18;
    plain(m, g, 0, g.L, -1.8, step, stone);
    const ribbons = [
      [step, 2.536, lobbyGlass], [2.536, 3.992, ['#718795', '#788d99', '#748996']],
      [3.992, 4.996, ['#736f96', '#636b8b', '#838299']],
      [4.996, 7.934, g === f ? ['#9eb6cb', '#96b2c6', '#9fb7ca', '#9cb3c7'] : reflection],
      [7.934, lintel, ['#acb8be', '#c3cdd2']],
    ];
    for (const [a, b, tones] of ribbons) glazed(m, g, 0, g.L, a, b, { cols, rows: 1, tones, frame: shade,
      spandrel: 0, line: .099, seed: 9 + a * 6, finish: { rough: .16, metal: .35, glow: a < 3 || a === 4.996 ? -.72 : 0 } });
    if (m.fine) {
      for (let i = 0; i <= cols; i++) {
        const u = g.L * i / cols;
        block(m, g, u - .048, u + .048, step, lintel, -.04, .102, '#252e36', steel, 'flr');
      }
      for (const h of [2.536, 3.992, 4.996, 7.934]) block(m, g, 0, g.L, h - .033, h + .033, -.03, .126, shade, steel, 'ftu');
    }
  }
  const b = 9.045;
  const front = [side, { ...f, L: b }];
  for (const g of front) plain(m, g, 0, g.L, lintel, high, stone);
  plain(m, f, b, f.L, lintel, 8.509, stone);
  wrapBand(m, front, lintel, high - .126, .075, stone);
  wrapBand(m, front, lintel + .406, high - .227, .131, streak);
  wrapBand(m, front, high - .162, high, .271, stone);
  const returned = [[35.33, -10.186], gate, [9.653, -25.15], [9.718, -24.734], [18.44, -24.77], [35.033, -9.89]];
  surface(m, returned, high, stone);
  soffit(m, returned, lintel, stone);
  const inside = wall(returned[3], returned[4]);
  plain(m, inside, 0, inside.L, 9.067, high, stone);
  const inner = wall(returned[4], returned[5]);
  plain(m, inner, 0, inner.L, 9.067, high, stone);
  surface(m, base, 9.067, stone);
  soffit(m, tower, 8.506, stone);
  if (m.fine) {
    for (const x of [1.735, 7.038, 11.28]) block(m, f, x - .274, x + .274, 5.04, 7.889, .03, .149, '#a2b8c7', steel, 'flr');
    for (let j = 0; j < 6; j++) {
      const x = 3.28 + j * 2.635;
      block(m, f, x, Math.min(f.L, x + 1.044), 5.318, 5.443, .033, .162, '#605147', steel, 'ft');
    }
  }
  drum(m, f, 2.72, step, .234, 1.084, 2.977, { glass: '#3b474f', color: '#2e2e31', crown: .225 });
  doors(m, f, 5.106, step, .04, 2.512, 2.936, { glass: ['#47565b', '#526069'], trim: '#26272b', handles: true, lip: .147 });
}

function canopy(m) {
  const f = lobby, out = 5.38;
  const at = (u, y, w) => m.place(m.on(f, u, y, w));
  const rod = (p, q, r) => m.parts.bar(at(...p), at(...q), r, '#4b5461', { sides: m.fine ? 10 : 6, ...steel });
  for (const x of [1.078, 6.749]) {
    rod([x, -1.165, 3.84], [x, 5.041, 3.84], .194);
    if (m.fine) {
      rod([x, step, 3.84], [x, step + .092, 3.84], .228);
      for (const a of [-.663, .663]) {
        rod([x, 5.009, 3.84], [x + a, 4.417, out], .019);
        rod([x, 5.009, 3.84], [x + a, 4.417, .23], .02);
      }
    }
  }
  const left = .411, right = 7.443, frame = '#343538', steelBlue = '#80999f';
  for (const z of [.16, 1.911, 3.84, out]) block(m, f, left, right, 4.168, 4.368, z - .123, z, frame, steel, 'flrtu');
  for (let i = 0; i <= (m.fine ? 7 : 1); i++) {
    const u = left + (right - left) * i / (m.fine ? 7 : 1);
    block(m, f, u - .045, u + .045, 4.191, 4.398, .087, out + .014, '#46484b', steel, 'flrtu');
  }
  deck(m, f, left, right, 4.43, .097, out + .312, steelBlue, { rough: .094, metal: .52 });
  deck(m, f, left, right, 4.413, .097, out + .312, '#c9d1cd', steel, -1);
  block(m, f, left, right, 3.594, 3.77, out - .147, out + .091, '#373434', steel, 'flrtu');
  for (const x of [left + .11, 3.94, right - .118]) block(m, f, x - .039, x + .039, 3.76, 4.188, out - .089, out + .006, frame, steel, 'flr');
  wordmark(m, f, 'AC HOTEL GANGNAM', 3.952, 3.582, out + .098, .475, ice,
    { spacing: .147, thick: .126, stretch: 1.04, depth: .13, edge: '#9d917a', finish: warm });
  const post = wall([6.03, -30.18], [6.03, -31.92]);
  block(m, post, 0, post.L, -1.41, .512, -.134, .137, '#a2a0a2', steel, 'flrt');
  block(m, post, 0, post.L, .512, 5.25, -.128, .116, '#125765', steel, 'flrt');
  block(m, post, post.L - .042, post.L + .016, .508, 5.251, -.045, .143, '#84c3cc', warm, 'flrt');
  if (m.fine) {
    const rotated = { fine: true, parts: m.parts, place: p => m.place(p),
      on: (face, s, y, v) => m.on(face, .496 + y, 4.823 - s, v) };
    wordmark(rotated, post, 'AC', .739, 0, .122, .73, ice, { spacing: .088, stretch: 1.15 });
    wordmark(rotated, post, 'HOTELS', 2.698, .219, .122, .266, ice, { spacing: .256, stretch: 1.29, thick: .14 });
    wordmark(m, post, 'MARRIOTT', post.L / 2, .238, .151, .139, ice);
  }
}

// 길 쪽에서 본 세 조형물. 몸 안이 비도록 한 바퀴 두른 띠를 만들고 가장자리에 가는 등 두 줄을 붙인다.
function sculpture(m, origin, tangent, height, arm, color) {
  const [ox, y0, oz] = origin, [tx, tz] = tangent;
  const strip = [[-.098, .91], [-.067, .939], [-.102, .99], [-.019, 1.022], [.036, 1.012],
    [.068, .967], [.014, .925], [.079, .922], [.325, arm === 1 ? .886 : 1.028],
    [.367, arm === 1 ? .854 : 1.015], [.34, arm === 1 ? .841 : .976], [.094, .861],
    [.073, .786], [.104, .572], [.212, .056], [.179, .018], [.135, .021], [.084, .236],
    [0, .586], [-.137, .034], [-.183, .009], [-.22, .048], [-.163, .332],
    [-.076, .734], [-.09, .843], [-.145, .88],
    ...(arm === 1 ? [[-.247, .596], [-.317, .523], [-.253, .633], [-.194, .872]]
      : [[-.319, arm ? .99 : 1.014], [-.324, arm ? 1.009 : 1.039], [-.27, arm ? .991 : 1.032]])];
  const path = strip.map(([x, y]) => [x * height, y * height]);
  const at = (i, a) => {
    const [x, y] = path[i], [p, q] = path[(i + path.length - 1) % path.length], [r, s] = path[(i + 1) % path.length];
    const d = Math.hypot(s - q, r - p), offset = .112 * Math.sin(a), z = .131 * Math.cos(a);
    const u = x + offset * (s - q) / d;
    return m.place([ox + u * tx - z * tz, y0 + y - offset * (r - p) / d, oz + u * tz + z * tx]);
  };
  const sections = m.fine ? 10 : 4;
  const dark = [], lit = [];
  for (let i = 0; i < path.length; i++) {
    const j = (i + 1) % path.length, point = (k, n) => at(k, n * Math.PI * 2 / sections);
    for (let k = 0; k < sections; k++) {
      const a = point(i, k), b = point(i, k + 1), c = point(j, k + 1), d = point(j, k);
      const band = m.fine && (k === 1 || k === 8) ? lit : dark;
      band.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  m.parts.flat(dark, color, { metal: .3, rough: .32 });
  if (lit.length) m.parts.flat(lit, '#ffdf9a', warm);
}

function green(m, x, y, z, height, radius, seed) {
  const trunk = (y, dx = 0, dz = 0) => m.place([x + dx, y, z + dz]);
  const body = [], crown = [], n = m.fine ? 7 : 4;
  const colors = ['#485b32', '#5b6d3d', '#738749', '#87964c'];
  const tier = (j, i) => {
    const angle = Math.PI * 2 * (i % n) / n + seed + j * .33;
    const size = (.96 + Math.sin(angle * 3 + seed) * .137) * radius * (j ? .82 : 1);
    return trunk(y + height * ((j ? .765 : .318) + Math.sin(angle * 2) * .097), size * Math.cos(angle), size * Math.sin(angle));
  };
  const peak = trunk(y + height, .119 * radius);
  for (let i = 0; i < n; i++) {
    const a = tier(0, i), b = tier(0, i + 1), c = tier(1, i + 1), d = tier(1, i);
    body.push(...trunk(y), ...b, ...a, ...a, ...d, ...b, ...b, ...d, ...c);
    crown.push(...d, ...peak, ...c);
  }
  m.parts.flat(body, colors[seed % 2], matt);
  m.parts.flat(crown, colors[2 + seed % 2], matt);
}

function landscape(m, stone) {
  const f = sides(base)[2];
  const garden = [[.76, -25.04], [11.862, -25.11], [18.67, -25.147], [30, -14.92],
    [30, -26.86], [24.38, -27.12], [20.84, -26.63], [19.11, -29.84], [10.63, -29.84],
    [7.61, -32.93], [4.62, -32.4], [.63, -29.252]];
  plinth(m, garden, -1.62, step - .013, stone, m.finish('stone-large', '#a69f93'));
  if (m.fine) {
    for (let j = 0; j < 4; j++) {
      const z = -29.831 - .315 * j;
      crate(m, 10.64 + .24 * j, 19.08 - .17 * j, -1.168, step - .16 - .149 * j, z - .318, z, '#8b8885', matt, '#b0aca5');
    }
    for (let i = 0; i <= 7; i++) deck(m, lobby, .18 + i * 1.054, .38 + i * 1.054, step, 1.49, 4.54, '#827d79', matt);
    for (const [x, y, z, h, r, k] of [[6.859, step, -30.722, 1.061, 1.97, 0], [9.42, step, -27.977, .58, 1.429, 2],
      [21.98, step, -25.303, .66, 1.477, 5], [26.98, step, -25.312, 1.077, 1.368, 7], [28.95, step, -25.117, .98, 1.28, 4],
      [4.577, step, -28.581, .8, 1.408, 5], [2.846, step, -28.465, .67, 1.203, 2]]) green(m, x, y - .022, z, h, r, k);
    green(m, 7.35, .242, -29.336, 1.146, 1.514, 2);
  }
  for (let i = 0; i < (m.fine ? 18 : 6); i++) {
    const u = 1.99 + (i + .5) * 18.8 / (m.fine ? 18 : 6);
    const [x, , z] = m.on(f, u, 0, -1.37);
    green(m, x, 9.049, z, 2.916 + Math.sin(2.31 * u) * .44, m.fine ? 1.045 : 1.611, i);
  }
  sculpture(m, [8.79, .106, -26.98], [-.695, -.719], 4.09, 2, '#9e3b26');
  sculpture(m, [25.16, step - .04, -24.29], [-.935, -.354], 4.178, 1, '#954329');
  sculpture(m, [27.72, step - .084, -24.76], [-.747, .665], 4.808, 0, brass);
  crate(m, 7.721, 9.99, step - .024, .193, -28.021, -25.97, '#484946', matt);
}

export function acGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#504f57', .15, .2);
  const streak = m.finish('stone-large', '#79767d', .176, .214);
  rooms(m, stone, streak);
  corner(m, stone, streak);
  restaurant(m, stone, streak);
  canopy(m);
  landscape(m, stone);
  return m.build('AC 호텔 바이 메리어트 서울 강남');
}
