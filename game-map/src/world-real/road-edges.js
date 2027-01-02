// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 보도의 경계석과 차로 사이의 난간. 조각은 칸마다 짓는다.
import { areaIndex } from '../mapped/area-index.js';
import { brinks } from '../mapped/bridge-grade.js';
import { mitre } from './corner-join.js';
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
const corners = kerbProfile.map(() => [[0, 0, 0], [0, 0, 0]]), beyond = kerbProfile.map(() => [0, 0, 0]);
// 지금 짓는 변과 앞뒤 변, 두 끝에서 단면을 놓는 벡터.
const blankEdge = () => ({ ax: 0, az: 0, bx: 0, bz: 0, nx: 0, nz: 0, length: 0, count: 0 });
const here = blankEdge(), before = blankEdge(), after = blankEdge(), head = [0, 0], tail = [0, 0];

/** `ring[index - 1]` 에서 `ring[index]` 까지의 변을 `into` 에 적는다. 돌을 놓지 않는 15cm 아래의 변이면 false. */
function edgeAt(ring, index, into) {
  const a = ring[index - 1], b = ring[index], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length < .15) return false;
  into.ax = a[0]; into.az = a[1]; into.bx = b[0]; into.bz = b[1]; into.length = length;
  into.nx = (b[1] - a[1]) / length; into.nz = (a[0] - b[0]) / length; into.count = Math.ceil(length / 3);
  return true;
}

/** 고리를 `way`(1 또는 -1) 쪽으로 돌며 처음 만나는 돌 놓는 변을 `into` 에 적는다. 그런 변이 이것뿐이면 false. */
function neighbour(ring, index, way, into) {
  const edges = ring.length - 1;
  for (let at = (index - 1 + way + edges) % edges + 1; at !== index; at = (at - 1 + way + edges) % edges + 1) if (edgeAt(ring, at, into)) return true;
  return false;
}

/** 이 변의 `step` 번째 돌이 서면 차도가 있는 쪽(1 또는 -1), 서지 않으면 0. 어느 칸에서 지어도 같아야 하므로 칸은 보지 않는다. */
function standing({ ax, az, bx, bz, nx, nz, count }, step, carriageway, crossing, door, brink) {
  const from = step / count, to = (step + 1) / count;
  const px = ax + (bx - ax) * from, pz = az + (bz - az) * from, qx = ax + (bx - ax) * to, qz = az + (bz - az) * to;
  const x = (px + qx) / 2, z = (pz + qz) / 2;
  if (door(x, z)) return 0;
  const side = carriageway(x + nx * .45, z + nz * .45) ? 1 : carriageway(x - nx * .45, z - nz * .45) ? -1 : 0;
  if (!side || crossing(x + nx * side * .9, z + nz * side * .9)) return 0;
  // No kerb runs down the side of a bank.
  if (brink && [[px, pz], [x, z], [qx, qz]].some(([u, w]) => kerbProfile.some(([out]) => brink(u + nx * side * out, w + nz * side * out)))) return 0;
  return side;
}

/** 단면 둘 사이의 면 하나. 두 끝은 차도가 있는 쪽에 따라 감는 방향이 바뀐다. */
function face(batch, side, c, d, e, f) {
  if (side > 0) { batch.triangle(c, d, e); batch.triangle(d, f, e); }
  else { batch.triangle(c, e, d); batch.triangle(d, e, f); }
}

function kerbRing(batch, ring, first, end, carriageway, crossing, door, ground, inBox, brink) {
  for (let index = first; index < end; index++) {
    if (!edgeAt(ring, index, here)) continue;
    const { ax, az, bx, bz, nx, nz, length, count } = here;
    for (let step = 0; step < count; step++) {
      const from = step / count, to = (step + 1) / count, last = step === count - 1;
      const px = ax + (bx - ax) * from, pz = az + (bz - az) * from, qx = last ? bx : ax + (bx - ax) * to, qz = last ? bz : az + (bz - az) * to;
      if (!inBox((px + qx) / 2, (pz + qz) / 2)) continue;
      const side = standing(here, step, carriageway, crossing, door, brink);
      if (!side) continue;
      head[0] = tail[0] = nx; head[1] = tail[1] = nz;
      // 변의 첫 돌과 끝 돌만 이웃 변의 맞닿은 돌을 본다.
      if (!step && neighbour(ring, index, -1, before) && before.bx === ax && before.bz === az && standing(before, before.count - 1, carriageway, crossing, door, brink) === side) {
        mitre(head, before.nx, before.nz, nx, nz, .42, Math.min(before.length, length));
      }
      let open = false;
      if (last && neighbour(ring, index, 1, after) && Math.hypot(after.ax - bx, after.az - bz) <= .3 && standing(after, 0, carriageway, crossing, door, brink) === side) {
        open = !(after.ax === bx && after.az === bz && mitre(tail, nx, nz, after.nx, after.nz, .42, Math.min(length, after.length)));
      }
      const near = ground(px, pz), far = ground(qx, qz);
      for (let k = 0; k < kerbProfile.length; k++) {
        const out = kerbProfile[k][0], lift = kerbProfile[k][1], p = corners[k][0], q = corners[k][1];
        p[0] = px + head[0] * side * out; p[1] = near + lift; p[2] = pz + head[1] * side * out;
        q[0] = qx + tail[0] * side * out; q[1] = far + lift; q[2] = qz + tail[1] * side * out;
      }
      for (let k = 1; k < corners.length; k++) face(batch, side, corners[k - 1][0], corners[k - 1][1], corners[k][0], corners[k][1]);
      if (!open) continue;
      // 베벨: 이 돌의 끝 단면에서 다음 돌의 첫 단면까지, 벌어지는 쪽의 면 둘만 잇는다.
      const next = ground(after.ax, after.az);
      for (let k = 0; k < kerbProfile.length; k++) {
        const out = kerbProfile[k][0], point = beyond[k];
        point[0] = after.ax + after.nx * side * out; point[1] = next + kerbProfile[k][1]; point[2] = after.az + after.nz * side * out;
      }
      // 차도 쪽으로 꺾이면 단면의 뒤가, 반대면 앞이 벌어진다.
      const inward = (after.nx * nz - after.nz * nx) * side > 0;
      for (let k = inward ? 2 : 1, stop = k + 2; k < stop; k++) face(batch, side, corners[k - 1][1], beyond[k - 1], corners[k][1], beyond[k]);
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
      crossing = areaIndex(street.crosswalks.filter(row => !row.unpainted));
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
