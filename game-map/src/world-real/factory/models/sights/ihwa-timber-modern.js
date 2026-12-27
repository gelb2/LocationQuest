// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// 문지방과 인방, 여닫이와 창살은 사진에 보이는 칸에만 둔다.
import { Mason } from '../mason.js';
import { wall } from './parts-modern.js';

export function frameHouse(lib, place) {
  const [x, y, z] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [x, y + (place.args?.level ?? 0), z] });
  const wood = m.finish('wood', '#50352a', .4, .32), panel = m.finish('wood', '#875f49', .34, .35);
  const stone = m.finish('stone-large', '#b7b1a3', .39, .4), dark = m.finish('stone-rough', '#908975', .45, .49);
  const chalk = m.finish('stucco', '#f2ebdf', .26, .29);
  const strip = (f, a, b, h, t, d = .062) => m.slab(f, a, b, h - t, h, -.016, d, wood, m.fine ? 'flrtu' : 'f');
  function frame(f, a, b, stations, openings, { rail = 1.62, sill = .755, head = 3.18, transom = false } = {}) {
    const cuts = openings.map(([u0, u1, y0, y1, kind]) => ({
      u0, u1, y0, y1, bars: [0, 0], pane: 'row', blind: kind === 'shut', door: kind === 'door',
    }));
    wall(m, f, a, b, sill - .14, head + .19, chalk, cuts, {
      depth: .16, glass: '#787974', seed: a + b * 2, rooms: 'quiet',
    });
    strip(f, a, b, head, .15, .096);
    strip(f, a, b, sill + .035, .13, .082);
    if (rail) {
      let last = a;
      for (const [u0, u1, y0] of openings) {
        if (y0 >= rail) continue;
        if (last < u0) strip(f, last, u0, rail, .091);
        last = u1;
      }
      if (last < b) strip(f, last, b, rail, .091);
    }
    for (const u of stations) {
      m.slab(f, u - .097, u + .097, sill - .112, head + .16, -.046, .113, wood, m.fine ? 'flr' : 'f');
      if (!m.fine) continue;
      m.slab(f, u - .129, u + .129, sill - .19, sill - .025, -.031, .156, stone, 'flrt');
      m.slab(f, u - .173, u + .173, head - .12, head + .012, .024, .227, wood, 'flrtu');
      m.slab(f, u - .109, u + .109, head + .01, head + .141, .012, .37, panel, 'flrtu');
    }
    for (const [u0, u1, y0, y1, kind, n = 2] of openings) {
      const closed = kind === 'shut', width = (u1 - u0) / n, deep = m.fine ? -.079 : .018;
      if (closed) m.slab(f, u0, u1, y0, y1, -.17, deep, panel, 'f');
      if (!m.fine) continue;
      for (const u of [u0, u1]) m.slab(f, u - .05, u + .05, y0 - .04, y1 + .066, -.14, .033, wood, 'flr');
      for (const y of [y0, y1]) m.slab(f, u0, u1, y - .046, y + .046, -.16, .04, wood, 'ftu');
      for (let bay = 0; bay < n; bay++) {
        const lo = u0 + bay * width, hi = lo + width;
        if (bay) m.slab(f, lo - .036, lo + .036, y0, y1, -.14, deep + .047, wood, 'flr');
        const open = kind === 'door' && bay > 0 && bay < n - 1;
        if (open) continue;
        const split = closed ? y0 + (y1 - y0) * .49 : (y0 + y1) * .5;
        m.slab(f, lo, hi, split - .022, split + .022, -.126, deep + .033, wood, 'ftu');
        if (closed) {
          for (const u of [lo + .073, hi - .073]) m.slab(f, u - .022, u + .022, y0, y1, deep, deep + .026, wood, 'flr');
          continue;
        }
        const count = Math.max(2, Math.round(width / .135));
        for (let i = 1; i < count; i++) {
          const u = lo + width * i / count;
          m.slab(f, u - .012, u + .012, y0, y1, -.15, deep, wood, 'f');
        }
        if (kind === 'door') m.slab(f, lo + .03, hi - .03, y0, y0 + .47, -.133, deep + .01, panel, 'ft');
      }
    }
    if (m.fine && transom) {
      strip(f, a, b, 2.685, .08);
      for (const [u0, u1, , y1] of openings) {
        const count = Math.round((u1 - u0) / .23), y = Math.max(2.68, y1 + .05);
        m.slab(f, u0, u1, y, head - .09, -.015, .014, panel, 'f');
        for (let k = 0; k <= count; k++) {
          const u = u0 + k * (u1 - u0) / count;
          m.slab(f, u - .021, u + .021, y, head - .09, .012, .052, wood, 'flr');
        }
      }
    }
  }
  return { m, wood, panel, stone, dark, chalk, strip, frame };
}
