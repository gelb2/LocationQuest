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
// Appearance: espresso granite, 3.2 m bays and a recessed bookstore lobby.
export function drawKyobo(parts, { rings, floor, top, spec }) {
  const ring = stepped(rings[0]), edges = faces(ring), lobby = offset(ring, 2.2);
  const base = floor + 6, roof = top - 1.25, pitch = (roof - base) / (spec.storeys - 1);
  const granite = '#6b5a4c', bronze = '#634f43';
  envelope(parts, { ring: lobby }, flat(floor), flat(base), '#314047', null, glass);
  for (const edge of faces(lobby)) {
    if (edge.length > 2) grid(parts, edge, floor, base, 2.1, 3.9, bronze, { width: .11 });
  }
  const { points, faces: triangles } = triangulate({ ring, holes: [lobby] });
  parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, base - .55, points[i].y])), '#595853', stone);
  envelope(parts, { ring }, flat(base - .55), flat(base), '#30231f', '#453833');
  envelope(parts, { ring }, flat(base), flat(roof), '#3b4f5a', '#817873', glass);
  const spandrel = offset(ring, -.12);
  for (let i = 1; i < spec.storeys - 1; i++) {
    const y = base + pitch * i;
    envelope(parts, { ring: spandrel }, flat(y - .39), flat(y + .39), '#3e3633', null, metal);
  }
  for (const edge of edges) {
    const w = edge.length, mid = w / 2;
    if (w < 2) {
      panel(parts, edge, mid, (base + roof) / 2, w, roof - base, '#302521', stone, { depth: .18 });
      continue;
    }
    const bays = Math.max(1, Math.round(w / 3.2)), bay = w / bays;
    for (let i = 0; i <= bays; i++) {
      const end = i === 0 || i === bays, width = bay * (end ? .31 : .62);
      const at = i === 0 ? width / 2 : i === bays ? w - width / 2 : bay * i;
      panel(parts, edge, at, (base + roof) / 2, width, roof - base, granite, stone, { depth: .73 });
      if (i % 2 === 0) panel(parts, edge, at, floor + 2.8, width, 5.6, granite, stone, { inset: -1.2, depth: 1.45 });
    }
  }
  const front = frontOf(edges, spec.facing), centre = front.length / 2;
  panel(parts, front, centre, floor + 4.25, 15, .38, bronze, metal, { inset: -2.3, depth: 5.2 });
  panel(parts, front, centre, floor + 4.09, 15, .12, '#c5b4a0', metal, { inset: 2.88 });
  const y = floor + 17;
  panel(parts, front, centre, y, 20, 8, '#f5f1e6', stone, { inset: .74, depth: .22 });
  for (const [i, width] of [13, 15, 10].entries()) {
    panel(parts, front, centre, y + (1 - i) * 1.55, width, .42, '#393734', metal, { inset: .96 });
  }
  const [x, z] = middle(lobby);
  for (const dx of [-3, 3]) {
    parts.box([5, .82, 7], [x + dx, roof + .41, z], '#635e58', { ...metal, soft: .12 });
    for (let i = -2; i <= 2; i++) {
      parts.box([4.6, .15, .48], [x + dx, roof + .86, z + i], bronze, metal);
    }
  }
  envelope(parts, { ring: offset(ring, -.74), holes: [offset(ring, .16)] }, flat(roof), flat(top), granite, bronze);
}
