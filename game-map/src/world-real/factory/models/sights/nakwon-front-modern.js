// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
// 남쪽은 탑골공원을 향한 극장 입구이고 북쪽은 안국동을 향한 시장 입구다. 두 입구의 중심축은 31도 어긋난다.
import { face } from '../mason.js';
import { wall, metal, painted } from './parts-modern.js';
import { label } from './sight-name-modern.js';

const south = face(0, -6.88, -6.88 / 30.90552, 30.13 / 30.90552);
const north = face(44.81, -167.31, -9.28 / 29.68768, -28.2 / 29.68768);
const at = (f, z) => face(f.ox + f.nx * z, f.oz + f.nz * z, f.nx, f.nz);
const ivory = '#f9f7ed';

function marketName(m, f, centre, width, y, h, out) {
  const board = m.finish('panel', '#246fa4', .23, .32);
  const a = centre - width / 2, b = centre + width / 2;
  m.slab(f, a, b, y, y + h, out - .134, out, board, 'flrtu');
  if (!m.fine) return;
  const c = m.finish('panel', '#67828e', .19, .25);
  for (let i = 0; i <= 15; i++) {
    const x = a + width * i / 15;
    m.slab(f, x - .016, x + .016, y, y + h, out, out + .015, c, 'f');
  }
  for (const [word, bottom, size, gap] of [['낙원악기상가', .462, .403, .72], ['지하시장', .1, .276, .91]]) {
    const ht = h * size;
    label(m, f, word, centre + .053, y + h * bottom - .073, out + .05, ht, '#253543', gap, .174, painted);
    label(m, f, word, centre, y + h * bottom, out + .124, ht, ivory, gap, .15);
  }
}

// 흰 돌 벽 옆, 긴 창 사이에서는 골판이 세로로 이어진다.
function sides(m, f, cuts, start, end, tint, edge) {
  for (const [a, b] of start) {
    const left = a + (a === 0 ? .83 : .16), right = b - (a === 0 ? .14 : .87);
    const holes = cuts.map(([y, hi]) => ({ u0: left, u1: right, y0: y, y1: hi, bars: [5, 0] }));
    wall(m, at(f, .063), a, b, end[0], end[1], tint, holes, { glass: '#92a0aa', frame: '#ced1cb', depth: .19, sill: edge });
    m.slab(f, a, b, end[0], end[1], f === south ? 0 : -.47, .063, edge, 'lrtu');
    if (m.fine) for (let j = 0; j < cuts.length; j++) {
      const low = j ? cuts[j - 1][1] + .08 : end[0] + .12;
      const hi = cuts[j][0] - .17;
      for (let i = 0; i <= 16; i++) {
        const u = left + (right - left) * i / 16;
        m.slab(f, u - .024, u + .024, low, hi, .063, .114, edge);
      }
    }
  }
}

// 상영작이 바뀌는 세 칸은 사진에서 보이는 배색과 큰 윤곽만 남겨 구성한다.
function poster(m, u, i) {
  const poster = (loop, depth, tone) => m.leaf(south, loop.map(([x, y]) => [x + u, y, depth]), tone, painted);
  const oval = (x, y, w, h, z, tone) => poster(Array.from({ length: 13 }, (_, j) => {
    const a = Math.PI * 2 * j / 13;
    return [x + w * Math.cos(a), y + h * Math.sin(a)];
  }), z, tone);
  const [dark, light, red] = [['#575269', '#b8cfe0', '#a94363'], ['#448899', '#f3d99a', '#aa4545'], ['#36404d', '#aaaab0', '#9f4853']][i];
  if (i === 1) {
    poster([[-2.201, 11.151], [-2.201, 13.266], [1.43, 16.7], [2.201, 16.7], [2.201, 14.45]], 2.176, light);
    poster([[-1.51, 11.011], [-1.38, 11.222], [2.15, 14.75], [2.18, 14.46]], 2.185, dark);
    for (let j = 0; j < 7; j++) {
      const a = Math.PI * (j + .5) / 8;
      oval(.32 + 1.21 * Math.cos(a), 14.55 + .93 * Math.sin(a), .12, .14, 2.198, red);
    }
  } else {
    const figures = i ? [[-1.285, 14.452, .485], [1.287, 14.648, .53], [-.022, 15.435, .832]]
      : [[-1.235, 14.988, .424], [1.17, 14.987, .414], [0, 15.408, .712]];
    for (const [j, [x, y, r]] of figures.entries()) {
      const d = 2.177 + j * .02;
      oval(x, y - r * 2.356, r * 1.54, r * 1.678, d, j === 2 ? light : dark);
      oval(x, y, r, r * 1.154, d + .006, dark);
      oval(x - r * .16, y - r * .14, r * .657, r * .846, d + .013, j ? '#e4d1c4' : light);
    }
  }
  const a = i * .158;
  poster([[-1.989, 11.482 - a], [1.991, 11.482 + a], [1.991, 12.487 + a], [-1.989, 12.487 - a]], 2.257, red);
  for (let j = 0; j < 7; j++) {
    const x = -1.687 + .489 * j, y = 11.819 + x * a / 2;
    poster([[x, y], [x + .342, y], [x + .342, y + .404], [x, y + .406]], 2.269, ivory);
  }
}

function theatre(m, panel, stone) {
  const back = m.finish('panel', '#e1dcd2', .23, .27);
  const r = 30.9055;
  sides(m, south, [[8.141, 8.977], [11.836, 12.942], [16.197, 17.196]], [[0, 7.79], [22.99, r]], [5.495, 17.469], back, stone);
  m.slab(south, -.064, r + .064, 17.428, 24.122, -1.05, .555, panel, 'flrtu');
  m.slab(south, 7.76, 23.01, 5.744, 25.335, -.63, 1.493, panel, 'flrtu');
  m.slab(south, 7.39, 23.26, 9.546, 16.901, .441, 2.052, stone, 'flrtu');
  m.slab(south, 7.766, 23.007, 16.884, 25.336, 1.43, 1.819, panel, 'flrt');
  marketName(m, south, 15.385, 15.25, 5.777, 3.353, 1.56);
  label(m, south, '허리우드클래식', 11.45, 21.89, 1.888, .996, '#533d38', .04, .134);
  for (const [i, color] of ['#447c9e', '#b2823d', '#529580'].entries()) {
    const u = 10.28 + i * 5.046, low = 10.809;
    const border = m.finish('panel', color, .19, .26);
    m.slab(south, u - 2.357, u + 2.357, low, 16.922, 2.01, 2.118, border, m.fine ? 'flrt' : 'f');
    const inset = (a, b, y0, y1, z, tint) => m.leaf(south,
      [[u + a, y0, z], [u + b, y0, z], [u + b, y1, z], [u + a, y1, z]], tint, painted);
    inset(-2.201, 2.201, low + .152, 16.749, 2.163, ['#e2dfe3', '#c46b5d', '#b8b3b3'][i]);
    if (!m.fine) continue;
    poster(m, u, i);
    const p = (v, d) => m.place(m.on(south, u, v, d));
    m.parts.bar(p(17.73, 1.803), p(17.39, 2.847), .049, '#414441', { sides: 4, ...metal });
    m.slab(south, u - .269, u + .269, 17.24, 17.419, 2.65, 2.974, m.finish('metal-cassette', '#545651'), 'flrtu');
  }
}

function anguk(m, panel, stone) {
  const w = 29.68768, top = 18.43, a = 7.389, b = 22.288;
  sides(m, north, [[8.879, 9.618], [11.799, 12.843], [14.61, 16.057]], [[0, a], [b, w]], [6.418, 17.647], panel, stone);
  m.slab(north, -.18, w + .18, 17.31, 17.84, -.35, .16, panel, 'flrtu');
  const holes = [10.2, 17.205].flatMap(u => [12.593, 16.128].map(y => ({ u0: u, u1: u + 2.272, y0: y - 1.491, y1: y, bars: [1, 0] })));
  wall(m, at(north, .399), a, b, 6.418, top, panel, holes, { depth: .183, glass: '#89939c', frame: '#bfc1b6' });
  m.slab(north, a, b, 6.418, top, -.418, .399, stone, 'lrtu');
  marketName(m, north, (a + b) / 2, b - a + .048, 7.006, 2.68, .465);
}

export function ends(m, stone) {
  const panel = m.finish('metal-cassette', '#deded7', .3, .34);
  theatre(m, panel, stone);
  anguk(m, panel, stone);
}
