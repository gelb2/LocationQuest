// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { triangulate } from '../../geometry.js';
import { envelope, faces, flat, frontOf, glass, metal, offset, panel, shrink } from '../facade-kit.js';
import { turned } from '../facade-kit.js';

const steel = '#9ca7ac', charcoal = '#505e67';

function facade(parts, ring, low, high, floors, crown) {
  envelope(parts, { ring }, flat(low), flat(high), crown ? '#485e6b' : '#60717b', '#828b90', glass);
  const trim = offset(ring, -.21), pitch = (high - low) / floors;
  for (let i = 1; i <= floors; i++) {
    const y = low + i * pitch;
    envelope(parts, { ring: trim }, flat(y - (crown ? .76 : .43)), flat(y), steel, null, metal);
    envelope(parts, { ring: trim }, flat(y - pitch / 2), flat(y - pitch / 2 + .1), charcoal, null, metal);
  }
  for (const edge of faces(ring)) {
    const count = Math.max(1, Math.round(edge.length / (crown ? 2.3 : 1.85)));
    for (let i = 0; i < count; i++) {
      panel(parts, edge, edge.length * i / count, (low + high) / 2, i ? .14 : .26, high - low,
        i ? steel : '#bac1c4', metal, { depth: .3 });
    }
  }
}

// Data: 133.5 m, 24 floors, 37-point OSM w1206228046.
// Appearance: three silver cores, open 14 m sky gap and three projecting dining floors.
export function drawJongnoTower(parts, { rings, floor, top, spec }) {
  const ring = rings[0], soffit = top - 16, deck = soffit - 14, lobby = floor + 6;
  const entry = shrink(ring, .92), front = frontOf(faces(entry), spec.facing);
  envelope(parts, { ring: entry }, flat(floor), flat(lobby), '#344b57', null, glass);
  envelope(parts, { ring: offset(entry, -.1) }, flat(floor + 3.7), flat(floor + 3.9), steel, null, metal);
  for (const edge of faces(entry)) {
    const bays = Math.max(1, Math.round(edge.length / 2.5));
    for (let i = 0; i < bays; i++) {
      panel(parts, edge, i * edge.length / bays, floor + 3, .12, 6, steel, metal);
    }
  }
  panel(parts, front, front.length / 2, floor + 4, 12, .36, steel, metal, { depth: 4.5 });
  envelope(parts, { ring }, flat(lobby - .56), flat(lobby), charcoal, steel, metal);
  facade(parts, ring, lobby, deck, spec.storeys - 4, false);

  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
  const west = Math.min(...xs), north = Math.min(...zs);
  const w = Math.max(...xs) - west, d = Math.max(...zs) - north;
  const radius = Math.min(5.2, w * .1, d * .14);
  const cores = [[.14, .105], [.875, .895], [.8, .28]].map(([u, v]) => [west + u * w, north + v * d]);
  const shaft = turned([[radius, 0], [radius, soffit - floor - .9], [radius + .45, soffit - floor]], 24);
  const collar = turned([[radius, 0], [radius + .24, .12], [radius + .24, .52], [radius, .64]], 24);
  for (const [i, [x, z]] of cores.entries()) {
    parts.add(shaft, [x, floor, z], '#8c989f', metal);
    for (const y of [deck, deck + 6.7, soffit - 1.4]) parts.add(collar, [x, y, z], charcoal, metal);
    const [bx, bz] = cores[(i + 1) % cores.length];
    const spans = Math.ceil(Math.hypot(bx - x, bz - z) / 12);
    const node = (j, y) => [x + (bx - x) * j / spans, y, z + (bz - z) * j / spans];
    for (const y of [soffit - 3.6, soffit - .35]) {
      parts.bar(node(0, y), node(spans, y), .35, charcoal, metal);
    }
    for (let j = 0; j < spans; j++) {
      const apex = node(j + .5, soffit - 3.6);
      for (const end of [j, j + 1]) parts.bar(apex, node(end, soffit - .35), .24, steel, metal);
    }
  }
  const crown = shrink(ring, 1.1);
  for (const [outline, y] of [[ring, lobby - .56], [crown, soffit]]) {
    const { points, faces: triangles } = triangulate({ ring: outline, holes: [] });
    parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, y, points[i].y])), charcoal, metal);
  }
  envelope(parts, { ring: crown }, flat(soffit), flat(soffit + 1), charcoal, null, metal);
  facade(parts, crown, soffit + 1, top - 1, 3, true);
  for (const [x, z] of cores) {
    parts.add(turned([[radius * .7, 0], [radius * .7, .6], [radius * .62, .78]], 10), [x, top - 1, z], charcoal, metal);
  }
  envelope(parts, { ring: crown, holes: [offset(crown, .35)] }, flat(top - 1), flat(top), steel, '#b5bec2', metal);
}
