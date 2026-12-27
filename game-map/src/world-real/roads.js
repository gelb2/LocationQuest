import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';
import { brinks } from '../mapped/bridge-grade.js';
import { deckLanes } from '../mapped/deck-roads.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { drain } from './steps.js';

/** Road paint floats this far above the ground it is sprayed on. */
export const paintLift = .05;
const piece = 4, fine = .5;

const strokeSides = [-1, 1, -1, 1, 1, -1];
/** Where paint of the lane survey lies on a footway. The two surveys differ by up to a metre, so a lane line can run along inside the kerb. */
const footways = new WeakMap();
export function footwayPaint({ roadSurfaces = [], crosswalks = [] }) {
  // The near parts of a tile are made square by square from the same surfaces.
  if (footways.has(roadSurfaces)) return footways.get(roadSurfaces);
  const footway = areaIndex(roadSurfaces.filter(({ role }) => role === 'sidewalk')), street = areaIndex([...roadSurfaces.filter(({ role }) => role !== 'sidewalk'), ...crosswalks]);
  const off = (x, z) => Boolean(footway(x, z)) && !street(x, z);
  footways.set(roadSurfaces, off);
  return off;
}

/** A painted line. `dash` is [painted, period] in metres. `ground` gives the height of the road. Nothing is painted where `off(x, z)` holds. */
export function paintLine(batch, line, ground, width, dash, off) {
  let travelled = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z, length = Math.hypot(dx, dz);
    if (length < .01) continue;
    const nx = dz / length * width / 2, nz = -dx / length * width / 2;
    const at = (distance, sign) => {
      const px = x + dx * distance / length + nx * sign, pz = z + dz * distance / length + nz * sign;
      return [px, ground(px, pz) + paintLift, pz];
    };
    const quad = (start, end) => {
      const a = at(start, -1), b = at(start, 1), c = at(end, -1), d = at(end, 1);
      batch.triangle(a, b, c);
      batch.triangle(b, d, c);
      batch.edges(strokeSides, dz / length, -dx / length, width);
    };
    const stroke = (from, to) => {
      const count = Math.ceil((to - from) / piece);
      for (let step = 0; step < count; step++) {
        const [start, end] = [from + (to - from) * step / count, from + (to - from) * (step + 1) / count];
        if (!off) { quad(start, end); continue; }
        const parts = Math.ceil((end - start) / fine), each = (end - start) / parts;
        let open;
        for (let part = 0; part <= parts; part++) {
          const middle = start + (part + .5) * each, clear = part < parts && !off(x + dx * middle / length, z + dz * middle / length);
          if (clear) open ??= start + part * each;
          else if (open !== undefined) { quad(open, start + part * each); open = undefined; }
        }
      }
    };
    if (dash) {
      for (let start = -(travelled % dash[1]); start < length; start += dash[1]) {
        if (Math.min(length, start + dash[0]) > Math.max(0, start)) stroke(Math.max(0, start), Math.min(length, start + dash[0]));
      }
    } else stroke(0, length);
    travelled += length;
  }
}

/** A convex piece of painted mark (a direction arrow's shaft or head), laid on the ground facing up as paintLine's strokes do. A piece that hangs over a `brink` is left out. */
export function paintPiece(batch, points, ground, brink) {
  if (brink && points.some(([x, z], i) => { const [u, w] = points[(i + 1) % points.length], count = Math.ceil(Math.hypot(u - x, w - z) / fine); return Array.from({ length: count }, (_, part) => part / count).some(t => brink(x + (u - x) * t, z + (w - z) * t)); })) return;
  const area = points.reduce((sum, [x, z], i) => { const [u, w] = points[(i + 1) % points.length]; return sum + x * w - z * u; }, 0);
  const ring = (area > 0 ? points : [...points].reverse()).map(([x, z]) => [x, ground(x, z) + paintLift, z]);
  for (let i = 1; i + 1 < ring.length; i++) batch.triangle(ring[0], ring[i], ring[i + 1]);
  batch.edges(Array((ring.length - 2) * 3).fill(0));
}

/** Middle, lane and edge lines for one stretch between junctions, and the stop line before a crossing. */
function markStretch({ white, yellow }, { path, widthM, stops, oneway }, ground) {
  const half = widthM / 2;
  if (oneway) {
    // 한 방향 차도: 왼쪽 끝은 노란 선, 오른쪽 끝은 흰 선이다.
    const lanes = Math.max(1, Math.floor((widthM - .4) / 3));
    paintLine(yellow, aside(path, .32 - half), ground, .14);
    for (let lane = 1; lane < lanes; lane++) paintLine(white, aside(path, (half - .32) * (2 * lane / lanes - 1)), ground, .13, [3, 8]);
    paintLine(white, aside(path, half - .32), ground, .14);
    return;
  }
  if (widthM < 5.4) {
    for (const side of [-1, 1]) paintLine(white, aside(path, side * (half - .32)), ground, .12);
    return;
  }
  const lanes = Math.max(1, Math.floor((half - .3) / 3));
  for (const shift of widthM > 12 ? [-.16, .16] : [0]) paintLine(yellow, aside(path, shift), ground, .14);
  for (const side of [-1, 1]) {
    for (let lane = 1; lane < lanes; lane++) paintLine(white, aside(path, side * (half - .4) * lane / lanes), ground, .13, [3, 8]);
    paintLine(white, aside(path, side * (half - .4)), ground, .14);
  }
  stops.forEach((stop, end) => {
    if (!stop) return;
    const [[x, z], [bx, bz]] = end ? [path.at(-1), path.at(-2)] : path, length = Math.hypot(x - bx, z - bz);
    const right = [-(z - bz) / length, (x - bx) / length];
    paintLine(white, [[x + right[0] * .3, z + right[1] * .3], [x + right[0] * (half - .5), z + right[1] * (half - .5)]], ground, .42);
  });
}

/** Rails and posts along the middle of a road. Only the stretches whose middle lies in `inBox` are made; posts keep their spacing along the whole line. */
function medianRails(metal, caps, line, ground, inBox = () => true) {
  let nextPost = 0;
  for (let i = 1; i < line.length; i++) {
    const wall = wallFrame(line[i - 1], line[i]);
    if (wall.length < .05) continue;
    const [x, , z] = wall.at(wall.length / 2, 0), y = ground(x, z), made = inBox(x, z);
    if (made) for (const rail of [.32, .62]) relief(metal, wall, 0, wall.length, y + rail, y + rail + .055, -.028, .028);
    while (nextPost < wall.length) {
      if (made) {
        relief(metal, wall, nextPost - .047, nextPost + .047, y, y + .81, -.047, .047);
        relief(caps, wall, nextPost - .049, nextPost + .049, y + .7, y + .82, -.049, .049);
      }
      nextPost += 2.6;
    }
    nextPost -= wall.length;
  }
}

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

/** The paint of the lanes, which shows as far as the roads do. */
// Paint of a recorded line by its kind: colour, width and dash (paint and gap in metres). Gwangju-daero's survey names median and
// separator; Seoul's lane records the rest (tools/geography/collect_city.py LANES). Korean lane dashes are 3 m of paint and 5 m apart.
const lines = {
  median: ['yellow', .13], separator: ['white', .13, [3.25, 8]], dashed: ['white', .15, [3, 8]], solid: ['white', .15], stop: ['white', .45],
  yellow: ['yellow', .15], 'yellow-dashed': ['yellow', .15, [3, 8]], bus: ['blue', .2],
};

export function assembleRoadPaint(group, data, ground, mats) {
  const { mobility, street } = data, footway = street && footwayPaint(street), brink = brinks(data, ground), off = brink ? (x, z) => footway?.(x, z) || brink(x, z) : footway;
  const [white, yellow, blue] = [mats.laneWhite, mats.laneYellow, mats.laneBlue].map(paint => new GeometryBatch({ paint })), batches = { white, yellow, blue };
  for (const road of mobility.roads) {
    for (const stretch of road.middles ?? []) markStretch({ white, yellow }, stretch, ground);
    for (const { type, points } of road.markings ?? []) {
      if (type === 'fill') {
        const middle = axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
        if (!off?.(middle(0), middle(1))) paintPiece(white, points, ground, brink);
        continue;
      }
      // Painted words come from road-text.js, which draws their letters.
      if (type === 'text') continue;
      const [colour, width, dash] = lines[type] ?? lines.separator;
      paintLine(batches[colour], points, ground, width, dash, off);
    }
  }
  for (const deck of mobility.bridges) for (const stretch of (ownership.id = deck.id, deckLanes(deck))) if (!stretch.elsewhere) markStretch({ white, yellow }, stretch, () => deck.deckY);
  ownership.id = undefined;
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);
  if (mats.laneBlue) addBatch(group, blue, mats.laneBlue);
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
    // 다리 위 가드레일도 자료에는 높이 없이 온다. 물 위의 것은 물에 서게 되므로 만들지 않는다.
    const dry = (x, z) => inBox(x, z) && !water(x, z);
    const metal = new GeometryBatch(), caps = new GeometryBatch(), stones = new GeometryBatch();
    for (const road of mobility.roads) if (road.divider) medianRails(metal, caps, road.divider, ground, dry);
    for (const { role, path } of street.fences) if (role === 'median') medianRails(metal, caps, path, ground, dry);
    yield;
    yield* kerbSteps(stones, sidewalks, carriageway, crossing, door, ground, box, inBox, brink);
    const edge = addBatch(group, stones, mats.kerb);
    if (edge) edge.name = 'Road kerbs';
    for (const [batch, material] of [[metal, mats.darkMetal], [caps, mats.laneYellow]]) {
      const mesh = addBatch(group, batch, material, { cast: batch === metal });
      if (mesh) mesh.name = 'Guard fences';
    }
  };
}
