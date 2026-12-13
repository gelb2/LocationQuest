// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, metal, offset, panel, stone } from '../facade-kit.js';

// 대학로 마로니에공원의 붉은 벽돌 건물들. Outlines and heights are the GIS records (gis_buildings 11110000103110, 11110000028520,
// 11110000099600); the brick courses, slots and openings follow photographs of the park (Marronnier Park 01·04, CC BY-SA 4.0).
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

/** 대학로예술극장 (2009): a dark brick upper block with narrow vertical slits over a fully glazed lobby storey. */
export function drawDaehakroTheatre(parts, { rings: [ring], floor, top }) {
  const lobby = floor + 6;
  envelope(parts, { ring: offset(ring, .8) }, flat(floor), flat(lobby), '#34474e', null, glass);
  for (const edge of faces(offset(ring, .8)).filter(({ length }) => length > 2)) {
    const count = Math.round(edge.length / 2.2);
    for (let i = 0; i <= count; i++) panel(parts, edge, edge.length * i / count, (floor + lobby) / 2, .12, lobby - floor, '#9aa2a4', metal, { depth: .15 });
  }
  envelope(parts, { ring }, flat(lobby), flat(top - .5), '#6e3d31', '#4e3a33', stone);
  for (const edge of faces(ring).filter(({ length }) => length > 3)) {
    panel(parts, edge, edge.length / 2, lobby + .2, edge.length, .4, '#4e2f27', stone, { depth: .3 });
    const count = Math.max(1, Math.round(edge.length / 2.6));
    for (let i = 0; i < count; i++) panel(parts, edge, (i + .5) * edge.length / count, (lobby + top) / 2, .5, (top - lobby) * .7, '#273036', glass, { depth: .05, inset: -.03 });
  }
  envelope(parts, { ring: offset(ring, -.2), holes: [offset(ring, .3)] }, flat(top - .5), flat(top), '#5c362b', '#5c362b', stone);
}
