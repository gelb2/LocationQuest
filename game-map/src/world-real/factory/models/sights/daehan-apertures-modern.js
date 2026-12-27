// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
import { holesAt, metal, pediment, wall } from './parts-modern.js';
import { cellar, wedges } from './daehan-court-modern.js';

const iron = '#483c34', upper = 7.18;

// 모서리를 깎은 높은 방 옆, 굽은 차양 아래에 있는 두 짝 문.
function sideDoor(m, f, c, s) {
  const door = m.finish('metal-cassette', '#a4a4a0', .32, .37);
  const arc = t => [c + 1.01 * t, 3.92 - .246 * t * t];
  const profile = Array.from({ length: m.fine ? 17 : 5 }, (_, i) => arc(2 * i / (m.fine ? 16 : 4) - 1));
  m.edge(f, profile, -.094, .903, s.copper, false, false);
  m.band(f, profile.map(([x, y]) => [x, y - .078]), .903, profile, .903, s.copper);
  m.edge(f, profile.map(([x, y]) => [x, y - .078]), -.094, .903, s.copper, false, true);
  for (let i = 0; i < 4; i++) {
    m.slab(f, c - 1, c + 1, -1.56, .898 - .213 * i, -.036, .416 + .296 * i, s.trim, 'flrt');
  }
  if (!m.fine) return;
  const grille = (x, a, y, b, h) => m.parts.bar(m.place(m.on(f, x + a, y, -.126)), m.place(m.on(f, x + b, h, -.126)), .013, iron, { ...metal, sides: 4 });
  for (const d of [-1, 1]) {
    const x = c + .351 * d;
    m.slab(f, x - .347, x + .347, .89, 1.82, -.247, -.143, door, 'flrt');
    for (const k of [-.16, .16]) m.slab(f, x + k - .122, x + k + .122, .987, 1.7, -.16, -.117, s.grey, 'flrtu');
    for (const k of [-.313, .313]) m.slab(f, x + k - .034, x + k + .034, 1.79, 2.97, -.246, -.132, door, 'flrt');
    m.slab(f, x - .35, x + .35, 2.87, 3.019, -.246, -.135, door, 'flrt');
    const a = c + .872 * d;
    m.bar(f, a, 3.21, .062, [.055, .93, .055], iron, metal);
    m.parts.bar(m.place(m.on(f, a, 3.129, .05)), m.place(m.on(f, a, 3.671, .79)), .045, iron, { ...metal, sides: 4 });
    m.bar(f, c + .077 * d, 1.866, -.083, [.066, .083, .089], '#a68e57', metal);
    for (let j = -3; j < 6; j++) {
      const y = 1.78 + .224 * j;
      const lo = Math.max(1.8, y), hi = Math.min(2.91, y + .723);
      if (hi <= lo) continue;
      for (const k of [-1, 1]) grille(x, k * (.288 - .576 * (lo - y) / .723), lo, k * (.288 - .576 * (hi - y) / .723), hi);
    }
  }
}

function bay(m, f, length, s) {
  const c = length / 2;
  const holes = holesAt([c], [
    { w: 1.827, pane: 'bay', y0: .917, y1: 3.312, bars: [1, 0] },
    { w: 2.116, y0: 5.925, y1: 6.913, bars: [2, 0], pane: 'high' },
  ]);
  wall(m, f, 0, length, -1.56, upper, s.brick, holes, { glass: '#505f61', frame: '#c6c6b8' });
  cellar(m, f, 0, length, [c], s);
  pediment(m, f, c - 1.093, c + 1.093, 3.817, .376, s.trim, { inner: s.grey, out: .205, thick: .186 });
  if (!m.fine) return;
  m.slab(f, c - 1.14, c + 1.14, 3.31, 3.662, -.06, .154, s.grey, 'flrt');
  m.bar(f, c, 2.985, -.188, [1.82, .058, .077], '#c6c6b8', metal);
  for (let k = -4; k <= 4; k++) {
    const x = c + k * .234;
    m.slab(f, x - .033, x + .033, 3.302, 3.603, .115, .186, s.trim, 'flru');
  }
  for (const d of [-1, 1]) {
    const x = c + d;
    m.slab(f, x - .094, x + .094, .911, 3.344, -.04, .114, s.trim, 'flr');
    m.slab(f, x - .114, x + .114, 3.089, 3.34, .045, .147, s.trim, 'flru');
    m.slab(f, c + d * 1.133 - .105, c + d * 1.133 + .105, 5.912, 6.941, -.04, .143, s.trim, 'flr');
  }
  m.slab(f, c - 1.28, c + 1.28, 5.783, 5.944, -.04, .19, s.trim, 'flrtu');
}

function portal(m, f, length, s) {
  const c = length / 2;
  const outline = [[0, 4.33], [.55, 4.33], [1.31, 5.382], [c, 6.414], [length - 1.31, 5.382], [length - .55, 4.33], [length, 4.33]];
  m.plate(f, [[0, 4.21], ...outline, [length, 4.21]], [], .118, s.brick, { back: true, rim: .524 });
  m.band(f, outline, .196, outline.map(([x, y]) => [x, y + .138]), .196, s.trim);
  m.edge(f, outline.map(([x, y]) => [x, y + .138]), -.447, .196, s.copper, false, false);
  m.slab(f, c - .277, c + .277, 5.708, 6.64, .062, .263, s.trim, 'flrt');
  if (!m.fine) return;
  m.slab(f, c - .418, c + .418, 6.377, 6.54, -.41, .305, s.trim, 'flrtu');
  for (const u of [.49, 1.378, length - 1.378, length - .49]) {
    const h = u < 1 || u > length - 1 ? 4.89 : 5.6;
    m.slab(f, u - .253, u + .253, .313, h, -.265, .275, s.brick, 'flrt');
    for (const y of [4.503, h - .077]) m.slab(f, u - .309, u + .309, y, y + .142, -.306, .334, s.trim, 'flrtu');
  }
}

export function annexSide(m, { f, length, i }, s) {
  if (i === 6 || i === 8) return bay(m, f, length, s);
  const court = i === 14 || i === 15;
  let windows = [];
  if (i === 19) {
    windows = holesAt([7.56, 9.45, 11.11, 14.43, 16.21, 17.78, 20.43].map(x => (x - f.ox) / f.tx),
      [{ w: .895, y0: 1.01, y1: 3.614, arch: .105, bars: [1, 3] }]);
  } else if (court) {
    const pair = i === 14 ? [4.033, 5.957] : [.888, 2.716];
    const row = [{ w: .914, y0: .914, y1: 3.82, arch: .125, bars: [1, 3] }];
    windows = holesAt(pair, row);
    for (const h of windows) wedges(m, f, h, s);
    if (i === 14) wedges(m, f, holesAt([2.043], row)[0], s);
    cellar(m, f, 0, length, i === 14 ? [1.48, 3.94, 5.94] : pair, s);
    if (m.fine) m.bar(f, i === 14 ? .242 : .119, 2.38, .223, [.106, 4.903, .115], '#514239', metal);
  } else if (i === 9) {
    const c = length / 2;
    windows = [{ u0: c - .696, u1: c + .696, y0: .899, y1: 3.539, arch: .136, bars: [2, 0], door: true, pane: 'entrance' }];
    sideDoor(m, f, c, s);
  } else if (i === 13) {
    windows = holesAt([length / 2], [{ w: 2.355, y0: .914, y1: 4.175, arch: .288, bars: [2, 3] }]);
    portal(m, f, length, s);
  }
  wall(m, f, 0, length, -1.56, i >= 3 && i <= 8 ? upper : 4.79, s.brick, windows, { glass: '#555d61', frame: '#acaaa0' });
  if (m.fine && i === 19) for (const h of windows) m.slab(f, h.u0 - .07, h.u1 + .07, .897, 1.028, -.26, .124, s.trim, 'flrt');
}
