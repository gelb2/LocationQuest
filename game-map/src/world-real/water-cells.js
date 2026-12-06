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
