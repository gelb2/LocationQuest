// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { triangulate } from '../../geometry.js';
import { envelope, faces, flat, frontOf, glass, grid, metal, middle, offset, panel, shrink, stone } from '../facade-kit.js';

const ivory = '#e7e6df', frame = '#9baeb4';

// Fold each fin around its projecting nose. The upper four floors share a sloping plane.
function curtain(parts, ring, base, bend, roof, pitch) {
  const north = Math.min(...ring.map(p => p[1]));
  const setback = (z, y) => z - .28 * (z - north) * Math.max(0, y - bend) / (roof - bend);
  const level = y => ring.map(([x, z]) => [x, setback(z, y)]);
  for (const edge of faces(ring)) {
    const { a, tx, tz, nx, nz, length } = edge;
    const point = (s, d, y) => {
      const z = a[1] + tz * s + nz * d;
      return [a[0] + tx * s + nx * d, y, setback(z, y)];
    };
    const bays = Math.max(1, Math.round(length / 1.2));
    for (const [lo, hi] of [[base, bend], [bend, roof]]) {
      const strip = (s, d, t, e, color, finish) => {
        const row = y => [point(s, d, y), point(t, e, y)];
        parts.skin(nx * tz > nz * tx ? [row(hi), row(lo)] : [row(lo), row(hi)], color, finish);
      };
      strip(0, 0, length, 0, '#466673', glass);
      for (let i = 0; i < bays; i++) {
        const at = length * i / bays;
        strip(at - .07, 0, at - .07, .43, '#c0c6c6', metal);
        strip(at - .07, .43, at + .07, .43, ivory, metal);
        strip(at + .07, .43, at + .07, 0, '#c0c6c6', metal);
      }
    }
  }
  for (let y = base + pitch; y < roof - .1; y += pitch) {
    envelope(parts, { ring: offset(level(y), -.09) }, flat(y - .17), flat(y + .17), frame, null, metal);
  }
  const cap = level(roof), plant = shrink(cap, .28);
  envelope(parts, { ring: cap }, flat(roof), flat(roof + .1), ivory, '#889298', metal);
  envelope(parts, { ring: cap, holes: [offset(cap, .26)] }, flat(roof + .1), flat(roof + .85), ivory, ivory, metal);
  envelope(parts, { ring: plant }, flat(roof + .1), flat(roof + .72), frame, '#66747a', metal);
  envelope(parts, { ring: shrink(plant, .9) }, flat(roof + .72), flat(roof + .8), frame, frame, metal);
}

// Data: 63.35 m, 16 floors, OSM w223158453 and w554305325.
// Appearance: pale limestone bases, white fins, 28% northward roof setback and glazed link.
export function drawKTwin(parts, { rings, floor, top, spec }) {
  const roof = top - .85, pitch = (roof - floor) / spec.storeys, base = floor + 2 * pitch;
  for (const ring of rings) {
    const lobby = offset(ring, 1);
    envelope(parts, { ring: lobby }, flat(floor), flat(base), '#557580', null, glass);
    for (const edge of faces(lobby)) grid(parts, edge, floor, base, 2.4, pitch, frame, { width: .12 });
    const edges = faces(ring);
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
    curtain(parts, ring, base, roof - 4 * pitch, roof, pitch);
  }
  const [a, b] = rings.map(ring => middle(ring));
  const dx = b[0] - a[0], dz = b[1] - a[1], scale = 5 / Math.hypot(dx, dz);
  const link = (p, side) => [p[0] - side * dz * scale, p[1] + side * dx * scale];
  const atrium = [link(a, 1), link(b, 1), link(b, -1), link(a, -1), link(a, 1)];
  envelope(parts, { ring: atrium }, flat(floor), flat(base), '#71949e', null, glass);
  for (const edge of faces(atrium)) grid(parts, edge, floor, base, 2.5, pitch, frame, { width: .12 });
  const ridge = faces(atrium)[0];
  panel(parts, ridge, ridge.length / 2, base, ridge.length, .18, '#809fa7', glass, { inset: -10, depth: 10 });
  for (let s = 0; s < ridge.length; s += 2.5) {
    panel(parts, ridge, s, base + .1, .14, .18, ivory, metal, { inset: -10, depth: 10 });
  }
}
