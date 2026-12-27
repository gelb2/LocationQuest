// 정본: [환기미술관 별관](../../../../../../design/landmarks/MODERN-CANON.md#환기미술관-별관)
// 서쪽 정문을 지나 계단을 오르면 기획전시실과 본관으로 향하는 마당이 나온다.
import { Mason, face } from '../mason.js';
import { strokesOf } from '../letters.js';
import { belt, stairs, wall } from './parts-modern.js';

const west = face(0, -8.55, -1, 0);
const outline = [[0, 0], [15.41, 0], [15.41, -8.55], [0, -8.55]];
const steel = { rough: .4, metal: .49 };

function banner(m, s) {
  m.slab(west, 5.27, 6.839, 5.517, 10.809, .089, .158, s.cloth, 'fblrtu');
  m.slab(west, 4.75, 7.282, 10.849, 10.909, .084, .193, s.cap, 'fblrtu');
  for (const u of [4.792, 5.516, 6.608, 7.244]) {
    m.slab(west, u - .029, u + .029, 10.777, 10.949, -.026, .179, s.cap, 'flrtu');
  }
  for (const u of [5.347, 6.745]) m.slab(west, u - .044, u + .044, 5.506, 5.585, -.012, .175, s.cap, 'flrtu');
  if (!m.fine) return;
  // 위에서 아래로 읽는 영문. 획 전체를 시계 방향으로 돌린다.
  let y = 10.426;
  for (const ch of 'WHANKI MUSEUM') {
    for (const stroke of strokesOf(ch)) {
      for (let j = 1; j < stroke.length; j++) {
        const to = ([a, b]) => [5.853 + .397 * b, y - .318 * a];
        const [x, h] = to(stroke[j - 1]), [u, t] = to(stroke[j]);
        const k = .022 / (Math.hypot(u - x, t - h) || 1), dx = (t - h) * k, dy = (x - u) * k;
        m.leaf(west, [[x + dx + dy, h + dy - dx, .174], [u + dx - dy, t + dy + dx, .174],
          [u - dx - dy, t - dy + dx, .174], [x - dx + dy, h - dy - dx, .174]], '#fbf9ee', { rough: .67 });
      }
    }
    y -= ch === ' ' ? .243 : .372;
  }
}

function ascent(m, s) {
  const path = face(-.507, -9.346, -1, 0);
  stairs(m, path, 0, 2.349, -.974, .438, 0, s.step, { n: 12, tread: .29, bottom: -2.421 });
  m.slab(path, 0, 2.36, -2.432, .439, -.615, 0, s.step, 'lrt');
  stairs(m, path, 0, 2.362, .438, 1.522, -2.815, s.step, { n: 8, tread: .275, bottom: -2.447 });
  m.slab(path, 0, 2.361, -2.449, 1.524, -4.475, -2.815, s.step, 'blrt');
  if (!m.fine) return;
  const bar = (a, b, r) => m.parts.bar(m.place(a), m.place(b), r, '#bec1b7', { ...steel, sides: 8 });
  const points = [[-3.989, -.974], [-3.727, -.853], [-2.297, -.261], [-.522, .438], [.107, .438],
    [1.194, .98], [2.303, 1.522], [2.668, 1.522]];
  for (const [j, [x, y]] of points.entries()) {
    const z = -7.928, h = y + .869;
    if (j !== 0 && j !== 3) bar([x, y - .076, z], [x, h, z], .033);
    if (j === 0) continue;
    const [a, b] = points[j - 1];
    bar([a, b + .869, z], [x, h, z], .035);
  }
}

function roof(m, s) {
  m.box(0, 15.41, 5.181, 11.334, -8.55, 0, s.white, 'fblr');
  m.box(.019, 15.39, 11.286, 11.441, -8.528, -.023, s.roof, 't');
  belt(m, outline, 11.319, 11.581, .026, s.cap, undefined, 11.441);
  for (const x of [.208, 13.536]) {
    m.box(x, x + 1.029, 11.437, 11.727, -2.938, -1.848, s.cap);
    m.box(x - .009, x + 1.041, 11.703, 12.102, -2.912, -1.886, s.gray);
    if (!m.fine) continue;
    m.box(x - .052, x + 1.087, 12.102, 12.158, -2.959, -1.839, s.cap);
    for (const u of [x - .028, x + 1.049]) {
      for (let j = 0; j < 6; j++) {
        const h = 11.742 + j * .063;
        m.box(u - .025, u + .027, h, h + .025, -2.895, -1.896, s.trim, 'lrt');
      }
    }
  }
  if (!m.fine) return;
  for (let i = 1; i < 19; i++) {
    const x = 15.41 * i / 19;
    m.box(x - .013, x + .014, 11.426, 11.471, -8.531, -.032, s.trim, 'lrt');
  }
  for (let i = 1; i < 12; i++) {
    const z = -8.55 * i / 12;
    m.box(-.036, .067, 11.33, 11.587, z - .014, z + .014, s.trim, 'lt');
  }
}

function arcade(m, s) {
  const inner = face(0, -6.541, 0, -1);
  wall(m, inner, -15.41, 0, -2.016, 5.21, s.white,
    [{ u0: -5.375, u1: -.159, y0: 2.045, y1: 4.864, bars: [3, 0] }],
    { frame: '#b4b7b6', glass: '#567082', depth: .149 });
  m.box(0, 15.41, -2.018, 5.214, -6.541, 0, s.white, 'flr');
  m.box(0, 15.41, 5.063, 5.219, -8.55, -6.519, s.gray, 'u');
  m.slab(west, 0, 2.012, 4.969, 5.219, -.12, .093, s.cap, 'flrtu');
  m.box(0, 5.425, -2.126, 2.049, -6.58, -6.504, s.step, 'blr');
  if (m.fine) m.box(-.047, 5.431, 1.944, 2.072, -6.726, -6.524, s.trim, 'blrtu');
}

export function whankiAnnex(lib, place = {}) {
  const m = new Mason(lib, place);
  const s = {
    white: m.finish('brick', '#e7dfd5', .267, .261),
    step: m.finish('stone', '#b6b4ac', .39, .46),
    cap: m.finish('metal-cassette', '#707680', .41, .432),
    roof: m.finish('metal-cassette', '#c8cbcb', .299, .283),
    trim: m.finish('metal-cassette', '#989c9c', .352, .338),
    gray: m.finish('concrete', '#575c62', .351, .312),
    cloth: m.finish('stucco', '#9389b8', .113, .14),
  };
  arcade(m, s);
  roof(m, s);
  ascent(m, s);
  banner(m, s);
  return m.build('whanki-annex');
}
