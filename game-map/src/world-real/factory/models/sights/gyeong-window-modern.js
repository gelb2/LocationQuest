// 정본: [경교장](../../../../../../design/landmarks/MODERN-CANON.md#경교장)
import { face } from '../mason.js';
import { metal, painted, sheet, wall } from './parts-modern.js';

const glazing = { glass: '#788086', depth: .212, frame: '#efebe0' };
export const windowRow = (centres, y0, y1, width, pane) => centres.map(x => ({
  u0: x - width / 2, u1: x + width / 2, y0, y1, bars: [0, 1], pane,
}));

export function sash(m, f, cuts, s) {
  if (!m.fine) return;
  for (const {u0, u1, y0, y1, arch = 0, door} of cuts) {
    if (door) continue;
    const finish = arch ? s.white : s.light, t = arch ? .082 : .046;
    const head = y1 - arch;
    for (const u of [u0, u1]) m.slab(f, u - t, u + t, y0 - .03, head, -.203, .039, finish, 'flr');
    m.slab(f, u0, u1, y0 - .039, y0 + .047, -.196, .018, finish, 'ft');
    if (!arch) m.slab(f, u0 - .053, u1 + .053, head - .054, head + .079, -.203, .021, finish, 'fu');
    m.slab(f, u0 - .091, u1 + .091, y0 - .109, y0 - .027, -.008, .091, s.trim, 'flrtu');
    m.slab(f, u0 + .016, u1 - .016, (head + y0) / 2 - .036, (head + y0) / 2 + .039, -.196, -.122, finish, 'ftu');
  }
}

export function windowWall(m, f, a, b, cuts, s, high = 9.668) {
  wall(m, f, a, b, -2.418, high, s.stone, cuts, glazing);
  sash(m, f, cuts, s);
}

export function plinth(m, f, a, b, s) {
  m.slab(f, a, b, -2.41, 1.438, -.124, .115, s.base, m.fine ? 'flrt' : 'f');
  if (!m.fine) return;
  for (let k = 0; k < 3; k++) {
    const y = 1.441 - k * .465;
    m.slab(f, a, b, y - .434, y, .102, .149, s.trim, 'ft');
    for (let x = a + (k % 2 ? .375 : .796); x < b - .062; x += .812) {
      m.slab(f, x - .012, x + .012, y - .441, y + .006, .142, .155, s.base, 'f');
    }
  }
  m.slab(f, a, b, 1.42, 1.51, -.046, .178, s.light, 'flrtu');
}

export function sconce(m, f, x, y) {
  if (!m.fine) return;
  m.bar(f, x, y, .04, [.188, .423, .116], '#65574a', metal);
  m.bar(f, x, y - .156, .159, [.066, .098, .26], '#574532', metal);
  m.bar(f, x, y + .116, .286, [.18, .33, .175], '#ead6ae', { ...painted, glow: .3 });
  for (const h of [-.05, .309]) m.bar(f, x, y + h, .281, [.225, .073, .226], '#483a2d', metal);
  for (const u of [-.085, .085]) m.bar(f, x + u, y + .126, .375, [.029, .318, .026], '#544638', metal);
}

// 두 개의 원호에 세 개의 창을 낸다. 창과 창 사이의 돌은 각각 양쪽 창의 곡률을 따라 꺾인다.
export function bow(m, x, s) {
  const r = 2.825, range = 1.041, cz = -r * Math.cos(range);
  const point = (a, d = 0) => [x + (r + d) * Math.sin(a), cz + (r + d) * Math.cos(a)];
  const loc = (a, b) => {
    const [u, z] = point(a), [v, w] = point(b);
    const d = Math.hypot(v - u, w - z);
    return [face(u, z, (z - w) / d, (v - u) / d), d];
  };
  const half = .204;
  // 삼각형 너비를 재는 터치 화면에서 낱창이 사라지지 않도록 세 판이 옆 모서리를 공유한다.
  const radius = (r * Math.cos(half) - .198) / Math.cos(.3325);
  const side = a => [x + radius * Math.sin(a), cz + radius * Math.cos(a)];
  const panes = [-.9975, -.3325, .3325, .9975].map(side);
  for (let i = -1; i <= 1; i++) {
    const angle = i * .665;
    const [f, d] = loc(angle - half, angle + half);
    const cuts = windowRow([d / 2], 1.742, 4.02, .977, 'curve');
    const [{ u0, u1, y0, y1 }] = cuts;
    m.plate(f, [[0, 1.42], [d, 1.42], [d, 4.468], [0, 4.468]],
      [[[u0, y0], [u0, y1], [u1, y1], [u1, y0]]], 0, s.light, { depth: m.fine ? .212 : 0 });
    const [a, b] = panes[i + 1], [c, e] = panes[i + 2];
    sheet(m, [[a, 1.618, b], [c, 1.618, e], [c, 4.125, e], [a, 4.125, b]],
      glazing.glass, { rough: .14, metal: .3, glow: -.06 }, [f.nx, 0, f.nz]);
    sash(m, f, cuts, s);
    if (m.fine) for (const q of [0, d]) m.slab(f, q - .069, q + .069, 1.459, 4.461, -.081, .121, s.white, 'flr');
  }
  for (const [a, b] of [[-range, -.665 - half], [-.665 + half, -half], [half, .665 - half], [.665 + half, range]]) {
    const [f, d] = loc(a, b);
    m.slab(f, 0, d, 1.364, 4.527, -.082, 0, s.light, 'f');
    if (m.fine) {
      for (let i = 0; i < 7; i++) m.slab(f, .005, d - .005, 1.423 + .433 * i, 1.837 + .433 * i, -.019, .038, s.white, 'flrtu');
    }
  }
  const n = m.fine ? 20 : 7;
  const arc = (lo, hi, offset, finish) => {
    const ring = Array.from({length: n + 1}, (_, i) => point(range * (i * 2 / n - 1), offset));
    for (let k = 0; k < n; k++) {
      const [a, z] = ring[k], [b, w] = ring[k + 1];
      m.poly([[a, lo, z], [b, lo, w], [b, hi, w], [a, hi, z]], finish, [z - w, 0, b - a]);
    }
    if (lo > 1 && m.fine) m.floor(ring, hi, finish);
    return ring;
  };
  arc(-2.392, 1.477, .058, s.trim);
  arc(4.183, 5.035, .058, s.light);
  if (m.fine) {
    for (const v of [.451, .929, 1.378, 4.44, 4.781]) arc(v, v + .023, .078, s.base);
    arc(1.416, 1.54, .124, s.white);
    arc(4.121, 4.245, .137, s.white);
    arc(4.981, 5.124, .141, s.white);
    for (const [y, z] of [[.48, .913], [.956, 1.361], [4.461, 4.771], [4.802, 4.988]]) {
      for (let i = 1; i <= 8; i++) {
        const [a, b] = point((i - 4.5 + (y < .9 ? .5 : 0)) * .229, .061);
        const [c, d] = point((i - 4.5 + (y < .9 ? .5 : 0)) * .229 + .007, .061);
        m.poly([[a, y, b], [c, y, d], [c, z, d], [a, z, b]], s.base, [a - x, 0, b - cz]);
      }
    }
  } else m.floor(arc(4.963, 5.122, .119, s.white), 5.122, s.white);
}
