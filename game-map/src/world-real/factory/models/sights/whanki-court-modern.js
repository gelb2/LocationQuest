// 정본: [환기미술관 본관](../../../../../../design/landmarks/MODERN-CANON.md#환기미술관-본관)
// 지붕 한가운데 마당을 비워 둔다. 네 면의 유리블록이 낮은 처마 밑에서 모인다.
import { face } from '../mason.js';
import { drum, edges } from './parts-modern.js';

const width = 7.92, x = 20.48, z = -10.43, half = width / 2;
const inside = [[x - half, z + half], [x + half, z + half], [x + half, z - half], [x - half, z - half]];
const outside = [[14.15, -4.14], [26.81, -4.14], [26.81, -16.72], [14.15, -16.72]];

function glassBlock(m, s, f, u0, u1, y) {
  m.slab(f, u0, u1, y, 10.34, -.131, 0, s.block, 'f');
  if (!m.fine) return;
  const n = Math.round((u1 - u0) / .29);
  for (let j = 0; j <= n; j++) {
    const u = u0 + j * (u1 - u0) / n;
    m.slab(f, u - .009, u + .009, y, 10.31, -.027, .015, s.grid, 'f');
  }
  for (let j = 1; j < 10; j++) {
    const h = y + j * (10.31 - y) / 10;
    m.slab(f, u0, u1, h, h + .015, -.009, .021, s.grid, 'f');
  }
}

function door(m, s, f, y) {
  const a = width / 2 - 1.113, b = width - a;
  glassBlock(m, s, f, 0, a, y);
  glassBlock(m, s, f, b, width, y);
  m.leaf(f, [[a, y, -.078], [b, y, -.078], [b, 10.36, -.078], [a, 10.36, -.078]], '#435b60', { rough: .27, metal: .29 });
  if (!m.fine) return;
  for (const u of [a, a + .334, width / 2, b - .334, b]) {
    m.slab(f, u - .041, u + .041, y, 10.342, -.098, .038, s.edge, 'flr');
  }
  for (const h of [y, 9.927, 10.269]) {
    m.slab(f, a, b, h, h + .081, -.087, .052, s.edge, 'ftu');
  }
  for (const u of [3.864, 4.056]) {
    m.bar(f, u, 8.894, .031, [.037, .405, .226], '#d6d5cb', { metal: .57, rough: .32 });
  }
}

function slope(m, s, i) {
  const p = inside[i], q = inside[(i + 1) % 4], r = outside[(i + 1) % 4], t = outside[i];
  const mix = (a, b, k) => a.map((v, j) => v + k * (b[j] - v));
  const P = [p[0], 10.378, p[1]], Q = [q[0], 10.378, q[1]], R = [r[0], 11.114, r[1]], T = [t[0], 11.114, t[1]];
  m.poly([P, Q, R, T], s.copper, [0, 1, 0]);
  if (!m.fine) return;
  for (let k = 1; k < 12; k++) {
    const line = [mix(P, Q, (k - .023) / 12), mix(P, Q, (k + .023) / 12),
      mix(T, R, (k + .023) / 12), mix(T, R, (k - .023) / 12)];
    m.poly(line.map(([a, y, b]) => [a, y + .023, b]), s.trim, [0, 1, 0]);
  }
}

export function court(m, s) {
  const y = 7.464;
  m.box(14.15, 26.81, -4.217, y, -16.72, -4.14, s.stone, 'fbrt');
  for (const { i, f, length } of edges(outside)) {
    if (i !== 3) m.slab(f, 0, length, y, 11.114, -.18, 0, s.stone, 'f');
    slope(m, s, i);
  }
  for (const { i, f, length } of edges(inside)) {
    const g = face(f.ox + length * f.tx, f.oz + length * f.tz, -f.nx, -f.nz);
    if (i === 3) door(m, s, g, y);
    else glassBlock(m, s, g, 0, length, y);
    m.slab(g, -.01, length + .01, 10.213, 10.397, -.128, .165, s.trim, 'flrtu');
    if (m.fine) {
      m.slab(g, 0, .129, y - .025, 10.256, -.046, .129, s.trim, 'flr');
      m.slab(g, 0, length, y - .013, y + .111, -.03, .102, s.trim, 'ft');
    }
  }
  m.floor(inside, y + .018, s.paving);
  m.box(x - 1.263, x + 1.263, y, y + .049, z - 1.263, z + 1.263, s.gravel, 'fblrt');
  drum(m, x, z, .975, .884, y + .042, y + 1.12, s.dark, { sides: m.fine ? 28 : 9 });
  if (m.fine) {
    drum(m, x, z, .895, .891, y + 1.109, y + 1.159, s.gravel, { sides: 28 });
    drum(m, x, z, .264, .264, y + 1.155, y + 1.169, s.dark, { sides: 24 });
  }
}
