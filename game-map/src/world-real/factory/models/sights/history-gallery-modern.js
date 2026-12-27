// 정본: [서울역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#서울역사박물관)
import { face } from '../mason.js';
import { wall } from './parts-modern.js';

const f = face(86.838, -66.265, 1, 0);

// 지붕의 두 끝에서는 위쪽으로 말린 금속 덮개가 솟는다.
function hood(m, side, finish, edge) {
  const u = 20.37 * side;
  const point = (t, depth) => [u - side * 2.89 * Math.sin(t), 14.325 + Math.cos(t) * 1.682, depth - 1.67];
  const a = point(Math.PI / 2, -.741), c = point(Math.PI / 2, .74);
  const n = m.fine ? 9 : 3;
  for (let j = 0; j < n; j++) {
    const t = Math.PI * j / (2 * n), s = Math.PI * (j + 1) / (2 * n);
    const left = point(t, -.741), right = point(s, -.741), top = point(t, .74), end = point(s, .74);
    m.sheet(f, [left, top, end, right], edge, [-side, 1, 0]);
    if (j + 1 < n) {
      m.sheet(f, [c, top, end], finish);
      m.sheet(f, [a, left, right], finish, [0, 0, -1]);
    }
  }
  const at = z => [u, 14.312, z];
  m.sheet(f, [at(-2.411), point(0, -.741), point(0, .74), at(-.93)], finish, [side, 0, 0]);
  m.sheet(f, [c, at(-.93), point(0, .74)], finish);
  m.sheet(f, [a, at(-2.411), point(0, -.741)], finish, [0, 0, -1]);
}

export function gallery(m, trim, stone, edge) {
  const recessed = m.finish('metal-cassette', '#553835', .21, .27);
  const windows = [];
  for (let i = -2; i < 2; i++) {
    const u = i * 6;
    windows.push({ u0: u + .209, u1: u + 5.79, y0: 8.061, y1: 9.737, bars: [3, 0] });
    windows.push({ u0: u + .209, u1: u + 5.79, y0: 10.06, y1: 13.482, bars: [3, 1] });
  }
  wall(m, f, -18.26, 18.26, 7.182, 14.265, stone, windows, { depth: .213, glass: '#a7b4bd', frame: '#858a82' });
  m.slab(f, -18.17, 18.17, 14.082, 14.662, -.243, .154, trim, 'flrtu');
  m.slab(f, -18.14, 18.14, 7.256, 7.935, -.185, .12, trim, 'ftu');
  m.slab(f, -18.73, 18.73, 9.72, 10.078, -.137, .15, trim, 'ftu');
  for (let j = -3; j <= 3; j++) {
    const u = j * 6;
    m.slab(f, u - .19, u + .19, 7.265, 14.758, -.207, .191, trim, 'flrt');
    if (!m.fine) continue;
    for (const v of [u - .18, u + .18]) m.slab(f, v - .019, v + .019, 7.251, 14.682, .17, .212, recessed, 'flr');
  }
  for (const s of [-1, 1]) {
    const a = s < 0 ? -20.481 : 18.177, b = s < 0 ? -18.177 : 20.481;
    const side = face(87.257, -66.265, 1, 0);
    const holes = [{ u0: a + .096, u1: b - .09, y0: 7.328, y1: 13.481, bars: [1, 2] }];
    wall(m, side, a, b, 6.89, 14.296, trim, holes, { depth: .167, glass: '#86969e', frame: '#817166' });
    m.slab(side, a, b, 6.89, 14.296, -.694, 0, trim, 'lrtu');
    hood(m, s, edge, stone);
    if (!m.fine) continue;
    for (let i = 1; i < 9; i++) m.slab(side, a + .25 * i, a + .25 * i + .047, 7.286, 13.51, -.077, .054, recessed, 'flr');
  }
  if (!m.fine) return;
  for (const u of [-9, -3, 3, 9]) {
    for (const x of [u - 1.35, u, u + 1.35]) m.slab(f, x - .052, x + .052, 11.878, 13.429, -.184, .072, recessed, 'flr');
    for (const y of [11.847, 12.662, 13.342]) m.slab(f, u - 1.39, u + 1.39, y, y + .088, -.181, .112, recessed, 'ftu');
  }
}
