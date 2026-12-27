// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
// 돈화문로11길 위에서는 가게 입구로 오르는 계단이 건물의 모서리를 따라 북쪽으로 꺾인다.
import { face } from '../mason.js';
import { letters } from '../letters.js';
import { label } from './sight-name-modern.js';
import { metal, wall } from './parts-modern.js';

const east = face(89.03, -53.81, .972283, .233808);
const side = face(92.69, -69.03, .865298, -.501258);
const glass = '#516571', frame = '#bdbbb2';

function stairs(m, edge, dark) {
  const start = .68, end = 12.81, y = 6.905;
  const a = -.272, b = -3.1, h = .417;
  const line = (x, top, out) => [x, top, out];
  const steps = m.fine ? 37 : 1;
  for (let i = 0; i < steps; i++) {
    const x = start + (end - start) * i / steps, X = start + (end - start) * (i + 1) / steps;
    const low = y - (y - h) * (i + 1) / steps, top = y - (y - h) * i / steps;
    m.sheet(side, [line(x, top, a), line(x, top, b), line(X, m.fine ? top : low, b), line(X, m.fine ? top : low, a)], edge, [0, 1, 0]);
    if (m.fine) m.sheet(side, [line(X, low, a), line(X, low, b), line(X, top, b), line(X, top, a)], edge, [1, 0, 0]);
  }
  for (const out of [a, b]) {
    const lift = d => [line(start, y + d, out), line(end, h + d, out)];
    const [l, r] = lift(-.53), [u, v] = lift(.94);
    m.sheet(side, [l, r, v, u], edge, [0, 0, out === a ? 1 : -1]);
    m.sheet(side, [l, r, v, u], edge, [0, 0, out === a ? -1 : 1]);
    if (m.fine) {
      const [U, V] = lift(.65).map(p => m.place(m.on(side, p[0], p[1], out + .038)));
      m.parts.bar(U, V, .043, '#798183', { ...metal, sides: 5 });
    }
  }
  m.sheet(side, [[start, y - .53, a], [start, y - .53, b], [end, h - .53, b], [end, h - .53, a]], dark, [0, -1, 0]);
  m.slab(side, start - .4, start + .1, -1.79, 6.69, b, a, edge, 'flr');
  m.slab(side, end - .53, end + 1.07, -1.79, h, b, a, edge, 'flrt');
  m.slab(side, -.28, .72, 6.394, y, b, a, edge, 'flrtu');
}

export function musicEntry(m, stone) {
  const clay = m.finish('panel', '#bd9179', .34, .35), ledge = m.finish('panel', '#d7c4af', .26, .29);
  const trim = m.finish('panel', '#bf6b32', .33, .38);
  const f = face(east.ox + east.nx * .44, east.oz + east.nz * .44, east.nx, east.nz);
  const openings = [11.13, 14.15, 17.11].map(y => ({ u0: 1.52, u1: 14.09, y0: y - .94, y1: y, bars: [8, 0] }));
  openings.push({ u0: 4.35, u1: 14.95, y0: 6.941, y1: 9.185, bars: [6, 1], door: true });
  wall(m, f, 0, 15.654, 6.491, 20.46, clay, openings, { depth: .23, glass, frame });
  m.slab(f, 0, 15.654, 6.491, 20.46, -1.25, 0, ledge, 'lrtu');
  m.slab(f, 0, 15.654, 6.416, 6.905, -.463, .73, stone, 'flrtu');
  m.slab(f, 4.12, 15.418, 9.166, 9.647, -.027, .552, trim, 'flrtu');
  for (const u of [4.211, 15.107]) m.slab(f, u - .124, u + .124, 6.864, 9.203, 0, .258, trim);
  if (m.fine) {
    for (const y of [11.489, 14.531, 17.323]) m.slab(f, 0, 15.65, y, y + .86, 0, .065, ledge, 'flrt');
    label(m, f, '낙원악기상가', 12.811, 18.75, .236, .684, '#19447d', .106, .157);
    letters(m, f, 'Nakwon Music Mall', 10.53, 18.256, .15, .373, '#17798f', { gap: .073, finish: metal });
    const word = letters(m, f, 'nakwon', 5.2, 18.739, .21, .612, '#872e27', { gap: .096, finish: metal });
    const x = 5.22 + word;
    m.slab(f, x, x + .106, 18.73, 18.836, .105, .193, m.finish('panel', '#872e27'), 'f');
    letters(m, f, 'com', x + .17, 18.739, .21, .612, '#872e27', { gap: .096, finish: metal });
  }
  for (const [a, b, top, lead, surface] of [[0, 6.45, 16.31, 0, clay], [6.45, 22.25, 20.93, 3.73, stone]]) {
    const p = face(side.ox + side.nx * .687, side.oz + side.nz * .687, side.nx, side.nz);
    const rows = lead ? [15.09] : [10.9, 13.927];
    const holes = rows.map(y => ({ u0: a + .083, u1: b - .084, y0: y - .87, y1: y, bars: [lead ? 11 : 5, 0] }));
    wall(m, p, a, b, 6.418, top, surface, holes, { depth: .178, frame, glass });
    m.slab(p, a, b, 6.418, top, -1.79, 0, surface, 'lrtu');
    if (lead && m.fine) for (let j = 0; j < 7; j++) {
      const u = a + 2.31 + j * .68;
      m.slab(p, u, u + .325, top - 2.72, top - 1.88, .008, .061, m.finish('louver', '#43474a'), 'f');
    }
  }
  stairs(m, stone, ledge);
}
