// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { triangulate } from '../../geometry.js';
import { envelope, faces, flat, frontOf, glass, grid, metal, middle, offset, panel, shrink, stone } from '../facade-kit.js';

const ivory = '#e9e8e2', frame = '#9baeb4';

// Clip only projecting corners. Keep the short re-entrant step on each footprint.
function chamfer(ring) {
  const edges = faces(ring);
  const loop = edges.flatMap(({ a: [x, z], tx, tz, length }, i) => {
    const prev = edges.at(i - 1);
    if (prev.nx * tx + prev.nz * tz >= 0) return [[x, z]];
    const cut = Math.min(.85, length * .4, prev.length * .4);
    return [[x - prev.tx * cut, z - prev.tz * cut], [x + tx * cut, z + tz * cut]];
  });
  return [...loop, loop[0]];
}

// Each row follows the same corners. Separate faces keep the bevels sharp.
function band(parts, lower, y0, upper, y1, color, finish) {
  for (const [i, edge] of faces(lower).entries()) {
    const row = (ring, y) => ring.slice(i, i + 2).map(([x, z]) => [x, y, z]);
    const rows = [row(lower, y0), row(upper, y1)];
    if (edge.nx * edge.tz > edge.nz * edge.tx) rows.reverse();
    parts.skin(rows, color, finish);
  }
}

function curtain(parts, ring, base, roof, pitch, floors) {
  // Model dimensions in metres. Change the projection every three floors.
  const projections = [.52, .65, .79, .58, .74];
  for (let i = 0; i < floors; i++) {
    const y = base + i * pitch, next = y + pitch;
    const depth = projections[Math.floor(i / 3) % projections.length];
    const head = offset(ring, -depth), lip = offset(ring, -depth - .08);
    band(parts, ring, y, ring, y + .14, '#526b73', metal);
    band(parts, ring, y + .14, head, next - .28, '#8fa6ad', glass);

    // Flush pane joints follow the glass slope without projecting fins.
    for (const [j, edge] of faces(ring).entries()) {
      const bays = Math.round(edge.length / 1.65);
      for (let k = 1; k < bays; k++) {
        const seam = (loop, height) => {
          const [x, z] = loop[j], [u, v] = loop[j + 1];
          return [-.022, .022].map(d => [
            x + (u - x) * k / bays + edge.tx * d + edge.nx * .012, height,
            z + (v - z) * k / bays + edge.tz * d + edge.nz * .012,
          ]);
        };
        const rows = [seam(ring, y + .14), seam(head, next - .28)];
        if (edge.nx * edge.tz > edge.nz * edge.tx) rows.reverse();
        parts.skin(rows, '#728b93', metal);
      }
    }
    band(parts, head, next - .28, lip, next - .23, '#b6bfc0', metal);
    band(parts, lip, next - .23, lip, next, ivory, metal);
    band(parts, lip, next, ring, next, '#cad1d0', metal);
  }

  const plant = shrink(ring, .32);
  envelope(parts, { ring }, flat(roof - .06), flat(roof), frame, '#889298', metal);
  envelope(parts, { ring, holes: [offset(ring, .26)] }, flat(roof), flat(roof + .85), ivory, ivory, metal);
  envelope(parts, { ring: plant }, flat(roof), flat(roof + .72), frame, '#66747a', metal);
  for (const h of [.18, .38, .58]) {
    envelope(parts, { ring: offset(plant, -.06) }, flat(roof + h), flat(roof + h + .08), '#596970', null, metal);
  }
  envelope(parts, { ring: shrink(plant, .9) }, flat(roof + .72), flat(roof + .8), frame, frame, metal);
}

export function drawKTwin(parts, { rings, floor, top, ground, spec }) {
  const roof = top - .85, pitch = (roof - floor) / spec.storeys, base = floor + 2 * pitch;
  for (const footprint of rings) {
    const ring = chamfer(footprint), lobby = offset(footprint, 1);
    envelope(parts, { ring: lobby }, flat(floor), flat(base), '#557580', null, glass);
    envelope(parts, { ring: offset(lobby, -.1) }, flat(floor), flat(floor + .32), '#d6cfc1', '#ded8cd', stone);
    for (const edge of faces(lobby)) grid(parts, edge, floor, base, 2.4, pitch, frame, { width: .12 });
    const edges = faces(footprint);
    for (const edge of edges) {
      const bays = Math.max(1, Math.round(edge.length / 6));
      for (let i = 0; i < bays; i++) {
        panel(parts, edge, (i + .5) * edge.length / bays, floor + pitch, 1.05, 2 * pitch,
          '#d6cfc1', stone, { inset: -1.12, depth: 1.23 });
      }
    }
    const { points, faces: triangles } = triangulate({ ring, holes: [lobby] });
    parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, base - .8, points[i].y])), '#595853', stone);
    envelope(parts, { ring }, flat(base - .8), flat(base), '#ded8cd', ivory);
    const front = frontOf(edges, spec.facing);
    panel(parts, front, front.length / 2, floor + pitch, 12, .24, ivory, metal, { inset: -1.1, depth: 3.8 });
    curtain(parts, ring, base, roof, pitch, spec.storeys - 2);
  }
  const [a, b] = rings.map(ring => middle(ring));
  const dx = b[0] - a[0], dz = b[1] - a[1], scale = 5 / Math.hypot(dx, dz);
  const link = (p, side) => [p[0] - side * dz * scale, p[1] + side * dx * scale];
  const atrium = [link(a, 1), link(b, 1), link(b, -1), link(a, -1), link(a, 1)];
  const eave = base - 1.1;
  envelope(parts, { ring: atrium }, flat(floor), flat(eave), '#71949e', null, glass);
  for (const edge of faces(atrium)) {
    grid(parts, edge, floor, eave, 2.5, pitch, frame, { width: .12 });
    panel(parts, edge, edge.length / 2, eave, edge.length, .22, ivory, metal, { depth: .18 });
  }
  const ridge = faces(atrium)[0], bays = Math.round(ridge.length / 2.5);
  panel(parts, ridge, ridge.length / 2, eave, ridge.length, .18, '#809fa7', glass, { inset: -10, depth: 10 });
  for (let i = 1; i < bays; i++) {
    panel(parts, ridge, ridge.length * i / bays, eave + .1, .14, .18, ivory, metal, { inset: -10, depth: 10 });
  }
}
