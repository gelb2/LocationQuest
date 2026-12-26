// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { containsPoint } from '../mapped/polygon-coverage.js';

const cell = 120, along = 40, across = 60;

/** The 120 m squares that hold some of the water polygons `waters`, as [x0, z0, x1, z1] in their own metres.
 * The river's mirror is drawn only while one of these squares is in the camera's view. */
export function waterCells(waters) {
  const found = new Set();
  const mark = (x, z) => found.add(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
  for (const water of waters) {
    const shape = { ring: water.ring, holes: water.holes ?? [] };
    // Along every edge, so a narrow channel is found between the samples inside.
    for (const ring of [shape.ring, ...shape.holes]) for (let i = 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1], [bx, bz] = ring[i], parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / along));
      for (let k = 0; k <= parts; k++) mark(ax + (bx - ax) * k / parts, az + (bz - az) * k / parts);
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of shape.ring) [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
    for (let x = x0 + across / 2; x < x1; x += across) for (let z = z0 + across / 2; z < z1; z += across) if (containsPoint(shape, [x, z])) mark(x, z);
  }
  return [...found].map(key => {
    const [i, j] = key.split(',').map(Number);
    return [i * cell, j * cell, (i + 1) * cell, (j + 1) * cell];
  });
}

/** 하천 메시 `mesh` 의 120m 칸마다 물의 평면 넓이(㎡)와 평균 높이. 하천은 땅을 따라 흘러내려 칸마다 높이가 다르다. 칸 상자는 `offset` 만큼 옮긴 지도 좌표다.
 * 조각 끝에 세운 물 장막처럼 선 삼각형은 세지 않는다. */
export function streamCells(mesh, [ox, oz]) {
  const { array: at, count } = mesh.geometry.getAttribute('position'), cells = new Map(), lift = mesh.position.y;
  for (let i = 0; i < count * 3; i += 9) {
    // 메시는 눕혀 두었으므로 평면 좌표는 (x, -z), 높이는 셋째 값이다.
    const area = Math.abs((at[i + 3] - at[i]) * (at[i + 7] - at[i + 1]) - (at[i + 4] - at[i + 1]) * (at[i + 6] - at[i])) / 2;
    if (area < .01) continue;
    const x = Math.floor((at[i] + at[i + 3] + at[i + 6]) / 3 / cell), z = Math.floor(-(at[i + 1] + at[i + 4] + at[i + 7]) / 3 / cell), key = `${x},${z}`;
    let found = cells.get(key);
    if (!found) cells.set(key, found = { x, z, area: 0, sum: 0, low: Infinity, high: -Infinity });
    const y = (at[i + 2] + at[i + 5] + at[i + 8]) / 3;
    found.area += area;
    found.sum += area * y;
    found.low = Math.min(found.low, y);
    found.high = Math.max(found.high, y);
  }
  return [...cells.values()].map(({ x, z, area, sum, low, high }) => ({ area, level: lift + sum / area,
    corners: [[ox + x * cell, lift + low - 1, oz + z * cell], [ox + (x + 1) * cell, lift + high + 1, oz + (z + 1) * cell]] }));
}
