// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 이비스 스타일 앰배서더 서울 강남. 삼성로에서 보는 흰 모서리와 가로 줄이 있는 갈색 벽.
import { Mason, front } from '../mason.js';
import { crate, deck } from '../curtain.js';
import { arc, block, glazed, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, planter, plinth, rect, reveal, rim, soffit } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const main = [[0, 0], [27.9, 0], [27.9, -33.8], [8.4, -33.8],
  [8.4, -30], [7.63, -30], [7.63, -31.7], [0, -31.7]];
export const footprint = [main];
const shade = [[-.17, .57], [27.98, 1.84], [27.98, -33.86], ...main.slice(3, 7), [-.17, -31.7]];
const low = 8.96, line = 19.65, lodge = 45.56, stop = 48.9, top = 50.05;
const brow = '#a68d64', night = '#252930', cream = '#eeeade', bright = '#fcf5d0';
const tones = ['#424b50', '#313945', '#4b535b', '#3e4a54'];
const lamp = { glow: -1.52, rough: .23, metal: .32 };
const neon = { glow: 1.2, rough: .19, metal: .41 };
const lime = '#8ab334', white = '#faf7ec';

function rooms(m, f, pale, russet, isFront) {
  const start = isFront ? .31 : 11.72;
  const step = isFront ? 2.496 : 3.263;
  const count = isFront ? 8 : 4;
  const limit = isFront ? 20.19 : f.L;
  const left = isFront ? 0 : 10.967;
  const creamEdge = isFront ? 15.639 : f.L - 10.34;
  const pitch = 2.777;
  const cap = 41.93;
  const bay = (a, b, y, h, rows, surface, center, bottom, opening, tone) => {
    const x0 = center - .5585, x1 = center + .5585, d = .105;
    if (m.fine) {
      plain(m, f, a, x0, y, h, surface);
      plain(m, f, x1, b, y, h, surface);
    } else plain(m, f, a, b, y, h, surface);
    let prev = y;
    for (let j = 0; j < rows; j++) {
      const y0 = y + (h - y) * j / rows + bottom, y1 = y0 + opening;
      const index = (j * 7 + Math.round(center * 13)) % 17;
      const tint = tones[index % tones.length];
      if (m.fine) {
        plain(m, f, x0, x1, prev, y0, surface);
        reveal(m, f, x0, x1, y0, y1, -.251, 0, surface);
        block(m, f, x0, x1, y0, y1, -.293, -.25, tone, steel, 'f');
        block(m, f, x0 + d, x1 - d, y0 + d, y1 - d, -.251, -.222, tint,
          { metal: .39, rough: .21, glow: index < 3 ? -.66 : -.12 }, 'f');
      } else block(m, f, x0, x1, y0, y1, 0, .053, tint, steel, 'f');
      prev = y1;
    }
    if (m.fine) plain(m, f, x0, x1, prev, h, surface);
  };
  for (let i = 0; i < count; i++) {
    const u = start + (i + .5) * step;
    const a = i === 0 ? left : start + i * step;
    const b = i === count - 1 ? limit : start + (i + 1) * step;
    const light = isFront ? i < 6 : i === 3;
    const p = isFront && i === 6 ? creamEdge : !isFront && i === 3 ? creamEdge : a;
    const q = isFront && i === 5 ? creamEdge : !isFront && i === 2 ? creamEdge : b;
    const s = light ? pale : russet;
    // 3층 첫 창은 식당 위 흰 판 한 줄만큼 더 높다.
    plain(m, f, p, q, low, 11.126, s);
    bay(p, q, 11.126, line, 3, s, u, .594, 1.504, light ? '#c6bca9' : '#282324');
    if (!isFront && i === 3) {
      bay(a, b, line, 32.864, 5, russet, u, .415, 1.444, '#262425');
      plain(m, f, a, u - .638, 32.864, lodge, russet);
      plain(m, f, u + .638, b, 32.864, lodge, russet);
      glazed(m, f, u - .638, u + .638, 32.864, lodge, { cols: 1, rows: 8,
        frame: night, tones: ['#4f5e69', '#5f6871'], spandrel: .191 });
    } else {
      bay(a, b, line, cap, 8, russet, u, .363, 1.563, '#302326');
      if (!isFront || i > 2) bay(a, b, cap, lodge, 1, russet, u, .367, 1.463, '#302326');
    }
  }
  if (isFront) {
    const u = start + 3 * step;
    glazed(m, f, 0, u, cap, 43.58, { rows: 1, cols: 7, frame: '#30262b', line: .119, tones, spandrel: 0 });
    plain(m, f, 0, u, 43.58, lodge, russet);
  } else {
    plain(m, f, 0, left, low, stop, pale);
  }
  if (m.fine) {
    // 8줄의 창 양끝까지 수평 홈을 잇는다. 창 안으로 가로지르지 않는다.
    const n = isFront ? count : count - 1;
    for (let j = 0; j < 8; j++) for (let k = 0; k < 14; k++) {
      const y = line + (j + k / 14) * pitch;
      const gap = k >= 2 && k <= 9;
      const strip = (p, q) => block(m, f, p, q, y, y + .045, .006, .043, '#5f4038', steel, 'f');
      if (!gap) strip(left, isFront ? limit : start + n * step);
      else for (let i = 0; i <= n; i++) {
        const u = start + (i - .5) * step;
        strip(i === 0 ? left : u + .56, i === n ? isFront ? limit : start + n * step : u + step - .56);
      }
    }
  }
}

function signs(m, pale) {
  const grey = m.finish('metal-cassette', '#514237');
  // 지붕과 객실동 사이로 빛이 빠져나간다. 간판이 걸리는 앞과 옆 부분을 따로 받친다.
  m.slab(front, 0, 20.19, lodge, lodge + .112, -23.4, 0, grey, 'ft');
  m.slab(front, .539, 14.78, lodge + .112, lodge + .256, -.274, -.003, grey, 'flrt');
  for (let i = 0; i < 6; i++) {
    const x = .565 + 3.645 * i;
    m.slab(front, x, x + .159, lodge + .107, stop, -3.235, -.164, pale, 'flr');
  }
  const left = wall([0, -20.733], [0, 0]);
  for (let i = 0; i < 5; i++) {
    const u = .737 + 3.88 * i;
    m.slab(left, u, u + .197, lodge + .107, stop, -2.4, -.206, pale, 'flr');
  }
  const glow = { spacing: .129, thick: .126, finish: neon, edge: '#57882d', depth: .139 };
  for (const h of [46.037, 46.588, 47.014]) {
    m.slab(front, 3.773, 14.68, h, h + .087, -.219, -.023, grey, 'flrtu');
  }
  m.slab(front, .641, 3.834, lodge + .255, 47.614, -.261, .015, m.finish('metal-cassette', '#619939'), 'flrt');
  wordmark(m, front, 'ibis', 2.234, 45.963, .024, 1.411, white, { ...glow, stretch: .901, thick: .187 });
  wordmark(m, front, 'STYLES', 6.119, 45.901, -.034, 1.048, white, { ...glow, stretch: .831, thick: .081 });
  wordmark(m, front, '앰배서더', 11.47, 45.983, -.034, 1.319, white, { ...glow, stretch: .972 });
  // 진입로 오른쪽 흰 석재 벽. 중앙 유리 띠 너머로 한글이 세로로 읽힌다.
  m.slab(front, 21.7, 27.9, low, stop, -2.124, 1.1, pale, 'fl');
  m.slab(front, 21.7, 27.9, low, stop, 0, 1.1, pale, 'r');
  const face = wall([21.7, 1.1], [27.9, 1.1]);
  joints(m, face, low, stop, 31, 6, '#aaa597', { line: .027 });
  const chars = [...'이비스앰배서더'];
  if (m.fine) {
    m.slab(face, 2.33, 3.728, 33.191, 47.493, .018, .23, grey, 'flrt');
    for (const [i, char] of chars.entries()) {
      wordmark(m, face, char, 3.026, 45.996 - 2.086 * i, .246, 1.572, bright, { thick: .127, depth: .211 });
    }
  } else block(m, face, 2.781, 3.34, 33.263, 47.627, 0, .048, white, lamp, 'f');
  glazed(m, front, 20.19, 21.7, low, lodge, {
    plane: -1.521, rows: 12, cols: 2, tones: ['#4d5e69', '#4d616b', '#516370'], spandrel: .705,
    line: .092, frame: '#282831', dark: ['#282831'],
  });
  m.slab(front, 19.942, 20.19, low, lodge, -1.536, 0, grey, 'r');
  if (m.fine) {
    for (let j = 0; j < 17; j++) {
      const x = j * 1.246;
      block(m, front, x, x + .195, 48.804, stop, -.276, .047, '#f1efeb', lamp, 'fu');
    }
  }
}

// 입구의 초록 판은 모서리가 솟고 각 변의 가운데가 잘록하다.
function plaque(m, x, y, z, w, h) {
  if (!m.fine) {
    block(m, front, x - w / 2, x + w / 2, y, y + h, z, z + .058, lime, neon, 'flrt');
    return;
  }
  const n = 10, at = (i, j, back = false) => {
    const u = i / n * 2 - 1, v = j / n * 2 - 1;
    return m.place([x + w * .5 * u * (.847 + .153 * v * v), y + h * (.5 + .5 * v * (.891 + .109 * u * u)),
      z + (back ? 0 : .08 + .064 * (1 - u * u) * (1 - v * v))]);
  };
  const tri = [], rim = [];
  const quad = (a, b, c, d, into) => into.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), tri);
    for (const [a, b, c, d] of [[i, 0, i + 1, 0], [n, i, n, i + 1], [i + 1, n, i, n], [0, i + 1, 0, i]]) {
      quad(at(a, b), at(a, b, true), at(c, d, true), at(c, d), rim);
    }
  }
  m.parts.flat(tri, lime, neon);
  m.parts.flat(rim, '#526f2c', steel);
  const opts = { spacing: .135, depth: .022, thick: .13, finish: neon };
  wordmark(m, front, 'ibis', x, y + h * .564, z + .148, h * .294, white, { ...opts, stretch: w / h * .925, thick: .179 });
  wordmark(m, front, 'STYLES', x, y + h * .294, z + .144, h * .173, white, { ...opts, stretch: w / h * .88, thick: .09 });
  wordmark(m, front, 'HOTELS', x, y + h * .139, z + .136, h * .069, white, { ...opts, stretch: w / h * .917 });
}

function canopy(m, marble) {
  const z = 4.911, steelGrey = m.finish('metal-cassette', '#515251');
  m.slab(front, 5.821, 20.718, 3.722, 3.998, .652, z, steelGrey, 'flrtu');
  m.slab(front, 11.276, 17.929, 3.998, 4.452, 4.68, z, marble, 'flrt');
  plaque(m, 14.663, 4.17, 4.923, .866, .63);
  wordmark(m, front, '앰배서더', 14.649, 4.031, 4.924, .154, white, { spacing: .18, stretch: 1.087, thick: .136 });
  wordmark(m, front, 'Ambassador Seoul Gangnam', 16.637, 4.131, 4.924, .119, white, {
    thick: .137, spacing: .127, stretch: .979, depth: .026,
  });
  if (!m.fine) return;
  m.parts.bar(m.place([5.783, 3.87, z]), m.place([20.753, 3.87, z]), .091,
    '#88888f', { ...steel, sides: 9 });
  for (let j = 0; j < 19; j++) {
    const x = 5.824 + .783 * j;
    block(m, front, x, x + .763, 3.707, 3.751, .76, 4.843, j % 3 ? '#a6956e' : '#918a66', steel, 'u');
  }
  // 1층 유리문과 천장을 함께 보고, 안쪽과 바깥쪽 등이 서로 어긋난 정도를 잰다.
  for (const [d, start, step] of [[2.073, 7.115, 3.11], [3.967, 8.384, 2.828]]) {
    for (let i = 0; i < 5; i++) {
      const x = start + step * i;
      for (const offset of [0, .721]) {
        const plate = arc(x + offset, d, .107, 0, -360, 8).slice(0, -1);
        plinth(m, plate, 3.679, 3.72, steelGrey, null);
        soffit(m, plate, 3.679, m.finish('metal-cassette', '#e8d183'));
        const inner = arc(x + offset, d, .084, 0, -360, 8).slice(0, -1);
        const tri = [];
        for (let j = 2; j < 8; j++) for (const k of [0, j, j - 1]) tri.push(...m.place([inner[k][0], 3.667, inner[k][1]]));
        m.parts.flat(tri, bright, lamp);
      }
    }
  }
}

function entrance(m, stone) {
  const foot = -.145, marble = m.finish('stone-large', '#273131', .13, .42);
  const a = 9.039, b = 19.493, z = .751;
  const glass = ['#657886', '#5f7180', '#617887', '#60717b'];
  m.slab(front, 0, 27.9, -2.223, foot, 0, z, marble, 'flr');
  m.slab(front, 0, 27.9, 2.869, 5.716, 0, z, marble, 'flr');
  for (const [x, end] of [[0, .536], [7.52, a], [b, 20.15], [26.48, 27.9]]) {
    m.slab(front, x, end, foot, 2.869, 0, z, marble);
  }
  for (const [x, end, cols] of [[.536, 7.52, 6], [a, b, 7], [20.15, 26.48, 5]]) {
    glazed(m, front, x, end, foot, 2.869, { cols, rows: 2, plane: .274, spandrel: 0,
      frame: night, line: .083, tones: glass, finish: { metal: .24, rough: .13, glow: -.84 }, seed: 1698 });
    m.slab(front, x, end, 2.689, 2.869, .262, z, marble, 'fu');
  }
  m.slab(front, a, b, 2.558, 2.69, .292, .81, m.finish('metal-cassette', '#a59c88'), 'fu');
  for (const x of [11.805, 14.353]) {
    doors(m, front, x, foot, .387, 2.537, 2.706, {
      trim: '#564f4c', frame: '#302e31', lip: .411, glass, handles: true,
    });
  }
  m.slab(front, 10.636, 16.252, -.648, foot + .017, .74, 1.321, marble, 'flrt');
  block(m, front, 10.681, 16.215, foot, foot + .058, .883, 1.413, '#8d4432', steel, 'ft');
  plaque(m, 8.224, 1.367, .757, 1.23, .914);
  glazed(m, front, 0, 27.9, 5.716, low, {
    rows: 2, cols: 24, spandrel: .526, plane: -.204, tones: glass, finish: { metal: .24, rough: .13, glow: -.84 }, line: .122, frame: '#33322c',
  });
  m.slab(front, 0, 27.9, 5.282, 5.725, -.206, 0, marble, 't');
  if (m.fine) {
    m.slab(front, .689, 10.49, -1.24, .184, .824, 1.732, marble, 'flrt');
    for (let j = 0; j < 6; j++) {
      const x = 1.523 + j * 1.643;
      crate(m, x - .216, x + .216, .185, .387, .983, 1.42, j % 2 ? '#a3ad46' : '#9aa07c', steel);
      planter(m, x, .386, 1.192, .311, .246, 513 + j);
    }
    for (const x of [.759, 7.43, 20.331, 26.267]) m.slab(front, x, x + .085, -.783, 2.795, .278, 1.07, marble, 'flr');
    m.slab(front, 7.965, 8.519, .502, .987, .747, .838, stone, 'flrtu');
  }
  canopy(m, marble);
}

function service(m, stone) {
  const y = 49.024;
  soffit(m, shade, stop, m.finish('metal-cassette', '#bd9f69'));
  for (const f of sides(shade)) plain(m, f, 0, f.L, stop, top, stone);
  rim(m, shade, y, top, stone, .27, m.finish('concrete', '#d1cdc0'));
  const disc = arc(21.65, -6.35, 3.62, 0, -360, m.fine ? 32 : 12).slice(0, -1);
  plinth(m, disc, y, y + .42, stone, m.finish('metal-cassette', '#243034'));
  deck(m, front, .55, 7.55, y + .05, -30.8, -.6, '#575955');
  coolers(m, 2.2, 7.3, -26.9, -7.2, y + .1, 1.48, 4);
  coolers(m, 18, 26.9, -32.65, -27.4, y, 1.28, 3);
  plinth(m, [[8.55, -8.85], [16.75, -8.85], [16.75, -22], [17.58, -22],
    [17.58, -31.55], [8.55, -31.55]], y, 51.05, stone, m.finish('concrete', '#9cae9e'));
  plinth(m, rect(12.25, 17.45, -31.3, -22.4), 51.05, 52.85, stone);
  if (m.fine) coolers(m, 17.85, 26.65, -26.5, -23.55, y, 1.35, 4);
}

export function ibisStylesGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#ebe6d8', .22, .24);
  const brick = m.finish('metal-rib', brow, .27, .32);
  const [f, ...rest] = sides(main), left = rest.pop();
  entrance(m, stone);
  const start = m.wall.slot.length;
  rooms(m, f, stone, brick, true);
  rooms(m, left, stone, brick, false);
  // 삼성로를 향한 금속판의 골은 수평이다. 이 건물의 해당 판만 직각으로 돌린다.
  const { slot, uv } = m.wall;
  for (let i = start; i < slot.length; i += 4) {
    if (slot[i] !== brick.layer) continue;
    const j = i / 2, u = uv[j];
    uv[j] = uv[j + 1];
    uv[j + 1] = -u;
  }
  signs(m, stone);
  for (const g of rest) plain(m, g, 0, g.L, -2.225, stop, stone);
  const dark = m.finish('stone-large', '#2b3132', .18, .34);
  plain(m, left, 0, left.L, -2.225, 5.716, dark);
  plain(m, left, 0, 11, 5.716, low, stone);
  glazed(m, left, 11, left.L, 5.716, low, {
    rows: 2, cols: 16, spandrel: .563, tones, frame: '#383532', seed: 211, line: .092,
  });
  service(m, stone);
  return m.build('이비스 스타일 앰배서더 서울 강남');
}
