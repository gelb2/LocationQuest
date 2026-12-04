import { containsPoint } from './polygon-coverage.js';

/** Marks bays in the car parks the city records. Cars are dressing and do not stand for real vehicles. */
export function parkingBays(data, gap) {
  const boxes = [...data.structures.buildings, ...data.mobility.roads].map(shape => {
    const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
    return { shape, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  });
  const blocked = (x, z) => boxes.some(({ shape, west, east, north, south }) =>
    x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]));
  const bays = [];
  for (const lot of data.street.parkingLots) {
    if (!lot.axis) continue;
    const [ax, az] = lot.axis, at = (u, v) => [lot.center[0] + ax * u - az * v, lot.center[1] + az * u + ax * v];
    const rows = Math.max(1, Math.floor((lot.widthM + 5.5) / 10.6)), count = Math.floor((lot.lengthM - .6) / 2.6);
    for (let row = 0; row < rows; row++) for (let bay = 0; bay < count; bay++) {
      const u = (bay - (count - 1) / 2) * 2.6, v = (row - (rows - 1) / 2) * 10.6, [x, z] = at(u, v);
      const corners = [[1.2, 2.3], [-1.2, 2.3], [1.2, -2.3], [-1.2, -2.3]].map(([du, dv]) => at(u + du, v + dv));
      if (![[x, z], ...corners].every(point => containsPoint(lot, point) && !blocked(...point))) continue;
      const seed = Math.abs(Math.round(x * 7 + z * 13 + bay * 5));
      bays.push({ point: [x, z], axis: lot.axis, seed, car: seed % gap !== 0 });
    }
  }
  return bays;
}
