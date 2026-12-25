// 윤곽(조각 좌표 미터, [동, 남]) 계산. 외부 패키지 없음.

export const ringArea = (ring) => {
  let sum = 0;
  for (let i = 1; i < ring.length; i += 1) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return sum / 2;
};

export function hullArea(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return 0;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  const upper = [];
  for (const p of [...pts].reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  return Math.abs(ringArea([...hull, hull[0]]));
}

/** 윤곽의 벽 목록. 번호는 조각 파일의 `x.ring`을 처음 부분부터 이어 센 선분 번호(대조표의 입구 벽 번호와 같다). */
export function wallsOf(parts) {
  const walls = [];
  for (const ring of parts) {
    for (let i = 1; i < ring.length; i += 1) {
      const [x0, z0] = ring[i - 1], [x1, z1] = ring[i];
      walls.push({ index: walls.length, a: [x0, z0], b: [x1, z1], length: Math.hypot(x1 - x0, z1 - z0) });
    }
  }
  return walls;
}

/** 점에서 선분까지: 거리와 선분 위의 자리(0~1). */
export function project(point, wall) {
  const [ax, az] = wall.a, [bx, bz] = wall.b;
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((point[0] - ax) * dx + (point[1] - az) * dz) / len2)) : 0;
  return { t, distance: Math.hypot(point[0] - (ax + dx * t), point[1] - (az + dz * t)) };
}

export function nearestWall(point, walls) {
  let best = null;
  for (const wall of walls) {
    const hit = project(point, wall);
    if (!best || hit.distance < best.distance) best = { wall, ...hit };
  }
  return best;
}

/** 가장 긴 벽의 방향으로 잰 길이와 폭. 장단비 = length / width. */
export function extents(parts) {
  const walls = wallsOf(parts);
  if (!walls.length) return { length: 0, width: 0 };
  const longest = walls.reduce((a, b) => (b.length > a.length ? b : a));
  const ux = (longest.b[0] - longest.a[0]) / longest.length, uz = (longest.b[1] - longest.a[1]) / longest.length;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const ring of parts) for (const [x, z] of ring) {
    const along = x * ux + z * uz, across = -x * uz + z * ux;
    a0 = Math.min(a0, along); a1 = Math.max(a1, along); b0 = Math.min(b0, across); b1 = Math.max(b1, across);
  }
  return { length: a1 - a0, width: b1 - b0, axis: Math.atan2(uz, ux) };
}

/** 점에서 다각형 경계까지의 거리. 안이면 0. */
export function distanceToPolygon(point, ring) {
  let inside = false, best = Infinity;
  const [px, pz] = point;
  for (let i = 1; i < ring.length; i += 1) {
    const [x0, z0] = ring[i - 1], [x1, z1] = ring[i];
    if ((z0 > pz) !== (z1 > pz) && px < ((x1 - x0) * (pz - z0)) / (z1 - z0) + x0) inside = !inside;
    const hit = project(point, { a: [x0, z0], b: [x1, z1] });
    if (hit.distance < best) best = hit.distance;
  }
  return inside ? 0 : best;
}

/** 점이 닫힌 윤곽 안에 있는가. */
export function pointInRing(p, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const [x0, y0] = ring[i - 1], [x1, y1] = ring[i];
    if ((y0 > p[1]) !== (y1 > p[1]) && p[0] < ((x1 - x0) * (p[1] - y0)) / (y1 - y0) + x0) inside = !inside;
  }
  return inside;
}
