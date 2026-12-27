// 정본: [서대문형무소역사관](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소역사관)
// 중앙사에서 떨어져 격벽장 옆에 선 제9옥사. 가운데 지붕보다 낮은 앞동까지 한 번호다.
import { Mason, face } from '../mason.js';
import { belt, cover, holesAt, metal, wall } from './parts-modern.js';
import { banner, cellWing, doorSteps, prisonMaterials, wingFrame } from './prison-modern.js';

export function seodaemunCellBlockNine(lib, place = {}) {
  const m = new Mason(lib, place), s = prisonMaterials(m);
  const row = wingFrame(m, .66, -39.67, .05, -.31);
  const length = 36.46, depth = 9.82, x = length + 2.7;
  row.at[1] += place.args?.level ?? 0;
  cellWing(row, { length, depth, count: 20, centres: [8.43, 17.56, 26.72], eave: 8.34, top: 10.59, vent: 11.43, nine: true }, s);
  banner(row, face(length, -depth, 0, -1), 18.91, 3.46, 5.87);
  row.at[1] -= place.args?.level ?? 0;
  const ring = [[length, 0], [x, 0], [x, -depth], [length, -depth]];
  for (const side of [1, -1]) {
    const f = side === 1 ? face(length, 0, 0, 1) : face(x, -depth, 0, -1);
    const positions = side > 0 ? [.72, 2.01] : [.75, 1.97];
    const holes = holesAt(positions, [{ y0: 2.23, y1: 3.48, w: .81, bars: [4, 1] }]);
    wall(row, f, 0, x - length, -1.68, 5.58, s.brick, holes, { depth: .21, frame: '#858882' });
    if (!row.fine) continue;
    for (const {u0, u1, y0, y1} of holes) {
      row.slab(f, u0 - .055, u1 + .055, y0 - .08, y0, -.21, .041, s.sill, 'flrt');
      row.slab(f, u0 - .094, u1 + .094, y1, y1 + .196, 0, .057, s.dark, 'flru');
    }
    const pipe = side > 0 ? 2.58 : .12;
    row.bar(f, pipe, 2.67, .126, [.13, 5.32, .15], '#443831', metal);
    row.bar(f, pipe, 5.29, .129, [.28, .33, .22], '#4a3f39', metal);
  }
  const f = face(x, -depth / 2, 1, 0);
  wall(row, f, -4.91, 4.91, -1.68, 5.58, s.brick, [{ u0: -1.35, u1: 1.35, y0: .68, y1: 3.49, bars: [3, 2], door: true }], { glass: '#506063' });
  doorSteps(row, f, -1.49, 1.49, -.92, .69, 5, .29, s.sill);
  for (const x of [-1.35, 0]) {
    row.leaf(f, [[x, .68, -.14], [x + 1.34, .68, -.14], [x + 1.34, 2.69, -.14], [x, 2.69, -.14]], '#a6b8bc', { rough: .59, metal: .27 });
    row.bar(f, x < 0 ? -.14 : .14, 1.87, -.095, [.18, .066, .127], '#545452', metal);
  }
  if (row.fine) {
    for (let i = -6; i <= 6; i++) row.slab(f, i * .2 - .018, i * .2 + .018, 2.67, 3.48, -.2, -.139, s.sill, 'flr');
    row.slab(f, -1.38, 1.38, 2.67, 2.74, -.234, -.125, s.sill, 'flrtu');
    row.slab(f, -1.58, 1.58, 3.5, 3.75, -.027, .13, s.dark, 'flrtu');
    for (let j = 0; j < 23; j++) {
      const x = (j - 11) * .42;
      row.slab(f, x - .134, x + .134, 5.03, 5.41, 0, .097, s.dark, 'flru');
    }
  }
  belt(row, ring, 4.28, 4.38, .069, s.dark);
  belt(row, ring, 5.39, 5.61, .12, s.dark);
  belt(row, ring, 5.61, 5.73, .15, s.cap, undefined, 5.56, e => e.i === 3);
  cover(row, ring, 5.56, '#767a78');
  return m.build('Seodaemun cell block 9');
}
