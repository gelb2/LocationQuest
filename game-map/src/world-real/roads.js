import { areaIndex } from '../mapped/area-index.js';
import { lines, markStretch } from '../mapped/lane-paint.js';
import { brinks } from '../mapped/bridge-grade.js';
import { mitre } from './corner-join.js';
import { deckLanes } from '../mapped/deck-roads.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { drain } from './steps.js';
import { crossingPaint, footwayPaint, lotPaint, paintLift } from './road-marks.js';

export { footwayPaint, paintLift } from './road-marks.js';

const piece = 4, fine = .5;

const strokeSides = [-1, 1, -1, 1, 1, -1], middle = [0], left = [-1], right = [1];
/** A painted line. `dash` is [painted, period] in metres. `ground` gives the height of the road. Nothing is painted where `off(x, z)` holds.
 * Bends share their corner vertices (mitre); sharper ones are closed on the outside by one triangle (bevel). */
export function paintLine(batch, line, ground, width, dash, off) {
  // 1cm 안의 점을 건너뛰어 이어진 변만 남긴다. 그래야 이웃한 변의 끝이 만난다.
  const points = [];
  for (const point of line) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= .01) points.push(point);
  }
  const half = width / 2, head = [0, 0], tail = [0, 0];
  let travelled = 0, mitred = false, reached = false, px = 0, pz = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], dx = points[i][0] - x, dz = points[i][1] - z, length = Math.hypot(dx, dz);
    const nx = dz / length, nz = -dx / length;
    let bevel = i > 1 && !mitred && reached;
    head[0] = mitred ? tail[0] : nx; head[1] = mitred ? tail[1] : nz;
    tail[0] = nx; tail[1] = nz;
    mitred = false; reached = false;
    if (i + 1 < points.length) {
      const ex = points[i + 1][0] - points[i][0], ez = points[i + 1][1] - points[i][1], long = Math.hypot(ex, ez);
      mitred = mitre(tail, nx, nz, ez / long, -ex / long, half, Math.min(length, long));
    }
    const lifted = (u, w) => [u, ground(u, w) + paintLift, w];
    const vector = distance => distance <= 1e-6 ? head : distance >= length - 1e-6 ? tail : undefined;
    const at = (distance, sign) => {
      const joint = vector(distance), vx = joint ? joint[0] : nx, vz = joint ? joint[1] : nz;
      return lifted(x + dx * distance / length + vx * half * sign, z + dz * distance / length + vz * half * sign);
    };
    // 가늘어진 줄을 넓힐 방향은 단위 벡터이고, 마이터 꼭짓점에서는 두 변이 같은 값을 쓴다.
    const edge = (signs, distance) => {
      const joint = vector(distance), long = joint ? Math.hypot(joint[0], joint[1]) : 1;
      batch.edges(signs, joint ? joint[0] / long : nx, joint ? joint[1] / long : nz, width);
    };
    const quad = (start, end) => {
      if (bevel && start <= 1e-6) {
        bevel = false;
        // 앞 변의 법선에서 이 변의 법선으로 도는 쪽이 바깥이다. 획과 같은 방향으로 감는다.
        const turn = px * nz - pz * nx, outer = turn > 0 ? 1 : -1;
        if (Math.abs(turn) > 1e-3) {
          const first = turn > 0 ? [px, pz] : [nx, nz], second = turn > 0 ? [nx, nz] : [px, pz], side = outer > 0 ? right : left;
          batch.triangle(lifted(x, z), lifted(x + first[0] * half * outer, z + first[1] * half * outer), lifted(x + second[0] * half * outer, z + second[1] * half * outer));
          batch.edges(middle, 0, 0, width);
          batch.edges(side, first[0], first[1], width);
          batch.edges(side, second[0], second[1], width);
        }
      }
      // 마이터 꼭짓점은 안쪽으로 물려 들어온다. 그보다 짧은 획은 뒤집히므로 물림의 두 배까지 늘린다(물림은 변의 절반을 넘지 않는다).
      if (start <= 1e-6) end = Math.max(end, 2 * half * Math.abs(head[0] * dx + head[1] * dz) / length);
      if (end >= length - 1e-6) {
        start = Math.min(start, length - 2 * half * Math.abs(tail[0] * dx + tail[1] * dz) / length);
        reached = true;
      }
      const a = at(start, -1), b = at(start, 1), c = at(end, -1), d = at(end, 1);
      batch.triangle(a, b, c);
      batch.triangle(b, d, c);
      for (let corner = 0; corner < 6; corner++) edge(strokeSides[corner] > 0 ? right : left, corner === 2 || corner > 3 ? end : start);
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
    px = nx; pz = nz;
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

/** `lots` 는 주차장 바닥의 높이다. 주면 횡단보도와 과속방지턱과 주차칸의 선도 같은 메시에 칠한다. 구역 하나를 연 지도는 거리 물건(street-objects.js, parked-cars.js)이 칠한다. */
export function assembleRoadPaint(group, data, ground, mats, lots) {
  const { mobility, street } = data, footway = street && footwayPaint(street), brink = brinks(data, ground), off = brink ? (x, z) => footway?.(x, z) || brink(x, z) : footway;
  const [white, yellow, blue] = [mats.laneWhite, mats.laneYellow, mats.laneBlue].map(paint => new GeometryBatch({ textured: false, paint })), batches = { white, yellow, blue };
  for (const road of mobility.roads) {
    for (const stretch of road.middles ?? []) markStretch({ white, yellow }, stretch, ground, paintLine);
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
  for (const deck of mobility.bridges) for (const stretch of (ownership.id = deck.id, deckLanes(deck))) if (!stretch.elsewhere) markStretch({ white, yellow }, stretch, () => deck.deckY, paintLine);
  ownership.id = undefined;
  if (lots) {
    drain(crossingPaint(white, yellow, street, ground));
    lotPaint(white, data, lots);
  }
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);
  if (mats.laneBlue) addBatch(group, blue, mats.laneBlue);
}
