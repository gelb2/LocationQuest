// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 영동대로에 면한 두 벽 사이에 단차가 있고 뒤쪽에는 톱니 모양 벽이 있다.
import { Mason, front } from '../mason.js';
import { deck, roomGlow } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, matt, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, joints, panels, rect, reveal, roof, surface } from './parts-hotel4.js';

const main = [[0, -1.4], [16.7, -1], [16.7, 0], [49.65, 0], [49.65, -24], [39.5, -24.3], [39.55, -26.5],
  [27.95, -26.85], [27.55, -16.3], [25.4, -17.25], [24.8, -16.15], [19.4, -16.3], [19.4, -18.1], [15, -18.2],
  [15, -17.4], [10, -18.1], [9.95, -16.4], [7.6, -16.5], [7.1, -17.5], [4.2, -16.2], [3.6, -17.5], [.2, -16.2]];
export const footprint = [main];

const wing = [[1.05, -1.98], [16.7, -1.7], [16.7, -1], [48.1, -1], [48.1, -16.45], [27.6, -16.45],
  [25.4, -17.25], [24.8, -16.15], [19.4, -16.3], [19.4, -17.55], [15, -17.55], [15, -17.4],
  [10, -17.78], [9.95, -16.4], [7.6, -16.5], [7.1, -17.5], [4.2, -16.2], [3.6, -17.5], [1.05, -16.45]];
const terrace = rect(22.9, 48.1, -16.45, -1);
const line = (m, f, a, b, y0, y1, color, out = .032) => block(m, f, a, b, y0, y1, 0, out, color, matt, 'f');

// 파크 하얏트 창에서 보이는 남벽. 작은 창 한 줄 양옆의 띠는 층마다 위치가 다르다.
function south(m, f, stone) {
  const side = m.finish('metal-cassette', '#767c7b', .18, .12);
  const low = 12.36, floor = 3.32, frame = '#464e52';
  grid(m, f, 0, f.L, low, low + 12 * floor, {
    wall: side, band: side, cols: 1, rows: 12, w: 1.46, h: 2.24, storey: floor,
    line: .064, frame, depth: .135, sill: .31, tones: ['#182c35', '#202e35'], sheer: 0
  });
  plain(m, f, 0, f.L, low + 12 * floor, 57.45, side);
  plain(m, f, 0, f.L, 57.45, 70.25, stone);
  for (const [lo, hi, pos] of [[63.75, 70.25, [2.1, 8.55, 11.55]], [57.45, 63.75, [1.05, 7.7, 13]]]) {
    for (const x of pos) line(m, f, x, x + .6, lo, hi, '#656c6a');
  }
  if (!m.fine) return;
  for (let j = 0; j < 12; j++) {
    const y = low + floor * j;
    block(m, f, 7.07, 8.38, y + .38, y + 1.6, -.13, -.09, '#84979c', steel, 'f');
    block(m, f, 7.06, 8.39, y + 1.58, y + 1.68, -.13, -.08, frame, steel, 'ft');
    for (const x of [0, 8.46]) line(m, f, x, x ? f.L : 6.99, y, y + .04, '#9da19e', .014);
  }
  for (const [j, xs] of [[0, [2.4]], [1, [11.29]], [2, [2.11, 13.68]], [3, [3.64, 10.05]],
    [4, [1.58, 11.72]], [5, [3.41, 13.25]], [6, [1.18, 9.83]], [7, [5.4, 13.45]],
    [8, [4.08, 10.23]], [9, [1.51, 14.46]], [10, [2.3, 10.61]], [11, [3.38, 12.77]]]) {
    for (const x of xs) line(m, f, x, x + .64, low + j * floor, low + (j + 1) * floor, '#939996');
  }
  for (const x of [1.4, 6.94, 10.19]) line(m, f, x, x + .66, low + 12 * floor, 57.45, '#959b99');
  for (const x of [11.85, 13.85]) line(m, f, x, x + .3, 56.1, 56.33, '#353e43', .05);
  for (const x of [0, 8.47]) {
    const a = wall([48.1, -1 - x], [48.1, x ? -16.45 : -7.99]);
    joints(m, a, low, 57.45, 1, 11, '#868b89', { line: .029, depth: .011 });
  }
}

// 옥상에서 남쪽은 녹색 바닥이고 북쪽은 더 높이 올라간다.
function skyline(m, stone) {
  const concrete = m.finish('concrete', '#868785'), top = 64.528;
  const high = [[1.05, -6.05], [22.24, -6.05], [22.24, -1.716], [22.9, -1.716], [22.9, -16.45], ...wing.slice(8)];
  // 서쪽 유리창 위의 깊은 턱 뒤로 옥탑을 물린다.
  const rim = u => {
    const [x, , z] = m.on(frame, u, 0, -.589);
    return [x, z];
  };
  const ridge = [rim(0), rim((22.9 - rim(0)[0]) / frame.tx), [22.9, -6.05], [1.05, -6.05]];
  surface(m, ridge, 70.25, concrete);

  for (const [i, f] of sides(high).entries()) {
    if (i !== 3) {
      plain(m, f, 0, f.L, i === high.length - 1 ? 70.25 : top, 74.6, stone);
      continue;
    }
    const dark = m.finish('metal-cassette', '#595e5b', .14, .15);
    plain(m, f, 0, f.L, top, 70.25, dark);
    plain(m, f, 6.92, f.L, 70.25, 74.6, dark);
    plain(m, f, 0, .44, 70.25, 74.6, stone);
    grid(m, f, .44, 6.92, 70.25, 74.6, { wall: stone, cols: 2, rows: 2, w: 2.99, h: 2.35, sill: .48,
      depth: .31, tones: ['#273538', '#536762'], split: 3, line: .079, sheer: 0, frame: '#393e3f' });
    m.slab(f, .43, 6.93, 73.9, 74.33, 0, .99, stone, 'flrtu');
    if (m.fine) {
      line(m, f, 10.65, 11.68, 72.85, 73.27, '#262d31');
      joints(m, wall([22.9, -7.92], [22.9, -16.45]), 70.25, 74.6, 3, 10, '#474d50');
    }
  }
  roof(m, high, 73.45, 74.6, stone, concrete, .25);
  const shade = m.finish('metal-cassette', '#4a4e59');
  m.block([6.69, 20.649, -5.914, -3.24], 70.267, [6.69, 20.649, -5.914, -3.24], 73.45, shade);
  if (m.fine) {
    const louver = wall([6.702, -3.236], [20.63, -3.236]);
    for (let i = 0; i < 14; i++) {
      const x = .038 + i * .992;
      block(m, louver, x, x + .076, 70.268, 73.47, 0, .08, '#adb3b7', matte);
      m.leaf(louver, [[x, 70.35, .086], [x + .064, 70.35, .086], [x + .945, 73.45, .086],
        [x + .882, 73.45, .086]], '#9a9da2', matte);
    }
  }
  panels(m, 6.687, 20.65, -7.35, -2.15, 73.57, 9, 3, '#3b454d', '#777e7d', .055, .12);
  coolers(m, 3.95, 12.45, -15.8, -8.45, 73.45, 1.7, 3);
  coolers(m, 13.25, 20.7, -15.8, -8.45, 73.45, 1.7, 2);
  deck(m, front, 22.9, 47.6, top + .012, -15.9, -1.55, '#476353');
  const faces = sides(terrace);
  for (const i of [2]) {
    const f = faces[i];
    plain(m, f, 0, f.L, top, 70.25, stone);
  }
  // 세 면의 난간과 연결되는 속벽. 외벽 쪽 한 면은 south에서 세운다.
  const edge = rect(22.9, 47.55, -15.9, -1.55);
  for (let i = 1; i < 3; i++) {
    const j = i + 1;
    const inside = wall(edge[j], edge[i]);
    plain(m, inside, 0, inside.L, top, 70.25, stone);
    const a = i === 1 ? [48.1, -1.492] : terrace[i];
    m.poly([a, terrace[j], edge[j], edge[i]].map(([x, z]) => [x, 70.25, z]), stone, [0, 1, 0]);
  }
  const rear = wall(edge[1], edge[0]);
  plain(m, rear, 0, rear.L, 68.96, 70.083, stone);
  if (!m.fine) return;
  for (const [a, b] of [[-1.55, -3.45], [-5.6, -3.45], [-6.46, -5.25], [-7.05, -9.6], [-10.35, -10.7]]) {
    const at = t => m.place([22.9 + 24.65 * t, 70.12 - 1.53 * 4 * t * (1 - t), a + (b - a) * t]);
    for (let k = 0; k < 14; k++) m.parts.bar(at(k / 14), at((k + 1) / 14), .037, '#ffd788',
      { sides: 4, glow: 1.34, rough: .5 });
  }
}

const rail = '#282b35', lid = '#363840', jet = '#202530', white = '#c1beb7';
const sky = ['#46638b', '#526d90', '#637a96', '#566e92', '#818f9d', '#616f87'];
const matte = { rough: .41, metal: .24 };
const bronze = { rough: .22, metal: .32, glow: -.31 };
const low = 15.06, sill = 57.07, frame = wall(wing[0], wing[3]);

// 열네 칸 가운데 한 칸. 검은 띠 양쪽에서 가는 환기창이 열린다.
function windows(m, f, u, b, k) {
  const step = (sill - low) / 14;
  const top = low + step * 14;
  const a = u + .237, z = b - .237;
  const base = k < 5 ? 0 : k < 9 ? 1 : 2;
  for (let j = 0; j < 14; j++) {
    const y = low + j * step, t = y + step;
    const seed = (k * 163 + j * 83 + j * k * 29) % 131;
    const color = sky[base + seed % 3 + (k > 10 ? 1 : 0)];
    const light = { ...bronze, glow: roomGlow('glass', seed / 131, -.24) };
    if (!m.fine) {
      block(m, f, u + .091, b - .091, y + .335, t - .144, -.09, .031, color, light, 'f');
      continue;
    }
    const d = (z - a) / 3;
    for (let i = 0; i < 3; i++) {
      const x = a + i * d;
      block(m, f, x + .031, x + d - .031, y + .054, t - .051, -.01, .034,
        i === 2 && seed % 3 === 0 ? sky[base + 1] : color, light, 'f');
    }
    for (const shift of [.71, 1.879]) {
      block(m, f, a, z, y + shift, y + shift + .058, .032, .067, jet, steel, 'f');
    }
    for (const x of [u + .072, b - .206]) {
      block(m, f, x, x + .132, y + .125, t - .12, .01, .043, '#788daa', bronze, 'f');
      if (seed % 4 !== 0) continue;
      block(m, f, x, x + .136, y + 1.229, y + 1.442, .044, .182, jet, matt, 'ftu');
    }
  }
  if (!m.fine) return;
  block(m, f, u - .077, u + .071, low, top, .002, .258, jet, steel, 'flr');
  if (k === 13) block(m, f, b - .051, b + .054, low, top, .002, .208, jet, steel, 'flr');
  for (const x of [a, z]) block(m, f, x - .044, x + .044, low, top, .029, .132, rail, steel, 'flr');
}

function facade(m) {
  const f = frame, L = f.L;
  // 한 장으로 이어진 반사 유리 앞에 가는 세로살과 반복되는 가로살을 놓는다.
  block(m, f, 0, L, low, sill, -.1, .003, m.fine ? jet : '#344455', matte, 'f');
  for (let k = 0; k < 14; k++) {
    const w = (L - 1.58) / 14;
    windows(m, f, .79 + k * w, .79 + (k + 1) * w, k);
  }
  for (const x of [0, L - .734]) {
    block(m, f, x, x + .734, 13.698, 58.259, -.34, .392, rail, steel, 'flr');
  }
  for (const [base, top] of [[13.698, low], [sill, 58.259]]) {
    block(m, f, .734, L - .734, base, top, -.094, .403, rail, steel, 'ftu');
  }
}

function restaurant(m) {
  const f = frame, L = f.L, y = 58.259;
  const joint = [0, 6.54, 16.385, 22.154, 26.429, 36.15, L - .957];
  // 서쪽에서 보면 18층과 19층이 왼쪽 세 칸에서 한 덩어리가 된다.
  for (let i = 0; i < joint.length - 1; i++) {
    const a = joint[i], b = joint[i + 1], high = i < 3 ? 68.917 : 62.18;
    const width = i < 3 ? .91 : .787;
    block(m, f, a, a + width, y, i < 4 ? 68.917 : 62.18, -.211, .391, i < 4 ? rail : lid, matte, 'flr');
    glazed(m, f, a + width, b, y, high, { rows: i < 3 ? 2 : 1, cols: [4, 7, 4, 3, 6, 6][i],
      line: .082, spandrel: 0, tones: sky.slice(1, 5), frame: jet, seed: i * 17.1, finish: bronze });
    if (!m.fine) continue;
    for (const t of [60.735, 61.85, 63.15, 66.776, 67.552]) {
      if (t > high) continue;
      block(m, f, a + width, b, t, t + .075, .01, .096, rail, steel, 'ft');
    }
  }
  block(m, f, 0, 23.71, 68.917, 70.25, -.589, .383, rail, steel, 'flrtu');
  block(m, f, 23.71, L - .957, 68.963, 70.083, -.508, .228, lid, steel, 'ftu');
  block(m, f, L - .957, L, y, 70.25, -.478, .51, rail, steel, 'flrt');
  block(m, f, 22.941, L - .957, 62.18, 62.867, -.233, .281, rail, steel, 'fru');
  block(m, f, 22.941, L - .957, 62.867, 64.67, -.233, .292, '#54545d', steel, 'frt');
  wordmark(m, f, 'SHILLA STAY', 38.31, 62.98, .28, 1.51, '#fff9ef', {
    thick: .094, stretch: .972, spacing: .213, depth: .2, edge: '#767373',
  });
}

function north(m, f, stone) {
  const low = 13.698, high = 56.26, step = (high - low) / 14;
  const cut = 9.722;
  grid(m, f, 0, f.L, low, high, {
    wall: stone, band: stone, cols: 1, rows: 14, w: 1.351, h: 2.144, storey: step, sill: .78,
    ends: [cut * 2 - f.L, 0], depth: .061, frame: '#293545',
    tones: ['#111d2e', '#253343', '#2a3746'], sheer: 0, line: .077,
  });
  plain(m, f, 0, f.L, high, 70.25, stone);
  if (!m.fine) return;
  joints(m, f, high, 70.25, 1, 18, '#848983', { line: .022 });
  for (const [a, b] of [[0, cut - .71], [cut + .71, f.L]]) {
    const sub = wall(m.on(f, a, 0, 0).filter((_, j) => j !== 1), m.on(f, b, 0, 0).filter((_, j) => j !== 1));
    joints(m, sub, low, high, 14, Math.ceil(sub.L / .834), '#949999', { line: .026 });
  }
  for (const x of [5.29, 6.72]) line(m, f, x, x + .42, 59.733, 60.02, rail, .055);
}

// 1층 오른쪽, 돌기둥 앞에 선 흰 조형물. 사진에서 보이는 곡선과 아랫고리만 잰다.
function street(m, f, stone) {
  const x = 32.943, w = 1.145;
  const pale = m.finish('stone-large', '#e5e3dd', .095, .094);
  m.slab(f, x - 1.026, x + 1.161, -.9, .477, .09, 2.05, stone, 'flrtu');
  m.slab(f, x - .388, x + .451, .477, 4.657, w - .364, w + .256, pale, 'flrt');
  const p = (u, y, d) => m.place(m.on(f, x + u, y, w + d));
  const points = [[-.03, 4.61, 0], [.396, 4.903, -.013], [.187, 5.308, .021], [.622, 5.681, .052],
    [.304, 5.97, .008], [-.143, 6.26, -.028], [.307, 6.897, .093]];
  for (let i = 0; i < points.length - 1; i++) {
    m.parts.bar(p(...points[i]), p(...points[i + 1]), .368 - i * .031, '#efeff0',
      { rough: .63, sides: m.fine ? 9 : 4, end: .368 - (i + 1) * .031 });
  }
  if (!m.fine) return;
  for (let k = 0; k < 16; k++) {
    const at = i => p(.636 + .35 * Math.cos(i * Math.PI / 8), 2.148 + .382 * Math.sin(i * Math.PI / 8), -.048);
    m.parts.bar(at(k), at(k + 1), .084, '#edeeee', { end: .086, rough: .5, sides: 6 });
  }
}

function portico(m, stone) {
  const f = frame, L = f.L, foils = [6.62, 16.568, 26.382, 36.217, 45.836];
  const t = ['#42464a', '#292d34', '#484e55', '#233b4f', '#344958'], steelBlue = '#273345';
  const wallColor = m.finish('stone-large', '#96999f', .09, .13);
  const side = m.finish('metal-cassette', '#383543');
  const columns = (a, b) => m.slab(f, a, b, -.962, 8.227, -1.056, .229, wallColor, 'flr');
  for (const u of foils) columns(u - .485, u + .485);
  for (const [y, h] of [[3.52, .755], [8.227, 1.141]]) {
    m.slab(f, 0, L, y, y + h, -2.754, .264, wallColor, 'ftu');
  }
  // 왼쪽 끝 통로에서는 3층 하부가 노출된다.
  plain(m, f, .65, 6.622, -.91, 8.238, side, -4.082);
  m.slab(f, .65, 6.622, 8.227, 8.426, -4.082, -2.754, side, 'u');
  plain(m, f, 0, .65, -.91, 13.698, side, .314);
  m.slab(f, 0, .65, -.91, 13.698, -4.082, .314, side, 'r');
  m.slab(f, 6.145, 7.11, -.92, 8.227, -4.082, -1.056, wallColor, 'l');
  m.slab(f, L - .741, L, -.91, 13.698, -2.607, .339, side, 'flr');
  if (m.fine) {
    for (const u of foils) {
      const q = { ...f, ox: f.ox + f.tx * (u - .485), oz: f.oz + f.tz * (u - .485), L: .97 };
      joints(m, q, 0, 8.224, 9, 1, '#77767c', { plane: .228, line: .028 });
    }
  }
  const reflection = ['#5d6c7d', '#756e67', '#88939c', '#4d555c', '#7c8796', '#344458'];
  for (let i = 0; i < foils.length; i++) {
    const a = i === 0 ? .65 : foils[i - 1] + .412, b = foils[i] - .487;
    m.slab(f, b, i === 4 ? L - .741 : b + .899, 9.368, 13.698, -.419, .238,
      i === 0 || i === 2 ? wallColor : side, 'flr');
    glazed(m, f, a, b, 9.368, 13.698, { cols: i === 0 ? 5 : 8, rows: 2, spandrel: 0,
      frame: steelBlue, tones: reflection, line: .059, plane: .063, seed: 79.42 * (i + 1) });
    if (i === 0) continue;
    const inset = i === 1 || i === 4 ? -1.069 : -2.051;
    glazed(m, f, a, b, 4.277, 8.227, { cols: 7, rows: 1, plane: inset, spandrel: .817,
      frame: jet, tones: i === 1 ? ['#495e72', '#415465', '#37404c'] : t });
    glazed(m, f, a, b, -.873, 3.52, { cols: 6, rows: 1, line: .086, plane: -1.654,
      frame: jet, tones: t, spandrel: .866 });
    reveal(m, f, a, b, -.89, 3.52, -1.674, -1.056, wallColor, 'lr');
    if (m.fine) for (let j = 0; j < 7; j++) {
      const x = a + .043 + (b - a - .144) * j / 6;
      block(m, f, x, x + .111, .086, 3.408, -1.645, -1.469, jet, matte, 'flr');
      block(m, f, x, x + .108, 4.298, 8.212, inset, inset + .146, jet, matte, 'flr');
    }
    if (inset < -1.1) reveal(m, f, a, b, 4.27, 8.227, inset, -1.056, wallColor, 'lr');
    if (m.fine) {
      block(m, f, a, b, 6.42, 6.538, inset, inset + .157, jet, matte, 'ft');
      block(m, f, a, b, 2.96, 3.074, -1.654, -1.434, rail, steel, 'ftu');
    }
  }
  for (const u of [11.473, 20.67, 40.52]) {
    doors(m, f, u, .082, -1.636, 3.42, 2.853, { frame: '#495266', trim: '#b2b4b9', lip: .363,
      glass: ['#465a69', '#3f5468'], handles: true });
  }
  m.slab(f, 7.181, 25.527, -.832, .082, -1.616, .76, stone, 'flrt');
  m.slab(f, 8.344, 24.76, -.872, -.093, .753, 1.067, wallColor, 'flrt');
  m.slab(f, 14.252, 18.858, -.895, .093, .371, 1.917, wallColor, 'flrt');
  m.slab(f, 36.811, 45.112, -.799, .082, -1.616, .43, wallColor, 'flrt');
  block(m, f, 8.321, 24.97, 3.074, 3.454, -1.62, 1.757, '#333841', matte, 'flrtu');
  if (!m.fine) return;
  wordmark(m, f, 'SHILLA STAY', 11.98, 3.136, 1.736, .266, '#eee6ce',
    { thick: .092, spacing: .28, stretch: 1.475, far: 0, depth: .053 });
  for (let i = 0; i < 17; i++) {
    const a = 8.463 + i * .966;
    block(m, f, a, a + .055, 3.001, 3.085, -1.545, 1.668, '#626977', steel, 'flru');
    block(m, f, a, a + .086, 3.023, 3.086, .7, .879, '#ffdaaa', { glow: 1.24, rough: .34 }, 'fu');
  }
}

function base(m, stone) {
  const walls = sides(main), shadow = m.finish('concrete', '#44444c');
  const lip = m.finish('concrete', '#8a8783');
  for (let i = 3; i < walls.length; i++) {
    const g = walls[i];
    if (i !== walls.length - 1) plain(m, g, 0, g.L, -.91, 12.36, lip);
    else {
      plain(m, g, 0, 1.45, -.91, 12.36, shadow);
      plain(m, g, 1.45, g.L, 7.636, 12.36, shadow);
      glazed(m, g, 1.45, g.L, -.91, 7.636, { cols: 3, rows: 1, tones: ['#27242b', '#2c2229'],
        frame: '#44373b', line: .517, plane: -.416, spandrel: 1.09 });
      reveal(m, g, 1.45, g.L, -.91, 7.636, -.417, 0, shadow, 'lrt');
    }
  }
  const apron = [[0, -1.4], [.97, -1.4], wing[0], wing[3], [49.65, -1], ...main.slice(4)];
  surface(m, apron, 12.36, lip);
  for (const g of [wall([0, -1.4], [1.051, -1.668]), wall([48.1, -.661], [49.65, -1])]) {
    plain(m, g, 0, g.L, -.921, 12.374, shadow);
  }
  // 뒤쪽 부속동의 지붕에서 보이는 흰색 면은 대로의 유리벽보다 낮다.
  deck(m, front, 29, 48.9, 12.386, -23.35, -16.7, '#ccc9c0');
  portico(m, stone);
  street(m, frame, lip);
}

export function shillaStaySamsung(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#989d99', .22, .3);
  base(m, stone);
  facade(m);
  restaurant(m);
  const core = sides(wing);
  for (const [i, f] of core.entries()) {
    if (i < 3) continue;
    if (i === 3) south(m, f, stone);
    else if (i === core.length - 1) {
      plain(m, f, 0, f.L, 12.36, 13.698, stone);
      north(m, f, stone);
    } else plain(m, f, 0, f.L, 12.36, 64.528, stone);
  }
  m.floor(wing, 64.528, stone);
  skyline(m, stone);
  return m.build('신라스테이 삼성');
}
