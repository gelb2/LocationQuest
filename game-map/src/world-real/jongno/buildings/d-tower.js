// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { triangulate } from '../../geometry.js';
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, shrink, stone } from '../facade-kit.js';

const silver = '#adbdc4', white = '#e3e7e6';

function terrace(parts, edge, y, step) {
  const depth = Math.min(step * .72, 2.4);
  for (const s of [.18, edge.length - .18]) {
    panel(parts, edge, s, y + .55, .12, 1.1, '#819fa6', glass, { inset: -step, depth: step - .22 });
    panel(parts, edge, s, y + 1.12, .18, .1, silver, metal, { inset: -step, depth: step - .18 });
  }
  const w = edge.length;
  panel(parts, edge, w / 2, y + .55, w, 1.1, '#819fa6', glass, { inset: -.32 });
  panel(parts, edge, w / 2, y + 1.12, w, .1, silver, metal, { inset: -.36, depth: .18 });
  const beds = Math.ceil(w / 7);
  for (let i = 0; i < beds; i++) {
    const at = w * (i + .5) / beds, width = w / beds - .35;
    panel(parts, edge, at, y + .24, width, .48, '#848883', stone, { inset: -depth, depth: depth - .7 });
    panel(parts, edge, at, y + .63, width - .14, .52, i % 2 ? '#527349' : '#618254', stone,
      { inset: -depth + .08, depth: depth - .86 });
  }
}

// Data: 105 m, 24 floors, OSM w506252766.
// Appearance: bronze lattice, blue upper glazing and three planted terraces facing north.
export function drawDTower(parts, { rings, floor, top, spec }) {
  const ring = rings[0], pitch = (top - floor - 1) / spec.storeys, base = floor + 3 * pitch;
  const lobby = offset(ring, .65), edges = faces(lobby);
  envelope(parts, { ring: lobby }, flat(floor), flat(base), '#395661', null, glass);
  for (const edge of edges) {
    if (edge.length < 2) continue;
    grid(parts, edge, floor, base, 2.5, pitch, '#867d73', { width: .14, band: .42 });
    const bays = Math.ceil(edge.length / 8);
    for (let i = 0; i < bays; i++) {
      const width = edge.length / bays, at = (i + .5) * width;
      panel(parts, edge, at, floor + pitch - .3, width - .22, .23, '#b6a58b', metal, { depth: 2.35 });
      panel(parts, edge, i * width, (floor + base) / 2, .48, base - floor, '#665f58', stone, { depth: .72 });
    }
  }
  const entrance = frontOf(edges, spec.facing);
  panel(parts, entrance, entrance.length / 2, floor + pitch, 14, .22, silver, metal, { depth: 3.8 });
  const { points, faces: triangles } = triangulate({ ring, holes: [lobby] });
  parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, base - .65, points[i].y])), '#595853', stone);
  envelope(parts, { ring }, flat(base - .65), flat(base), white, silver, metal);

  const south = Math.max(...ring.map(p => p[1])), north = Math.min(...ring.map(p => p[1]));
  const step = Math.min(6, (south - north) * .09);
  const levels = [3, 15, 18, 21, spec.storeys];
  for (let i = 0; i < levels.length - 1; i++) {
    const tier = ring.map(([x, z]) => [x, z + (south - z) * step * i / (south - north)]);
    const low = floor + levels[i] * pitch, high = floor + levels[i + 1] * pitch;
    const bronze = levels[i] < 18;
    const trimColor = bronze ? '#bf905a' : silver;
    envelope(parts, { ring: tier }, flat(low), flat(high), bronze ? '#463e37' : '#285476', '#929c9d', glass);
    const sides = faces(tier);
    for (const { a, length, tx, tz, nx, nz } of sides) {
      const count = Math.max(1, Math.round(length / 1.65));
      for (let j = 0; j < count; j++) {
        const s = length * j / count;
        const point = (u, d) => [a[0] + tx * (s + u) + nx * d, a[1] + tz * (s + u) + nz * d];
        const half = bronze ? .39 : .065;
        const post = [point(-half, 0), point(half, 0), point(half, .19), point(-half, .19)];
        envelope(parts, { ring: post }, flat(low), flat(high), trimColor, null, metal);
      }
    }
    const trim = offset(tier, -.23);
    for (let level = levels[i] + 1; level <= levels[i + 1]; level++) {
      const y = floor + level * pitch;
      envelope(parts, { ring: trim }, flat(y - (bronze ? 1.38 : .24)), flat(y), trimColor, null, metal);
    }
    if (i < levels.length - 2) terrace(parts, frontOf(sides, 0), high, step);
    else {
      envelope(parts, { ring: tier, holes: [offset(tier, .28)] }, flat(high), flat(top), silver, white, metal);
      const plant = shrink(tier, .23);
      envelope(parts, { ring: plant }, flat(high), flat(top - .22), '#6d7779', silver, metal);
      envelope(parts, { ring: shrink(plant, .9) }, flat(top - .22), flat(top - .1), silver, '#627277', metal);
    }
  }
}
