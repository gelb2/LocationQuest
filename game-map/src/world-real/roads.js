import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';
import { brinks } from '../mapped/bridge-grade.js';
import { deckLanes } from '../mapped/deck-roads.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { drain } from './steps.js';
import { crossingPaint, footwayPaint, lotPaint, paintLift } from './road-marks.js';

export { footwayPaint, paintLift } from './road-marks.js';

const piece = 4, fine = .5;

const strokeSides = [-1, 1, -1, 1, 1, -1];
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

/** The paint of the lanes, which shows as far as the roads do. */
// Paint of a recorded line by its kind: colour, width and dash (paint and gap in metres). Gwangju-daero's survey names median and
// separator; Seoul's lane records the rest (tools/geography/collect_city.py LANES). Korean lane dashes are 3 m of paint and 5 m apart.
const lines = {
  median: ['yellow', .13], separator: ['white', .13, [3.25, 8]], dashed: ['white', .15, [3, 8]], solid: ['white', .15], stop: ['white', .45],
  yellow: ['yellow', .15], 'yellow-dashed': ['yellow', .15, [3, 8]], bus: ['blue', .2],
};

/** `lots` 는 주차장 바닥의 높이다. 주면 횡단보도와 과속방지턱과 주차칸의 선도 같은 메시에 칠한다. 구역 하나를 연 지도는 거리 물건(street-objects.js, parked-cars.js)이 칠한다. */
export function assembleRoadPaint(group, data, ground, mats, lots) {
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
  if (lots) {
    drain(crossingPaint(white, yellow, street, ground));
    lotPaint(white, data, lots);
  }
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);
  if (mats.laneBlue) addBatch(group, blue, mats.laneBlue);
}
