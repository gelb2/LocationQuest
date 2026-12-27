// 정본: [구 공업전습소 본관](../../../../../../design/landmarks/MODERN-CANON.md#구-공업전습소-본관)
import { face } from '../mason.js';
import { holesAt, opening, stairs } from './parts-modern.js';
import { siding } from './institute-windows-modern.js';

function sideDoor(m, f, u, north, { trim, base, siding }) {
  const step = north ? 1.12 : .79;
  stairs(m, f, u - 1, u + 1, north ? .11 : .15, step, 0, base, { n: north ? 5 : 3, bottom: -1.62, tread: .315 });
  if (north) {
    m.slab(f, u - 1.28, u + 1.28, 3.92, 4.05, -.04, 1.06, trim, 'flrtu');
    for (const s of [-1, 1]) {
      const x = u + s * 1.123;
      m.slab(f, x - .124, x + .124, -1.62, 1.188, 0, 1.524, base, 'flrt');
      if (m.fine) {
        m.slab(f, x - .151, x + .151, 1.13, 1.256, 0, 1.541, base, 'flrtu');
        for (const v of [.826, .91]) m.sheet(f, [[u + s * v, 3.04, 0], [u + s * v, 3.92, .91],
          [u + s * v, 3.92, .786], [u + s * v, 3.226, 0]], siding);
      }
    }
  } else {
    m.plate(f, opening(u - .914, u + .914, 10.69, 11.641, .89, m.fine ? 14 : 6), [], .027, trim, { rim: .624, back: true });
    if (m.fine) {
      for (const v of [-1.311, 1.311]) m.slab(f, u + v - .147, u + v + .147, 9.638, 11.25, -.254, .232, trim, 'flrtu');
      m.plate(f, opening(u - .234, u + .234, 9.986, 11.062, .184), [], .065, siding, { rim: .056 });
    }
  }
  if (!m.fine) return;
  const top = north ? 3.709 : 3.325;
  for (const x of [u - .838, u, u + .838]) m.slab(f, x - .057, x + .057, step, top, -.169, .021, trim, 'flr');
  const cross = north ? [[step, 1.32], [2.123, 2.274], [3.056, 3.197], [3.63, top]]
    : [[step, 1.859], [2.699, 2.769], [2.952, 3.017], [3.246, top]];
  for (const [a, b] of cross) m.slab(f, u - .827, u + .827, a, b, -.183, -.053, trim, 'ftu');
  if (!north) {
    for (const x of [u - .41, u + .41]) {
      m.slab(f, x - .027, x + .027, 1.828, top, -.18, -.081, trim, 'flr');
      for (const t of [x - .18, x + .18]) m.slab(f, t - .159, t + .159, 1.067, 1.769, -.09, -.023, siding, 'flrtu');
    }
  }
}

export function instituteSide(m, style, north) {
  const f = north ? face(0, -18.07, -1, 0) : face(35.62, 0, 1, 0);
  const at = x => north ? 18.07 - x : x;
  const u = at(north ? 10.89 : 11.11);
  const first = north ? [3.25, 5.71, 8.77] : [3.25, 5.71, 9, 13.22, 16.1];
  const top = north ? [3.25, 5.71, 8.77, 10.89, 12.92, 15.538] : [3.25, 5.71, 9, 11.11, 13.22];
  const holes = holesAt(first.map(at), [{ w: 1.043, y0: 1.8, y1: 4.21, bars: [1, 3] }]);
  holes.push(...holesAt(top.map(at), [{ w: .971, y0: 6.34, y1: 8.87, bars: [1, 3] }]));
  holes.push(...holesAt([at(1.11)], [
    { y0: 1.87, y1: 4.45, w: .515, bars: [0, 1] }, { y0: 6.44, y1: 8.98, w: .571, bars: [0, 1] },
  ]));
  if (north) holes.push(...holesAt([at(12.92)], [{ w: .838, y0: 2.485, y1: 4.028, bars: [1, 3] }]));
  holes.push(...holesAt([u], [{ w: 1.667, y0: north ? 1.12 : .79, y1: north ? 3.709 : 3.325, door: true, bars: [0, 0] }]));
  for (const h of holes) h.pane = h.y0 < 5 ? 'side-low' : 'side-high';
  siding(m, f, 0, 18.07, holes, style);
  sideDoor(m, f, u, north, style);
  if (!m.fine) return;
  for (const y of [1.58, 5.35, 6.114, 9.47]) {
    for (const [a, b] of y < 2 ? [[0, u - .91], [u + .91, 18.07]] : [[0, 18.07]]) {
      m.slab(f, a, b, y, y + .135, -.006, .112, style.trim, 'flrtu');
    }
  }
  for (const x of [4.49, 7.204, 14.74].map(at)) {
    m.slab(f, x - .198, x + .198, 6.17, 10.67, 0, .208, style.trim, 'flr');
    for (const y of [6.085, 9.386, 10.422]) m.slab(f, x - .262, x + .262, y, y + .15, 0, .273, style.trim, 'flrtu');
    for (const v of [-.142, .142]) m.slab(f, x + v - .048, x + v + .048, 5.935, 6.119, .069, .186, style.trim, 'flru');
  }
  const pipe = at(north ? 7.26 : 6.378);
  m.slab(f, pipe - .05, pipe + .05, .113, 10.599, .096, .218, style.flashing, 'flrt');
  for (const x of first.map(at)) m.slab(f, x - .119, x + .119, 1.135, 1.265, 0, .016, style.flashing, 'f');
}
