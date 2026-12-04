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

function exclusion(polygons) {
  const regions = polygons.map(({ ring, holes }) => {
    const x = ring.map(point => point[0]), z = ring.map(point => point[1]);
    return { ring, holes, bounds: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] };
  });
  return (x, z) => regions.some(({ bounds: [west, north, east, south], ring, holes }) =>
    x >= west && x <= east && z >= north && z <= south &&
    encloses(ring, x, z) && !holes.some(hole => encloses(hole, x, z))
  );
}

export function shoreDetails(data) {
  const [west, north, east, south] = data.manifest.bounds;
  const occupied = exclusion([
    ...data.surface.water, ...data.mobility.roads, ...data.mobility.bikePaths,
    ...data.mobility.bridges, ...data.structures.buildings,
  ]);
  const details = [];
  const cells = new Set();
  for (const { a: [ax, az], b: [bx, bz], id } of shoreline(data.surface.water, data.manifest.bounds)) {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    for (let step = 2; step < length; step += 5) {
      const seed = hashId(id + ':' + step);
      if (seed % 7 > 3) continue;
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
