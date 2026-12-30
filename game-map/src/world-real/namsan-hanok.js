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
  const run = Math.sqrt(Math.min(30, squareTo(walls[nearestWall(walls, x, z)], x, z)));
  return run * (.32 + run * .034);
}

/** 벽 하나까지 거리의 제곱. */
function squareTo(wall, x, z) {
  const a = x - wall.x, b = z - wall.z;
  const t = Math.min(1, Math.max(0, (a * wall.dx + b * wall.dz) / wall.frame.length ** 2));
  const u = a - t * wall.dx, v = b - t * wall.dz;
  return u * u + v * v;
}

function nearestWall(walls, x, z) {
  let best = 0, least = Infinity;
  for (let i = 0; i < walls.length; i++) { const far = squareTo(walls[i], x, z); if (far < least) { least = far; best = i; } }
  return best;
}

/** 두 점 사이에서 가까운 벽이 바뀌는 자리. 용마루와 추녀마루가 지나는 점이다. 꺾임이 없으면 비운다. */
function ridgeBetween(walls, height, a, b, one, two) {
  if (one === two) return;
  // 두 끝의 순서와 상관없이 같은 점이 나와야 옆 삼각형과 틈이 없다.
  if (a[0] > b[0] || a[0] === b[0] && a[2] > b[2]) { [a, b] = [b, a]; [one, two] = [two, one]; }
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
    if (squareTo(walls[one], x, z) <= squareTo(walls[two], x, z)) low = t; else high = t;
  }
  const t = (low + high) / 2, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = height(x, z);
  if (Math.abs(y - a[1] - (b[1] - a[1]) * t) > .03) return [x, y, z];
}

/** 지붕 날개 하나의 해석 법선. 같은 날개 안의 삼각형은 용마루 능선에서는 꺾임을 유지하고 내부 격자 꼭짓점은 합쳐진다. */
function wingNormal(wall, scale, x, z, cx, cz) {
  const len = wall.frame.length, a = x - wall.x, b = z - wall.z;
  const t = Math.min(1, Math.max(0, (a * wall.dx + b * wall.dz) / (len * len)));
  let u = a - t * wall.dx, v = b - t * wall.dz, r2 = u * u + v * v;
  if (r2 < 1e-10) {
    const ca = cx - wall.x, cb = cz - wall.z, ct = Math.min(1, Math.max(0, (ca * wall.dx + cb * wall.dz) / (len * len)));
    u = ca - ct * wall.dx; v = cb - ct * wall.dz; r2 = u * u + v * v;
  }
  const r = Math.sqrt(r2), slope = r > 0 && r2 < 30 ? scale * (.32 + .068 * r) / r : 0;
  const nx = -u * slope, nz = -v * slope, mag = Math.hypot(nx, 1, nz);
  return [nx / mag, 1 / mag, nz / mag];
}

/** 용마루를 가로지르는 삼각형을 용마루에서 나눈다. 나누지 않으면 용마루가 톱니처럼 오르내린다. */
function ridged(roof, walls, height, scale) {
  const custom = roof.triangle !== GeometryBatch.prototype.triangle;
  const emit = (p1, p2, p3) => {
    if (custom) { roof.triangle(p1, p2, p3); return; }
    const cx = (p1[0] + p2[0] + p3[0]) / 3, cz = (p1[2] + p2[2] + p3[2]) / 3;
    const wall = walls[nearestWall(walls, cx, cz)];
    roof.triangleNormals(p1, p2, p3, wingNormal(wall, scale, p1[0], p1[2], cx, cz), wingNormal(wall, scale, p2[0], p2[2], cx, cz), wingNormal(wall, scale, p3[0], p3[2], cx, cz));
  };
  return (...corners) => {
    const [a, b, c] = corners.map(point => [...point]), near = [a, b, c].map(([x, , z]) => nearestWall(walls, x, z));
    const p = ridgeBetween(walls, height, a, b, near[0], near[1]), q = ridgeBetween(walls, height, b, c, near[1], near[2]), r = ridgeBetween(walls, height, c, a, near[2], near[0]);
    const outline = [a, p, b, q, c, r].filter(Boolean);
    if (outline.length === 6) { const x = (p[0] + q[0] + r[0]) / 3, z = (p[2] + q[2] + r[2]) / 3, middle = [x, height(x, z), z]; outline.forEach((point, i) => emit(point, outline[(i + 1) % 6], middle)); return; }
    // 나눈 점이 둘이면 두 점을 잇는 선이 용마루다. 나눈 점에서 부채꼴로 펴면 그 선이 변으로 남는다.
    const from = Math.max(0, outline.findIndex(point => point === p || point === q || point === r));
    for (let i = 1; i + 1 < outline.length; i++) emit(outline[from], outline[(from + i) % outline.length], outline[(from + i + 1) % outline.length]);
  };
}

export function courtyardRoof(roof, item, { walls, eaves, scale = 1 }, simple = false) {
  const height = (x, z) => eaves + scale * roofLift(walls, x, z);
  roof.floor.call({ triangle: ridged(roof, walls, height, scale) }, item, height, simple ? 2.8 : 1.8, simple ? 8 : 16);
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
