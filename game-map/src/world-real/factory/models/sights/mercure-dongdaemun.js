// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 동호로를 따라 펼쳐진 객실동이 남쪽 끝에서 골목을 향해 꺾인다.
import { Mason, front } from '../mason.js';
import { deck, roomGlow } from '../curtain.js';
import { wordmark } from './parts-hotel4-type.js';
import { block, glazed, grid, inset, matt, plain, sides, steel } from './parts-hotel.js';
import { coolers, doors, panels, soffit, plinth, reveal, roof, wrapBand } from './parts-hotel4.js';

const main = [[.1, 0], [36.5, 0], [36.4, -9.45], [33.4, -9.4], [33.25, -10.85],
  [28.05, -14.25], [26.05, -14.15], [26, -15.4], [22.65, -17.25], [11, -17.45],
  [10.85, -24.4], [8.8, -24.35], [8.7, -26.05], [1.65, -25.95], [1.6, -6.95], [0, -6.9]];
const upper = [...main.slice(0, 13), [.65, -25.95], [.65, -6.95], [0, -6.9]];
export const footprint = [main];

function skyline(m, stone) {
  const y = 68.8;
  roof(m, upper, y, crown, stone, m.finish('concrete', '#97927f'));
  panels(m, 2.45, 9.3, -21.5, -.85, y + .11, 4, 10, '#30434f', '#777e7d', .055, .11);
  deck(m, front, 9.5, 35.7, y + .06, -7.85, -.85, '#6b795c');
  for (const x of [11, 24.55]) panels(m, x, x + 8.8, -7.2, -2.25, y + .23, 5, 3, '#7b8885', '#b2b3a4', .11, .23);
  plinth(m, [[11.1, -9.25], [24.8, -9.25], [24.8, -15.35], [22, -16.65], [11.1, -16.65]], y, y + 2.3, stone);
  coolers(m, 27, 31, -11.55, -8.35, y, 1.8, 2);
  coolers(m, 2.8, 7.7, -25, -22.1, y, 1.5, 2);
}

const first = 7.191, pitch = 3.219, head = 5.965, crown = 69.254;
const metal = '#586373', amber = '#e3ad55', joint = '#273445';
const sky = { rough: .161, metal: .286, glow: -.19 };
const glass = ['#65849e', '#4c708a', '#314c67', '#496c93', '#89a9c5'];

// 맨 윗줄부터 읽는다. Y는 노란 판, s는 작은 창, L과 R은 열리는 쪽이 서로 다른 두 칸 창이다.
// 네 층 주기로 되풀이되는 위치와 현관 바로 위 배열을 구분한다.
const courses = [
  'YsR-sYYssYR-sYYssYR-sYR-',
  'YssYL-sYR-YsL-YsR-YsYssY',
  'YsR-sYL-sYR-sYL-sYR-L-sY',
  'R-YsL-YsL-YssYR-sYYsL-sY',
];
const lobbyRow = 'sYL-sYL-sYL-sYL-sYL-sYL-';

function shutter(m, f, a, b, y, kind, finish, i, j) {
  const wide = kind === 'L' || kind === 'R', yellow = kind === 'Y';
  const h = 2.536, edge = .072, u = a + edge, v = b - edge;
  const seed = (i * 17 + j * 23 + 41 * (i + 3) * (j + 5)) % 107;
  const tint = glass[seed % glass.length];
  if (!m.fine) {
    block(m, f, a, b, y, y + h, 0, .054, yellow ? amber : tint, yellow ? matt : sky, 'f');
    return;
  }
  const g = yellow ? -.17 : -.327;
  reveal(m, f, a, b, y, y + h, g, 0, finish);
  block(m, f, a, b, y, y + h, g - .04, g, yellow ? amber : joint, yellow ? matt : steel, 'f');
  if (yellow) return;
  const p = wide ? kind === 'L' ? u + .805 : v - .805 : 0;
  const left = kind === 'R' ? p + .043 : u, right = kind === 'L' ? p - .043 : v;
  const light = { ...sky, glow: roomGlow('glass', seed / 107, -.121) };
  const panel = (a, b, low, high, color) => block(m, f, a, b, low, high, g, g + .031, color, light, 'f');
  panel(left, right, y + edge, y + 1.034, glass[(seed + 1) % glass.length]);
  panel(left, right, y + 1.119, y + h - edge, tint);
  if (wide) {
    panel(kind === 'R' ? u : p + .043, kind === 'R' ? p - .043 : v, y + edge, y + h - edge, tint);
    block(m, f, p - .032, p + .032, y + edge, y + h - edge, g, -.198, joint, steel, 'flr');
  }
}

function facade(m, f, finish) {
  const col = f.L / 24;
  if (!m.fine) plain(m, f, 0, f.L, head, crown, finish);
  let last = head;
  for (let j = 0; j < 19; j++) {
    const row = j ? courses[(18 - j) % 4] : lobbyRow;
    const y = first + pitch * j;
    if (m.fine) plain(m, f, 0, f.L, last, y, finish);
    let x = 0;
    for (let i = 0; i < 24; i++) {
      const ch = row[i];
      if (ch === '-') continue;
      const a = i * col + .309, b = (i + (row[i + 1] === '-' ? 2 : 1)) * col - .309;
      if (m.fine) plain(m, f, x, a, y, y + 2.536, finish);
      shutter(m, f, a, b, y, ch, finish, i, j);
      x = b;
    }
    last = y + 2.536;
    if (m.fine) plain(m, f, x, f.L, y, last, finish);
  }
  if (m.fine) plain(m, f, 0, f.L, last, crown, finish);
  wordmark(m, f, 'MERCURE HOTEL', 8.403, 67.964, .011, 1.137, '#fffbf2', {
    spacing: .226, thick: .132, stretch: 1.12, edge: '#524b44', depth: .216, finish: { rough: .32, metal: .28, glow: 1.52 },
  });
}

function narrow(m, f, stone) {
  const start = first - .344, end = start + 19 * pitch;
  plain(m, f, 0, f.L, head, start, stone);
  for (const [a, b, u] of [[0, 5.06, 3.081], [5.06, f.L, 8.103]]) {
    grid(m, f, a, b, start, end, { cols: 1, rows: 19, w: 1.269, h: 2.536, storey: pitch, sill: .344,
      ends: [u - a - .69, b - u - .69], wall: stone, line: .07, bar: 1.086, frame: joint, tones: glass, depth: .262, seed: a });
  }
  plain(m, f, 0, f.L, end, crown, stone);
}

// 골목이 꺾일 때 사진 왼쪽 끝에 드러난 세 층. 그 너머는 지붕과 윤곽만 쓴다.
function lane(m, f, stone) {
  plain(m, f, 0, 15.426, head, crown, stone);
  plain(m, f, 15.426, f.L, head, 57.706, stone);
  grid(m, f, 15.426, f.L, 57.706, 67.377, { cols: 2, rows: 3, w: 1.27, h: 2.536, storey: pitch,
    sill: .344, wall: stone, frame: joint, bar: 1.086, line: .076, depth: .236, tones: glass, seed: 31 });
  plain(m, f, 15.426, f.L, 67.377, crown, stone);
}

function rail(m, f) {
  const count = Math.max(1, Math.round(f.L / 1.331));
  for (let i = 0; i <= count; i++) {
    if (!m.fine && i !== count && i % 4) continue;
    const u = .238 + (f.L - .476) * i / count;
    block(m, f, u - .043, u + .043, crown, 69.943, -.184, -.079, '#8a9296', steel, 'flr');
  }
}

const board = '#3a4149', silver = '#858c90';
function plant(m, f, mid, w, width, h) {
  const a = mid - width / 2, b = mid + width / 2;
  block(m, f, a, b, -.295, h, w - .406, w + .291, '#989ca1', matt, 'flrt');
  block(m, f, a + .02, b - .02, h, h + .395, w - .389, w + .273, '#536720', matt, 'flrt');
  if (!m.fine) return;
  for (let i = 0; i < 6; i++) {
    const x = a + width * (i + .5) / 6, y = h + .432 + .043 * Math.sin(i + mid);
    const one = m.place(m.on(f, x, h + .147 + i * .015, w)), two = m.place(m.on(f, x, y, w));
    m.parts.bar(one, two, width * .112, i % 2 ? '#748c3d' : '#637a2e', { sides: 6, end: width * .079, caps: true });
  }
}

function store(m, f, stone) {
  const panes = ['#444d56', '#3e525e', '#384858', '#68727a', '#5e6a74'];
  for (const [i, [a, b]] of [[.464, 5.237], [6.195, 14.58], [15.63, 20.795],
    [21.706, 30.449], [31.389, 35.514]].entries()) {
    const entry = i === 2, y = entry ? head : 5.015, cols = entry ? 5 : Math.round((b - a) / 1.116);
    const w = entry ? -.391 : -.272;
    plain(m, f, a, b, -.795, .026, stone);
    if (!entry) plain(m, f, a, b, y, head, stone);
    reveal(m, f, a, b, .026, y, w, 0, stone);
    if (entry) {
      block(m, f, a, b, .026, y, w - .067, w, '#1d292e', sky, 'f');
      for (const [u, v, color] of [[a, 17.14, '#263b38'], [17.14, 19.259, '#35363b'], [19.259, b, '#222e33']]) {
        block(m, f, u, v, .068, 5.019, w, w + .063, color, { rough: .133, metal: .45, glow: -.12 }, 'f');
      }
      continue;
    }
    glazed(m, f, a, b, .026, y, { cols, rows: 2, spandrel: .131, line: .099,
      frame: board, tones: panes, finish: sky, plane: w, seed: i * 26 });
    const count = Math.max(2, Math.floor((b - a) / 1.538));
    for (let j = 0; j < count; j++) plant(m, f, a + (j + .5) * (b - a) / count, .307, (b - a) / count - .067, .752);
  }
  for (const [a, b] of [[0, .464], [5.237, 6.195], [14.58, 15.63], [20.795, 21.706],
    [30.449, 31.389], [35.514, f.L]]) plain(m, f, a, b, -.795, head, stone);
  const u = 18.211;
  block(m, f, 15.631, 20.795, 5.026, head, -.421, .028, board, steel, 'flru');
  wordmark(m, f, 'MERCURE HOTEL', u, 5.457, .031, .338, '#faf9f4',
    { spacing: .261, stretch: 1.082, thick: .117, edge: '#44444a', depth: .106 });
  wordmark(m, f, 'AMBASSADOR SEOUL DONGDAEMUN', u, 5.17, .033, .173, '#fefcfa',
    { spacing: .198, stretch: 1.069, thick: .126, edge: '#454950', depth: .067 });
  const shine = { rough: .225, metal: .595, glow: .429 };
  for (const x of [u - 2.164, u + 2.07]) block(m, f, x, x + .094, -.098, 5.018, -.351, .281, '#e6e1d9', shine, 'flr');
  block(m, f, u - 2.071, u + 2.067, 4.929, 5.018, -.362, .281, '#efebe1', shine, 'ftu');
  doors(m, f, u, .026, -.239, 2.071, 2.499, { frame: silver, glass: ['#454f5e', '#404855'], trim: '#869095' });
  if (!m.fine) return;
  for (const x of [u - 1.071, u + .994]) block(m, f, x, x + .083, 2.492, 4.93, -.335, -.028, silver, steel, 'flr');
  block(m, f, u - 2.438, u + 2.459, 2.392, 2.592, -.239, .023, '#777d82', steel, 'ftu');
  for (const x of [u - 2.46, u + 2.509]) {
    m.parts.bar(m.place(m.on(f, x, -.053, .537)), m.place(m.on(f, x, .567, .537)), .242, '#848a8e', { sides: 12, end: .314, caps: true });
    m.parts.bar(m.place(m.on(f, x, .562, .537)), m.place(m.on(f, x, .804, .537)), .317, '#5d711e', { sides: 10, end: .167, caps: true });
  }
  block(m, f, 14.679, 15.382, -.09, 1.972, 0, .388, '#d6d3cf', steel, 'flrt');
  for (const y of [.251, 1.587]) block(m, f, 14.699, 15.372, y, y + .031, .381, .411, board, steel, 'f');
  block(m, f, 21.021, 21.471, 1.197, 1.757, 0, .104, '#cacbca', steel, 'flrtu');
}

export function mercureDongdaemun(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#c6cdd6', .155, .174);
  const faces = sides(main), top = sides(upper);
  store(m, faces[0], stone);
  for (const f of faces.slice(1)) plain(m, f, 0, f.L, -.795, head, stone);
  facade(m, top[0], stone);
  narrow(m, top[1], stone);
  lane(m, top[13], stone);
  for (const [i, f] of top.entries()) {
    if (i > 1 && i !== 13) plain(m, f, 0, f.L, head, crown, stone);
    rail(m, f);
  }
  wrapBand(m, sides(inset(upper, .19)), 69.943, 70, .114, m.finish('metal-cassette', metal), true);
  soffit(m, [[.65, -6.95], [1.6, -6.95], [1.65, -25.95], [.65, -25.95]], head, stone);
  skyline(m, stone);
  return m.build('머큐어 앰배서더 서울 동대문');
}
