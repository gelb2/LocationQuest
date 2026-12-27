// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
import { face } from '../mason.js';
import { column, drum, metal, opening, wall } from './parts-modern.js';
import { inscription, voussoirs } from './relief-modern.js';

const glyphs = {
  院: [
    [[.63, 9.3], [.63, 1], [3.21, 1], [1.91, 3.88], [2.86, 4.96], [2.84, 6.39], [2.38, 7.04], [1.49, 7]],
    [[5.89, .46], [6.44, 1.34]], [[3.66, 2.83], [3.76, 1.8], [9.37, 1.8], [9.11, 2.92]], [[4.24, 3.55], [8.55, 3.55]],
    [[3.36, 5.35], [9.31, 5.35]], [[5.22, 5.48], [4.98, 7.58], [4.27, 8.49], [2.96, 9.48]],
    [[7.15, 5.48], [7.15, 8.8], [7.59, 9.13], [9.22, 9.13], [9.55, 7.75]],
  ],
  醫: [
    [[4.9, .52], [.56, .52], [.56, 4.22], [4.72, 4.22]], [[2.07, .79], [1.49, 1.79]], [[1.86, 1.3], [4.59, 1.3]],
    [[1.37, 2.45], [4.44, 2.45]], [[2.97, 1.37], [2.94, 2.42], [1.58, 3.67]], [[2.96, 2.65], [4.4, 3.65]],
    [[5.32, 1.99], [6.08, 1.24], [6.08, .5], [8.28, .5], [8.28, 1.81], [9.41, 1.81]],
    [[5.74, 2.44], [8.84, 2.44], [7.03, 3.88], [5.24, 4.34]], [[6.16, 2.64], [7.29, 3.83], [9.47, 4.39]],
    [[.61, 5.09], [9.36, 5.09]], [[1.42, 9.5], [1.42, 6.18], [8.55, 6.18], [8.55, 9.48], [1.42, 9.48]],
    [[3.98, 5.15], [3.98, 6.69], [2.95, 7.59]], [[5.89, 5.19], [5.89, 7.37], [8.12, 7.37]], [[1.52, 8.43], [8.49, 8.43]],
  ],
  韓: [
    [[.61, 1.73], [4.82, 1.73]], [[2.71, .4], [2.71, 2.79]], [[.99, 2.96], [4.31, 2.96], [4.31, 6], [.99, 6], [.99, 2.96]],
    [[1.12, 4.46], [4.15, 4.46]], [[.49, 7.32], [4.94, 7.32]], [[2.66, 6.16], [2.66, 9.59]],
    [[5.5, 1.57], [8.68, 1.57], [8.68, 2.95]], [[6.83, .45], [6.18, 2.95]], [[5.09, 2.99], [9.64, 2.99]],
    [[5.59, 3.95], [8.95, 3.95], [8.95, 5.45], [5.59, 5.45], [5.59, 3.95]],
    [[9.13, 6.43], [5.79, 6.43], [5.79, 7.86]], [[5.1, 7.86], [9.59, 7.86]], [[7.83, 5.68], [7.83, 9.49]],
  ],
  大: [[[.95, 3.47], [9.09, 3.47]], [[5.16, .57], [4.89, 4.42], [4.07, 6.37], [2.15, 8.41], [.62, 9.21]],
    [[5.2, 3.57], [6.05, 5.97], [7.91, 8.13], [9.39, 9.18]]],
};

const cx = 23.24, front = face(cx, 4.9, 0, 1);

function tablet(m, s) {
  const b = '#f3ecdc';
  m.slab(front, -1.29, 1.29, 6.52, 7.22, -.32, .123, s.copper, 'flrt');
  if (!m.fine) return;
  m.slab(front, -1.41, 1.41, 7.17, 7.29, -.39, .176, s.edge, 'flrtu');
  m.slab(front, -.87, .87, 6.59, 7.11, .119, .153, s.edge, 'flrtu');
  for (const [i, c] of [...'院醫韓大'].entries()) {
    inscription(m, front, glyphs[c], -.774 + i * .397, 6.666, .181, .356, b, c === '醫' ? .044 : .068);
  }
  for (const side of [-1, 1]) {
    const a = side * 1.31, d = side * 2.89;
    m.slab(front, Math.min(a, d), Math.max(a, d), 7.06, 7.18, -.3, .087, s.copper, 'flrtu');
    m.slab(front, d - .219, d + .219, 6.42, 7.43, -.36, .193, s.edge, 'flrt');
    m.slab(front, d - .29, d + .29, 7.29, 7.42, -.41, .26, s.copper, 'flrtu');
    for (let j = 0; j < 4; j++) {
      const x = cx + side * (1.484 + j * .312);
      drum(m, x, 4.82, .082, .142, 6.53, 6.78, s.trim, { sides: 6, cap: false });
      drum(m, x, 4.82, .142, .081, 6.78, 7.08, s.trim, { sides: 6, cap: false });
    }
  }
  drum(m, cx, 4.8, .158, .097, 7.27, 7.68, s.copper, { sides: 10 });
  drum(m, cx, 4.8, .186, .1, 7.67, 7.88, s.copper, { sides: 10 });
}

function carriage(m, f, r, half, s, main = false) {
  const spring = 3.19, arch = opening(-r, r, .83, spring + r, r, m.fine ? 18 : 6);
  m.plate(f, opening(-half, half, -1.46, 6.34), [arch], 0, s.brick, { back: true, depth: .47, eaves: 6.31 });
  const base = arch.slice(2);
  const tips = p => base.map(([x, y]) => [x * (1 + p / r), y + (y - spring) * p / r]);
  m.band(f, base, .103, tips(.517), .103, s.trim);
  m.slab(f, -half, half, 6.03, 6.23, -.02, .205, s.trim, m.fine ? 'flrtu' : 'f');
  m.slab(f, -half - .174, half + .174, 6.23, 6.49, -.08, .284, s.curb, m.fine ? 'flrtu' : 'f');
  for (const side of [-1, 1]) {
    const a = (half + r) / 2 * side, w = (half - r) / 2;
    m.slab(f, a - w, a + w, -1.46, 6.01, -.019, .116, s.trim, 'flrt');
  }
  if (!m.fine) return;
  voussoirs(m, f, 0, spring, .093, r, r, .526, .098, s.trim, { stones: 11, joint: .025, key: .31 });
  m.band(f, tips(.412), .225, tips(.459), .225, s.ochre);
  for (const side of [-1, 1]) {
    const [x, , z] = m.on(f, side * (r + .255), 0, .12);
    column(m, x, z, .816, spring, .258, s.trim, { sides: 12 });
    const u = side * (half - .287);
    m.slab(f, u - .343, u + .343, -1.46, 1.19, 0, .26, s.curb, 'flrt');
    m.slab(f, u - .303, u + .303, 3.26, 5.54, 0, .194, s.trim, 'flrt');
    m.slab(f, u - .354, u + .354, 5.47, 5.76, 0, .28, s.trim, 'flrtu');
    m.slab(f, u - .391, u + .391, 5.76, 6.03, 0, .364, s.trim, 'flrtu');
  }
  if (main) m.slab(f, -.319, .319, 5.22, 6.15, 0, .365, s.trim, 'flrtu');
}

export function carriagePorch(m, s) {
  carriage(m, front, 1.94, 3.321, s, true);
  for (const sign of [-1, 1]) carriage(m, face(cx + sign * 3.321, 2.01, sign, 0), 1.963, 2.89, s);
  m.box(cx - 3.33, cx + 3.33, -1.58, .834, -.96, 5.16, s.curb, 'fblrt');
  m.box(cx - 3.45, cx + 3.45, 5.683, 6.505, -.96, 5.01, s.cream, 'ut');
  const n = m.fine ? 5 : 1;
  for (let i = 0; i < n; i++) {
    const r = 2.42 + i * .043;
    m.slab(front, -r, r, -1.36, .834 * (1 - i / n), .148, .26 + 1.618 * (i + 1) / n, s.curb, 'flrt');
  }
  for (const side of [-1, 1]) {
    const u = side * 2.84;
    const a = u - .26, b = u + .26;
    const lo = [a + cx, b + cx, 4.88, 6.97], hi = [a + cx, b + cx, 4.88, 5.24];
    m.block(lo, -.12, hi, 1.21, s.curb, 'flrt');
  }
  tablet(m, s);
  if (!m.fine) return;
  m.bar(front, 0, 5.266, -2.39, [.037, .831, .037], '#3b3936', metal);
  for (const [y, low, high, color] of [[4.462, .091, .212, '#2e2826'], [4.609, .176, .249, '#e5cf9b'], [4.951, .261, .062, '#413930']]) {
    drum(m, cx, 2.51, low, high, y, y + (y > 4.5 && y < 4.7 ? .343 : .157), null, {
      color, material: color === '#e5cf9b' ? { rough: .34, glow: .61 } : metal, sides: 6,
    });
  }
  const door = face(cx, -.769, 0, 1);
  wall(m, door, -2.86, 2.86, .796, 5.89, s.cream, [{ u0: -1.14, u1: 1.14, y0: .841, y1: 4.21, bars: [3, 3], door: true }],
    { depth: .047, glass: '#625a4f', frame: '#31271d' });
  for (const y of [2.91, 4.21]) m.slab(door, -1.24, 1.24, y, y + .187, 0, .125, s.edge, 'flrtu');
}
