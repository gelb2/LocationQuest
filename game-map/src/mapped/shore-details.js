import { boxIndex, boxOf } from './area-index.js';
import { hashId } from './spatial.js';
import { shoreline } from './shoreline.js';

function encloses(ring, x, z) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
  }
  return inside;
}

// Shapes are sorted into squares first, so a point is tested against its neighbours only.
function exclusion(polygons) {
  const near = boxIndex(polygons.map(shape => [...boxOf(shape), shape]));
  return (x, z) => near(x, z).some(([west, north, east, south, { ring, holes }]) =>
    x >= west && x <= east && z >= north && z <= south &&
    encloses(ring, x, z) && !holes.some(hole => encloses(hole, x, z))
  );
}

export function shoreDetails(data) {
  const steps = shoreDetailSteps(data);
  for (;;) { const { done, value } = steps.next(); if (done) return value; }
}

/** 물가 자리를 예순네 곳 볼 때마다 쉬며 물건을 놓을 자리를 고른다. */
export function* shoreDetailSteps(data) {
  const [west, north, east, south] = data.manifest.bounds;
  const occupied = exclusion([
    ...data.surface.water, ...data.mobility.roads, ...data.mobility.bikePaths,
    ...data.mobility.bridges, ...data.structures.buildings,
  ]);
  const details = [];
  const cells = new Set();
  let looked = 0;
  yield;
  for (const { a: [ax, az], b: [bx, bz], id } of shoreline(data.surface.water, data.manifest.bounds)) {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    for (let step = 2; step < length; step += 5) {
      const seed = hashId(id + ':' + step);
      if (seed % 7 > 3) continue;
      if (++looked % 64 === 0) yield;
      const along = (step + (seed % 23) / 11 - 1) / length;
      const clearance = 1.1 + ((seed >>> 11) % 41) * .08;
      const x = ax + along * dx + dz / length * clearance;
      const z = az + along * dz - dx / length * clearance;
      if (x < west + 7 || x > east - 7 || z < north + 7 || z > south - 7 || occupied(x, z)) continue;
      const cell = Math.round(x / 3) + ',' + Math.round(z / 3);
      if (cells.has(cell)) continue;
      cells.add(cell);
      details.push({ x, z, seed, reed: seed % 5 !== 0 });
    }
  }
  return details;
}
