// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md#제작-방식)
import { triangulate } from '../geometry.js';
import { turnedProfile } from '../mesh-utils.js';

// Tools every named building of 종로·광화문 is drawn with. Rings are scene x/z of the tile, counter or clockwise.
export const stone = { rough: .86 }, metal = { rough: .42, metal: .55 }, glass = { rough: .12, metal: .55, glow: .35 };
export const flat = y => () => y;

function ccw(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length - 1; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area > 0;
}
const closed = ring => ring.length && (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) ? [...ring, ring[0]] : ring;

/** The edges of a ring, each with its run (tx, tz) and its outward normal (nx, nz). */
export function faces(ring) {
  ring = closed(ring);
  const positive = ccw(ring);
  return ring.slice(1).map(([bx, bz], n) => {
    const [ax, az] = ring[n], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    return { a: [ax, az], b: [bx, bz], length, tx, tz, nx: positive ? tz : -tz, nz: positive ? -tx : tx };
  }).filter(face => face.length > .1);
}

/** The edge that faces a compass bearing most (0 = north, 90 = east), weighted by its length. */
export function frontOf(edges, bearing) {
  const angle = bearing * Math.PI / 180, match = face => face.nx * Math.sin(angle) - face.nz * Math.cos(angle);
  return edges.reduce((best, face) => face.length * Math.max(0, match(face)) ** 4 > best.length * Math.max(0, match(best)) ** 4 ? face : best);
}

/** Walls between two heights (functions of x, z) and a roof over a ring with holes. */
export function envelope(parts, { ring, holes = [] }, bottom, top, wall, roof, finish = stone) {
  ring = closed(ring);
  for (const [index, loop] of [ring, ...holes.map(closed)].entries()) {
    const reverse = ccw(loop) === (index === 0);
    const sides = faces(loop).flatMap(({ a: [ax, az], b: [bx, bz] }) => {
      const a = [ax, bottom(ax, az), az], b = [bx, bottom(bx, bz), bz], c = [bx, top(bx, bz), bz], d = [ax, top(ax, az), az];
      return (reverse ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat();
    });
    parts.flat(sides, wall, finish);
  }
  if (!roof) return;
  const { points, faces: triangles } = triangulate({ ring, holes });
  parts.flat(triangles.flatMap(face => face.toReversed().flatMap(at => { const { x, y: z } = points[at]; return [x, top(x, z), z]; })), roof, { rough: .8 });
}

/** A box laid flat on a face: `along` metres from its start, centred at height y. */
export function panel(parts, edge, along, y, width, height, color, finish, { depth = .1, inset = 0 } = {}) {
  const { a: [ax, az], tx, tz, nx, nz } = edge;
  parts.box([width, height, depth], [ax + tx * along + nx * (depth / 2 + inset), y, az + tz * along + nz * (depth / 2 + inset)], color, { turn: [0, Math.atan2(-tz, tx), 0], soft: Math.min(.04, depth * .3), ...finish });
}

/** Mullions every `bay` metres and transoms every `storey` metres over a face, between y0 and y1. */
export function grid(parts, edge, y0, y1, bay, storey, color, { depth = .18, width = .16, band = .22, finish = metal, from = 0, to = edge.length } = {}) {
  const run = to - from, count = Math.max(1, Math.round(run / bay));
  for (let at = 0; at <= count; at++) panel(parts, edge, from + run * at / count, (y0 + y1) / 2, width, y1 - y0, color, finish, { depth });
  if (storey) for (let y = y0 + storey; y < y1 - .1; y += storey) panel(parts, edge, (from + to) / 2, y, run, band, color, finish, { depth: depth * .7 });
}

/** A ring pulled towards its middle by `ratio` (1 keeps it). */
export function shrink(ring, ratio, [cx, cz] = middle(ring)) {
  return ring.map(([x, z]) => [cx + (x - cx) * ratio, cz + (z - cz) * ratio]);
}

export function middle(ring) {
  const open = closed(ring).slice(0, -1);
  return [open.reduce((s, [x]) => s + x, 0) / open.length, open.reduce((s, [, z]) => s + z, 0) / open.length];
}

/** A ring moved inwards by `metres` along each edge's normal (for setbacks and parapets). */
export function offset(ring, metres) {
  // faces() leaves out edges of 10 cm and less, so their corners go too: every corner keeps one edge before and one after it.
  const open = closed(ring).slice(0, -1), loop = [];
  for (const point of open) if (!loop.length || Math.hypot(point[0] - loop.at(-1)[0], point[1] - loop.at(-1)[1]) > .1) loop.push(point);
  while (loop.length > 1 && Math.hypot(loop[0][0] - loop.at(-1)[0], loop[0][1] - loop.at(-1)[1]) <= .1) loop.pop();
  if (loop.length < 3) return closed(ring);
  const edges = faces([...loop, loop[0]]);
  return closed(loop.map((_, i) => {
    const before = edges[(i - 1 + edges.length) % edges.length], after = edges[i];
    const nx = before.nx + after.nx, nz = before.nz + after.nz, size = Math.hypot(nx, nz) || 1, scale = metres / Math.max(.35, (nx * after.nx + nz * after.nz) / size);
    return [loop[i][0] - nx / size * scale, loop[i][1] - nz / size * scale];
  }));
}

/** A curtain-walled storey stack: glass between `y0` and `y1`, a frame grid on every face, a parapet at the top. */
export function tower(parts, ring, y0, y1, { glassColor = '#3f5763', frame = '#9aa4a6', bay = 1.6, storey = 4, parapet = 1.1, roof = '#7d8386', wall, finish = glass } = {}) {
  envelope(parts, { ring }, flat(y0), flat(y1), wall ?? glassColor, roof, wall ? stone : finish);
  for (const edge of faces(ring).filter(({ length }) => length > 2)) grid(parts, edge, y0, y1, bay, storey, frame);
  if (parapet) envelope(parts, { ring: offset(ring, -.05) }, flat(y1), flat(y1 + parapet), frame, roof, metal);
}

/** Where the ground meets a footprint: the lowest point of the ground under its corners. */
export const footing = (ring, ground) => Math.min(...ring.map(([x, z]) => ground(x, z)));

/** A solid turned about the vertical axis from [radius, height] pairs, closed at both ends (the shared turnedProfile, unshaded). */
export const turned = (profile, sides = 24) => turnedProfile([[0, profile[0][1]], ...profile, [0, profile.at(-1)[1]]], sides, null);
