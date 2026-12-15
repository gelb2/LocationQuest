// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { triangulate } from '../../geometry.js';
import { envelope, faces, flat, frontOf, glass, grid, metal, middle, offset, panel, stone } from '../facade-kit.js';

// Join survey splits on straight walls, then cut two steps out of each convex corner.
function stepped(ring) {
  const sides = faces(ring);
  const corners = sides.filter(({ tx, tz }, i) => {
    const prev = sides.at(i - 1);
    return tx * prev.tx + tz * prev.tz < .999;
  }).map(edge => edge.a);
  const edges = faces(corners);
  const outline = edges.flatMap(({ a, tx, tz, length }, i) => {
    const prev = edges.at(i - 1);
    if (prev.nx * tx + prev.nz * tz >= 0) return [a];
    const step = Math.min(.95, length / 6, prev.length / 6);
    return [[2, 0], [2, 1], [1, 1], [1, 2], [0, 2]].map(([u, v]) =>
      [a[0] + step * (tx * v - prev.tx * u), a[1] + step * (tz * v - prev.tz * u)]);
  });
  return [...outline, outline[0]];
}

// Data: 97.2 m, 22 floors, OSM w141957172.
// Appearance (photographs; coordinator review 2026-12-13): a dark brown body pierced by a dense chequerboard of square windows,
// over a glazed base of three to four storeys behind brown vertical louvres; the 광화문글판 hangs on the 세종대로 side.
export function drawKyobo(parts, { rings, floor, top, spec }) {
  const ring = stepped(rings[0]), edges = faces(ring), base = floor + 15, roof = top - 1.25, storey = (roof - base) / (spec.storeys - 4);
  const brown = '#4d4540', window = '#262c30', louvre = '#7a6a5c';
  // The glazed base: glass set back 1.2 m, brown louvres every 0.9 m in front of it, a brown fascia over it.
  const lobby = offset(ring, 1.2);
  envelope(parts, { ring: lobby }, flat(floor), flat(base), '#7d96a0', null, { rough: .1, metal: .5, glow: .6 });
  for (const edge of faces(lobby)) if (edge.length > 2) grid(parts, edge, floor, base, 3.6, 3.75, '#3a3430', { width: .1 });
  for (const edge of edges.filter(({ length }) => length > 2)) {
    const count = Math.round(edge.length / .9);
    for (let i = 1; i < count; i++) panel(parts, edge, edge.length * i / count, floor + 4.2 + (base - floor - 4.2) / 2, .12, base - floor - 4.2, louvre, metal, { depth: .55, inset: -.2 });
  }
  // The body: dark brown wall with square windows in a chequerboard, 2.4 m apart, one row each storey.
  envelope(parts, { ring }, flat(base), flat(roof), brown, '#453832', stone);
  for (const edge of edges.filter(({ length }) => length > 2.5)) {
    panel(parts, edge, edge.length / 2, base + .3, edge.length, .6, '#433b36', stone, { depth: .35 });
    const bays = Math.max(1, Math.floor((edge.length - .8) / 2.4)), start = (edge.length - bays * 2.4) / 2 + 1.2;
    // Each window is a flat dark pane just proud of the wall (two triangles), so the 1,500 of them stay light.
    const panes = [], { a: [ax, az], tx, tz, nx, nz } = edge, put = (u, v) => [ax + tx * u + nx * .03, v, az + tz * u + nz * .03];
    for (let row = 0; row < spec.storeys - 4; row++) {
      const y = base + storey * (row + .55);
      for (let i = 0; i < bays; i++) {
        const u = start + i * 2.4, a = put(u - .68, y - .78), b = put(u + .68, y - .78), c = put(u + .68, y + .78), d = put(u - .68, y + .78);
        panes.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    parts.flat(panes, window, glass);
  }
  // The 광화문글판 on the 세종대로 side, 20 m by 8 m, its lines of text as dark bands.
  const front = frontOf(edges, spec.facing), centre = front.length / 2, y = base + 9;
  panel(parts, front, centre, y, 20, 8, '#f5f1e6', stone, { inset: .1, depth: .25 });
  for (const [i, width] of [13, 15, 10].entries()) panel(parts, front, centre, y + (1 - i) * 1.55, width, .42, '#393734', metal, { inset: .36 });
  panel(parts, front, centre, floor + 4.25, 15, .38, '#634f43', metal, { inset: -2.3, depth: 5.2 });
  // Parapet and plant.
  envelope(parts, { ring: offset(ring, -.3), holes: [offset(ring, .3)] }, flat(roof), flat(top), brown, '#45403c', stone);
  const [x, z] = middle(lobby);
  for (const dx of [-3, 3]) parts.box([5, .82, 7], [x + dx, roof + .41, z], '#635e58', { ...metal, soft: .12 });
}
