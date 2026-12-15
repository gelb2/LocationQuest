// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, metal, offset, panel, stone } from '../facade-kit.js';

// 대학로 마로니에공원 일대의 공연장들. Outlines and heights are the GIS records (gis_buildings 11110000103110, 11110000028520); the brick courses, slots and openings follow photographs of the park (Marronnier Park 01·04, CC BY-SA 4.0).
const brick = '#8d4b37', darkBrick = '#6f3a2b', mortar = '#a5604a', slot = '#2a2422';

/** Projecting brick courses every `step` metres and recessed dark slots between brick piers on every long face. */
function brickSkin(parts, ring, y0, y1, { step = 2.4, pier = 3.2, slots = true } = {}) {
  for (const edge of faces(ring).filter(({ length }) => length > 3)) {
    for (let y = y0 + step; y < y1 - .3; y += step) panel(parts, edge, edge.length / 2, y, edge.length, .16, mortar, stone, { depth: .14 });
    if (!slots) continue;
    const count = Math.max(1, Math.round(edge.length / pier));
    for (let i = 0; i < count; i++) panel(parts, edge, (i + .5) * edge.length / count, (y0 + y1) / 2 + 1, .35, (y1 - y0) * .55, slot, stone, { depth: .05, inset: -.03 });
  }
  envelope(parts, { ring: offset(ring, -.25), holes: [offset(ring, .25)] }, flat(y1), flat(y1 + .5), darkBrick, darkBrick, stone);
}

/** 아르코예술극장 (1981, 김수근): a closed brick mass, its stage block higher at the back, the lobby a lower brick block in front
 * with a recessed glass entrance under a deep brick lintel. */
export function drawArkoTheatre(parts, { rings: [ring], floor, top, spec }) {
  const front = frontOf(faces(ring), spec.facing), low = floor + (top - floor) * .55;
  envelope(parts, { ring }, flat(floor), flat(low), brick, darkBrick, stone);
  brickSkin(parts, ring, floor, low, { pier: 4.2 });
  const back = offset(ring, Math.min(6, front.length * .18));
  envelope(parts, { ring: back }, flat(low), flat(top - .5), brick, darkBrick, stone);
  brickSkin(parts, back, low, top - .5, { slots: false });
  panel(parts, front, front.length / 2, floor + 2.2, Math.min(14, front.length * .45), 4.4, '#2f3c42', glass, { depth: .1, inset: -1.2 });
  panel(parts, front, front.length / 2, floor + 5.1, Math.min(16, front.length * .5), 1.4, darkBrick, stone, { depth: 1.6 });
}

/** 아르코미술관 (1979, 김수근): a brick cube of blank walls with recessed brick panels, one row of square windows high up and a
 * deep entrance cut into the corner. */
export function drawArkoGallery(parts, { rings: [ring], floor, top, spec }) {
  envelope(parts, { ring }, flat(floor), flat(top - .5), brick, darkBrick, stone);
  brickSkin(parts, ring, floor, top - .5, { step: 3.2, pier: 4.8 });
  for (const edge of faces(ring).filter(({ length }) => length > 5)) {
    const count = Math.max(1, Math.round(edge.length / 3));
    for (let i = 0; i < count; i++) panel(parts, edge, (i + .5) * edge.length / count, top - 2.4, 1.3, 1.3, '#2c3438', glass, { depth: .05, inset: -.04 });
  }
  const front = frontOf(faces(ring), spec.facing);
  panel(parts, front, Math.min(4, front.length / 3), floor + 1.8, 5, 3.6, '#262a2c', stone, { depth: .1, inset: -1.5 });
}

/** GIS 11110000099600. The ARKO exterior photo shows a freestanding steel screen around the glazing. */
export function drawDaehakroTheatre(parts, { rings: [ring], floor, top, spec }) {
  const lobby = floor + 6, inner = offset(ring, .75);
  envelope(parts, { ring: inner }, flat(floor), flat(lobby), '#304553', null, glass);
  envelope(parts, { ring: inner }, flat(lobby), flat(top - .55), '#657880', '#515957', glass);
  const edges = faces(ring), front = frontOf(edges, spec.facing);
  for (const edge of edges) {
    const w = edge.length, bays = Math.max(1, Math.round(w / 3.6));
    // Tiny segments describe the rounded rear stair, not another bay of scaffolding.
    if (w < 1.8) continue;
    const point = (s, y) => [edge.a[0] + edge.tx * s, y, edge.a[1] + edge.tz * s];
    for (let i = 0; i < bays; i++) {
      const s = i * w / bays;
      panel(parts, edge, s, (floor + top) / 2, .14, top - floor, '#b7bab5', metal, { inset: -.17, depth: .26 });
      if (i % 3 === 0) {
        const end = Math.min(i + 3, bays) * w / bays;
        for (const [lo, hi] of [[lobby, lobby + 4], [lobby + 4, lobby]]) {
          parts.bar(point(s, lo), point(end, hi), .065, '#a6aaa8', { ...metal, sides: 4 });
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const y = lobby + i * (top - lobby) / 4;
      panel(parts, edge, w / 2, y, w, .52, '#394447', stone, { inset: -.78, depth: .72 });
    }
    for (let y = lobby; y < top; y += .92) {
      panel(parts, edge, w / 2, y, w, .095, '#bfc1b9', metal, { depth: .14 });
    }
  }
  const at = front.length * .23, width = Math.min(5, front.length * .45);
  panel(parts, front, at, lobby + 1, width, 4.2, '#302c2c', metal, { depth: .36 });
  for (let i = 0; i < 5; i++) {
    panel(parts, front, at, lobby + 2.55 - i * .72, width * .94, .51, '#db5823', { ...metal, glow: .6 }, { inset: .36 });
  }
}
