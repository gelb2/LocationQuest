// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, shrink, stone } from '../facade-kit.js';

const granite = { ...stone, rough: .32 };
function chamfer(ring) {
  const edges = faces(ring);
  const outline = edges.flatMap(({ a: [x, z], tx, tz, length }, i) => {
    const prev = edges[(i + edges.length - 1) % edges.length];
    const cut = Math.min(3.2, length * .24, prev.length * .24);
    if (cut < .65 || prev.tx * tx + prev.tz * tz > .65 || prev.nx * tx + prev.nz * tz > 0) return [[x, z]];
    return [[x - prev.tx * cut, z - prev.tz * cut], [x + tx * cut, z + tz * cut]];
  });
  return [...outline, outline[0]];
}

// Data: OSM w332565592, 30 storeys, 124.43 m.
// Visual estimates: polished charcoal granite, 3.2 m corner cuts, deep reveals and a recessed crown.
export function drawSfc(parts, { rings: [ring], floor, top, spec }) {
  const shaft = chamfer(ring), edges = faces(shaft), front = frontOf(edges, spec.facing);
  const lobby = floor + 8.2, shoulder = top - 7.6, pitch = (shoulder - lobby) / (spec.storeys - 3);
  const outer = offset(shaft, -.49), lip = offset(shaft, -.54);
  envelope(parts, { ring: shaft }, flat(floor), flat(lobby), '#41616c', null, glass);
  envelope(parts, { ring: shaft }, flat(lobby), flat(shoulder), '#243742', '#656464', glass);
  // Continuous floor slabs let the stone returns cast shadows into the window recesses.
  for (let i = 0; i <= spec.storeys - 3; i++) {
    const y = lobby + i * pitch;
    envelope(parts, { ring: outer }, flat(y - .77), flat(y + .63), '#514c49', '#736d66', granite);
    parts.skin([shaft, outer].map(loop => loop.map(([x, z]) => [x, y - .77, z])), '#373433', granite);
    envelope(parts, { ring: lip }, flat(y + .48), flat(y + .64), '#827b72', null, granite);
  }
  for (const edge of edges) {
    const w = edge.length;
    if (w < 3) {
      panel(parts, edge, w / 2, (floor + shoulder) / 2, w, shoulder - floor, '#484440', granite, { depth: .6 });
      continue;
    }
    grid(parts, edge, floor, lobby, 1.8, 4, '#98948c', { width: .13 });
    grid(parts, edge, lobby, shoulder, 3.85, 0, '#59534f', {
      from: .52, to: w - .52, width: 1.06, depth: .66, finish: granite,
    });
    for (const x of [.53, w - .53]) {
      panel(parts, edge, x, floor + 4.1, 1.1, 8.2, '#4a4541', granite, { depth: .8 });
    }
  }
  const mid = front.length / 2, door = Math.min(10, front.length - 1.6);
  panel(parts, front, mid, floor + 3.4, door, 6.8, '#305365', glass, { inset: .22 });
  grid(parts, front, floor, floor + 6.8, 1.45, 3.6, '#b8b4aa', { from: mid - door / 2, to: mid + door / 2, depth: .42 });
  panel(parts, front, mid, floor + 5.2, door + 1.6, .42, '#474441', granite, { depth: 3.8 });
  panel(parts, front, mid, floor + 5.36, door + 1.7, .15, '#bcaf92', metal, { inset: 3.75, depth: .15 });
  const crown = shrink(shaft, .92);
  envelope(parts, { ring: crown }, flat(shoulder), flat(top - 1), '#354550', null, glass);
  for (const e of faces(crown)) {
    if (e.length > 2.5) grid(parts, e, shoulder + .64, top - 1, 2, 3, '#736b63', { width: .36, depth: .42 });
  }
  envelope(parts, { ring: offset(crown, -.45) }, flat(top - 1), flat(top), '#5c5651', '#777471', granite);
  envelope(parts, { ring: shrink(shaft, .55) }, flat(top), flat(top + 1.5), '#494947', '#878780', metal);
}
