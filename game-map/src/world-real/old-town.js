import * as THREE from 'three';
import { GeometryBatch, PaintedBatch, addBatch } from './geometry.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

const stone = '#b3aa99', plaster = '#e8e1cf', timber = '#7d4330', door = '#a8875c', dark = '#1b1a18';
const eave = 1.35, gateHeight = 5.4, wallPiece = 5;

/** Centre, direction and half sizes of the rectangle along the longest side of an outline. */
export function frameOf(ring) {
  const [a, b] = ring.slice(1).map((end, index) => [ring[index], end]).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0];
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
  const along = ring.map(([x, z]) => x * u[0] + z * u[1]), across = ring.map(([x, z]) => z * u[0] - x * u[1]);
  const [low, high, near, far] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  const middle = (low + high) / 2, side = (near + far) / 2;
  const frame = { x: middle * u[0] - side * u[1], z: middle * u[1] + side * u[0], u, long: (high - low) / 2, wide: (far - near) / 2 };
  return frame.long >= frame.wide ? frame : { ...frame, u: [-u[1], u[0]], long: frame.wide, wide: frame.long };
}

const corner = ({ x, z, u }, along, across) => [x + u[0] * along - u[1] * across, z + u[1] * along + u[0] * across];
const sides = (frame, long, wide) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => corner(frame, long * s, wide * t))
  .map((start, index, all) => wallFrame(start, all[(index + 1) % 4]));

/** A hipped tile roof that sags towards the eaves and turns up at the corners. */
function tiles(batch, ridges, frame, long, wide, y) {
  const rise = wide * .74, ridge = Math.max(long * .22, long - wide * .78), rows = 4, columns = 6;
  const at = (s, t, end) => {
    const reach = long + (ridge - long) * t, half = wide * (1 - t);
    const lift = y + rise * (.62 * t + .38 * t * t) + .55 * Math.abs(s) ** 3 * (1 - t) ** 2;
    return end ? [end * reach, s * half, lift] : [s * reach, half, lift];
  };
  const put = ([along, across, height], turn = 1) => {
    const [x, z] = corner(frame, along * turn, across * turn);
    return [x, height, z];
  };
  for (const turn of [1, -1]) for (const end of [0, 1]) for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const [s, r] = [column, column + 1].map(step => step / columns * 2 - 1), [t, v] = [row / rows, (row + 1) / rows];
    const [a, b, c, d] = [[s, t], [r, t], [r, v], [s, v]].map(([p, q]) => put(at(p, q, end), turn));
    batch.triangle(a, b, c);
    if (end === 0 || row < rows - 1) batch.triangle(a, c, d);
  }
  const top = wallFrame(corner(frame, -ridge, 0), corner(frame, ridge, 0));
  relief(ridges, top, -.2, top.length + .2, y + rise - .18, y + rise + .34, -.2, .2);
}

/** Posts with plastered walls and doors between them. An open floor keeps the posts and a railing. */
function storey(paint, frame, long, wide, y, height, open) {
  for (const wall of sides(frame, long, wide)) {
    const bays = Math.max(1, Math.round(wall.length / 2.9)), bay = wall.length / bays;
    if (open) relief(paint.in(timber), wall, 0, wall.length, y + .05, y + .85, -.08, 0);
    else face(paint.in(plaster), wall, 0, wall.length, y, y + height, -.12);
    for (let index = 0; index <= bays; index++) relief(paint.in(timber), wall, index * bay - .15, index * bay + .15, y, y + height, -.2, .08);
    relief(paint.in(timber), wall, 0, wall.length, y + height - .34, y + height, -.2, .06);
    for (let index = 0; index < bays && !open; index++) relief(paint.in(door), wall, index * bay + .5, (index + 1) * bay - .5, y + .35, y + height - .6, -.1, .03);
  }
}

/** The stone gate of the fortress with its arch on both faces. */
function stoneGate(paint, masonry, frame, long, wide, low, top) {
  for (const [index, wall] of sides(frame, long, wide).entries()) {
    relief(masonry, wall, 0, wall.length, low, top, -.6, 0);
    if (index % 2) continue;
    const middle = wall.length / 2, sill = top - gateHeight, arch = (radius, offset, color) => {
      const points = Array.from({ length: 9 }, (_, step) => [middle + Math.cos(step * Math.PI / 8) * radius, sill + 2.3 + Math.sin(step * Math.PI / 8) * radius]);
      const ring = [[middle + radius, sill - 1], ...points, [middle - radius, sill - 1]].map(([along, y]) => wall.at(along, y, offset));
      for (let at = 1; at < ring.length - 1; at++) {
        paint.in(color).triangle(ring[0], ring[at], ring[at + 1]);
        paint.in(color).triangle(ring[0], ring[at + 1], ring[at]);
      }
    };
    arch(2.1, .05, '#c9c0ae');
    arch(1.65, .1, dark);
  }
  const [a, b, c, d] = sides(frame, long, wide).map(wall => wall.at(0, top));
  for (const corners of [[a, b, c], [a, c, d]]) paint.in(stone).triangle(...corners);
}

/** Tiled timber buildings, the gates and the fortress wall. Their plans are recorded. Heights and parts are display estimates.
 * Returns where to stand to see each gate from the front. */
export function assembleOldTown(group, { structures, street }, ground, mats) {
  const items = structures.buildings.filter(item => item.roof === 'hanok'), walls = street.fences.filter(row => row.role === 'city_wall');
  const fronts = [];
  if (!items.length) return fronts;
  const roof = new GeometryBatch(), ridges = new GeometryBatch(), paint = new PaintedBatch(), masonry = new GeometryBatch();
  const onWall = (x, z) => walls.some(({ path }) => path.some(([px, pz]) => Math.hypot(px - x, pz - z) < 12));
  for (const item of items) {
    const frame = frameOf(item.ring), { x, z, long, wide } = frame, low = Math.min(...item.ring.map(([px, pz]) => ground(px, pz)));
    let floor = item.baseY + .45;
    // A little off the axis of the passage, from either side.
    if (item.role === 'gate') fronts.push({ x, z, angles: [.42, .42 + Math.PI].map(turn => Math.atan2(-frame.u[1], frame.u[0]) + turn) });
    if (item.role === 'gate' && onWall(x, z)) {
      floor = ground(x, z) + gateHeight;
      stoneGate(paint, masonry, frame, long + .9, wide + .9, low - 2, floor);
    } else for (const wall of sides(frame, long + .55, wide + .55)) relief(paint.in(stone), wall, 0, wall.length, low - .5, floor, -.7, 0);
    const two = item.role === 'gate' ? floor < item.baseY + 1 : wide / long > .8 && long * wide > 60;
    const height = two ? 2.9 : 2.7;
    storey(paint, frame, long, wide, floor, height, item.role === 'gate');
    if (two) {
      if (item.role !== 'gate') tiles(roof, ridges, frame, long + eave, wide + eave, floor + height - .1);
      const inset = item.role === 'gate' ? 0 : Math.min(wide, long) * .34;
      floor += height + (inset ? inset * .5 : .1);
      storey(paint, frame, long - inset, wide - inset, floor, 2.5, item.role === 'gate');
      tiles(roof, ridges, frame, long - inset + eave, wide - inset + eave, floor + 2.4);
    } else tiles(roof, ridges, frame, long + eave, wide + eave, floor + height - .1);
  }
  for (const { path } of walls) for (let index = 1; index < path.length; index++) {
    const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.round(length / wallPiece));
    const at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    for (let piece = 0; piece < count; piece++) {
      const wall = wallFrame(at(piece / count), at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0);
      const around = [-4, 0, 4].map(reach => wall.at(wall.length / 2, 0, reach)).map(([px, , pz]) => ground(px, pz)), top = ground(x, z) + 2.3;
      relief(masonry, wall, -.1, wall.length + .1, Math.min(...around) - 1, top, -.85, .85);
      relief(masonry, wall, .16, wall.length - .16, top, top + 1, -.45, .45);
      relief(ridges, wall, .06, wall.length - .06, top + 1, top + 1.2, -.62, .62);
    }
  }
  const tile = mats.hallRoof, painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide });
  for (const [batch, material, name] of [[roof, tile, 'Tiled roofs'], [ridges, tile, 'Tiled roofs'], [paint, painted, 'Timber halls'], [masonry, mats.fortress, 'Fortress wall']]) {
    const mesh = addBatch(group, batch, material, { cast: true });
    if (mesh) mesh.name = name;
  }
  return fronts;
}
