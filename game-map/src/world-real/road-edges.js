// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 보도의 경계석과 차로 사이의 난간. 조각은 칸마다 짓는다.
import { areaIndex } from '../mapped/area-index.js';
import { brinks } from '../mapped/bridge-grade.js';
import { fixturePaint } from './detail-range/look.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { assembleRoadPaint } from './roads.js';
import { drain } from './steps.js';
import { standMedians } from './street-rail-panels.js';

/** Stones along the edge of a footway where it meets the carriageway. They stop at crossings.
 * Only the stones whose middle lies in `inBox` are made; a footway whose bounds miss `box` is passed over. Yields every few footways. */
function* kerbSteps(batch, sidewalks, carriageway, crossing, door, ground, box, inBox, brink) {
  let looked = 0;
  for (const { ring } of sidewalks) {
    if (++looked % 64 === 0) yield;
    if (box && !nearBox(ring, box)) continue;
    for (let first = 1; first < ring.length; first += 200) {
      if (first > 1) yield;
      kerbRing(batch, ring, first, Math.min(ring.length, first + 200), carriageway, crossing, door, ground, inBox, brink);
    }
  }
}

function nearBox(ring, box) {
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0], z = ring[i][1];
    west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z);
  }
  return !(east < box[0] || west >= box[2] || south < box[1] || north >= box[3]);
}

// 경계석의 단면: [차도 쪽으로 나간 거리, 올라온 높이]. 돌 하나의 두 끝에 놓는 꼭짓점 자리는 돌마다 다시 쓴다.
const kerbProfile = [[.10, -.06], [.08, .11], [-.10, .12], [-.42, -.02]];
const corners = kerbProfile.map(() => [[0, 0, 0], [0, 0, 0]]);
function kerbRing(batch, ring, first, end, carriageway, crossing, door, ground, inBox, brink) {
  for (let index = first; index < end; index++) {
    const a = ring[index - 1], b = ring[index], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < .15) continue;
    const nx = (b[1] - a[1]) / length, nz = (a[0] - b[0]) / length, count = Math.ceil(length / 3);
    for (let step = 0; step < count; step++) {
      const from = step / count, to = (step + 1) / count;
      const px = a[0] + (b[0] - a[0]) * from, pz = a[1] + (b[1] - a[1]) * from, qx = a[0] + (b[0] - a[0]) * to, qz = a[1] + (b[1] - a[1]) * to;
      const x = (px + qx) / 2, z = (pz + qz) / 2;
      if (!inBox(x, z) || door(x, z)) continue;
      const side = carriageway(x + nx * .45, z + nz * .45) ? 1 : carriageway(x - nx * .45, z - nz * .45) ? -1 : 0;
      if (!side || crossing(x + nx * side * .9, z + nz * side * .9)) continue;
      // No kerb runs down the side of a bank.
      if (brink && [[px, pz], [x, z], [qx, qz]].some(([u, w]) => kerbProfile.some(([out]) => brink(u + nx * side * out, w + nz * side * out)))) continue;
      const first = ground(px, pz), second = ground(qx, qz);
      for (let k = 0; k < kerbProfile.length; k++) {
        const out = kerbProfile[k][0], lift = kerbProfile[k][1], p = corners[k][0], q = corners[k][1];
        p[0] = px + nx * side * out; p[1] = first + lift; p[2] = pz + nz * side * out;
        q[0] = qx + nx * side * out; q[1] = second + lift; q[2] = qz + nz * side * out;
      }
      for (let face = 1; face < corners.length; face++) {
        const c = corners[face - 1][0], d = corners[face - 1][1], e = corners[face][0], f = corners[face][1];
        if (side > 0) { batch.triangle(c, d, e); batch.triangle(d, f, e); }
        else { batch.triangle(c, e, d); batch.triangle(d, e, f); }
      }
    }
  }
}

/** Streets are coloured on the ground itself. This adds their kerbs, their paint and the railings between the lanes. */
export function assembleRoads(group, data, ground, mats) {
  assembleRoadPaint(group, data, ground, mats);
  drain(roadEdges(data, ground)(group, mats));
}

/** Kerbs and the railings between the lanes, which cannot be made out past the reach of small parts.
 * Returns steps that make those whose middle lies in a square `[x0, z0, x1, z1]` (all of them without one); a side at ±Infinity is open. */
export function roadEdges(data, ground) {
  const { mobility, street, surface } = data, brink = brinks(data, ground);
  let carriageway, crossing, sidewalks, door, water;
  return function* (group, mats, box) {
    if (!sidewalks) {
      sidewalks = street.roadSurfaces.filter(shape => shape.role === 'sidewalk');
      carriageway = areaIndex(street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'));
      crossing = areaIndex(street.crosswalks);
      // 터널 입구까지 이은 길을 가로질러 경계석을 놓지 않는다(mapped/tunnel-mouths.js).
      door = areaIndex(street.roadSurfaces.filter(shape => shape.door));
      water = areaIndex(surface?.water ?? []);
    }
    const inBox = box ? (x, z) => x >= box[0] && x < box[2] && z >= box[1] && z < box[3] : () => true;
    const stones = new GeometryBatch(), medians = mobility.roads.flatMap(({ divider }) => divider ? [divider] : []).concat(street.fences.flatMap(({ role, path }) => role === 'median' ? [path] : []));
    // 다리 위 가드레일도 자료에는 높이 없이 온다. 물 위의 것은 물에 서게 되므로 만들지 않는다.
    standMedians(group, medians, ground, inBox, water, mats.fixtures ?? fixturePaint('Street lamps'));
    yield;
    yield* kerbSteps(stones, sidewalks, carriageway, crossing, door, ground, box, inBox, brink);
    const edge = addBatch(group, stones, mats.kerb);
    if (edge) edge.name = 'Road kerbs';
  };
}
