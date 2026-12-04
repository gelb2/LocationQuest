import { containsPoint } from './polygon-coverage.js';

const cell = 24;

/** Sorts boxes [west, north, east, south, item] into squares, so a point is compared with its neighbours only. */
export function boxIndex(boxes) {
  const cells = new Map(), none = [];
  for (const box of boxes) {
    const [west, north, east, south] = box.slice(0, 4).map(value => Math.floor(value / cell));
    for (let row = north; row <= south; row++) for (let col = west; col <= east; col++) {
      const key = col * 4096 + row;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(box);
    }
  }
  return (x, z) => cells.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) ?? none;
}

export function boxOf({ ring }, reach = 0) {
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  for (const [x, z] of ring) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    north = Math.min(north, z);
    south = Math.max(south, z);
  }
  return [west - reach, north - reach, east + reach, south + reach];
}

/** Finds the shape under a point. */
export function areaIndex(shapes) {
  const near = boxIndex(shapes.map(shape => [...boxOf(shape), shape]));
  return (x, z) => near(x, z).find(([west, north, east, south, shape]) => x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]))?.[4];
}
