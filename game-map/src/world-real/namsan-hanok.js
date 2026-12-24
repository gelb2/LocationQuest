// 정본: [남산골한옥마을](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산골한옥마을)
import { GeometryBatch } from './geometry.js';
import { face, wallFrame } from './street-buildings/exterior-geometry.js';
import { frameOf } from '../mapped/frame.js';

const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], k) => sum + ring[k][0] * z - ring[k][1] * x, 0)) / 2;
/** 마당을 두르고 꺾인 집(궁궐 행각, ㄱ·ㄷ·ㅁ자 집). 외곽을 두르는 네모로 지으면 지붕이 100㎡ 넘는 마당을 덮는다. */
export function aroundYard(item) {
  const { long, wide } = frameOf(item.ring), square = 4 * long * wide, own = areaOf(item.ring) - item.holes.reduce((sum, hole) => sum + areaOf(hole), 0);
  return own < square * .75 && square - own > 100;
}

export function namsanHouse(item, center) {
  if (item.roof !== 'hanok') return;
  const close = center && !item.holes.length && Math.max(Math.abs(item.point[0] - center[0]), Math.abs(item.point[1] - center[1])) < 1000;
  if (!close && !aroundYard(item)) return;
  const walls = [item.ring, ...item.holes].flatMap(ring => {
    const own = ring.slice(1).map(([u, v], i) => {
      const [x, z] = ring[i], dx = u - x, dz = v - z;
      return { x, z, dx, dz, frame: wallFrame([x, z], [u, v]) };
    }).filter(w => w.frame.length > .001);
    own.forEach((wall, i) => { wall.next = own[(i + 1) % own.length]; });
    return own;
  });
  const floors = item.floors || 1;
  const floor = item.baseY + .35;
  if (item.vworldTop) {
    // Measure the same triangulation used by the roof. Keep its ridge inside A16.
    let peak = 0;
    new GeometryBatch().floor(item, (x,z) => {
      peak = Math.max(peak, roofLift(walls, x, z));
      return 0;
    }, 1.8);
    const rise = Math.min(peak, item.heightM * .36, item.heightM - .35 - floors * 1.96);
    const eaves = item.baseY + item.heightM - rise;
    return { walls, floor, height: (eaves - floor)/floors, floors, eaves, scale: peak ? rise/peak : 1 };
  }
  const height = Math.max(2.3, Math.min(4.4, (item.heightM - 1.1) / floors));
  return { walls, floor, height, floors, eaves: floor + floors * height };
}

// The shortest run to a wall gives each wing its own hip. No tile spans an open yard.
function roofLift(walls, x, z) {
  let depth = 30;
  for (const wall of walls) {
    const a = x - wall.x, b = z - wall.z;
    const t = Math.min(1, Math.max(0, (a * wall.dx + b * wall.dz) / wall.frame.length ** 2));
    const u = a - t * wall.dx, v = b - t * wall.dz;
    depth = Math.min(depth, u * u + v * v);
  }
  const run = Math.sqrt(depth);
  return run * (.32 + run * .034);
}

export function courtyardRoof(roof, item, { walls, eaves, scale = 1 }) {
  roof.floor(item, (x,z) => eaves + scale * roofLift(walls, x, z), 1.8);
  // Short eaves along each wall. Close outside corners without bridging a recess.
  for (const { frame: wall, dx, dz, next } of walls) {
    const end = wall.length;
    const a = wall.at(0, eaves), b = wall.at(end, eaves);
    const p = wall.at(0, eaves - .12, .55), q = wall.at(end, eaves - .12, .55);
    roof.triangle(a, b, p);
    roof.triangle(p, b, q);
    face(roof, wall, 0, end, eaves - .27, eaves - .12, .55);
    if (dx * next.dz > dz * next.dx) roof.triangle(b, next.frame.at(0, eaves - .12, .55), q);
  }
}

export function courtyardWalls(paint, { walls, floor, floors, height }, low) {
  const stone = paint.in('#afa492'), plaster = paint.in('#e8e1cf'), timber = paint.in('#71412b'), door = paint.in('#a8875c');
  const pane = paint.in('#c6c0a8');
  for (const { frame: wall } of walls) {
    const end = wall.length, bays = Math.max(1, Math.round(end / 2.8)), span = end / bays;
    face(stone, wall, 0, end, Math.min(low - .5, floor - .2), floor, 0);
    face(plaster, wall, 0, end, floor, floor + height * floors, 0);
    for (let i = 0; i < floors; i++) {
      const y = floor + i * height;
      face(timber, wall, 0, end, y + height - .24, y + height, .04);
      for (let j = 0; j < bays; j++) {
        const a = j * span, b = a + span;
        face(timber, wall, a, a + Math.min(.16, span), y, y + height, .06);
        if (span < 1.1) continue;
        face(door, wall, a + .34, b - .24, y + (i ? .78 : .28), y + height - .42, .02);
        face(pane, wall, a + .41, b - .31, y + 1, y + height - .53, .03);
        face(timber, wall, a + span / 2, a + span / 2 + .06, y + (i ? .78 : .28), y + height - .42, .04);
        face(timber, wall, a + .34, b - .24, y + 1.38, y + 1.44, .05);
      }
    }
  }
}
