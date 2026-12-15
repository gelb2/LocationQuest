import { areaIndex } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';

/** Marks bays in the car parks the city records. Cars are dressing and do not stand for real vehicles. */
export function parkingBays(data, gap) {
  const blocked = areaIndex([...data.structures.buildings, ...data.mobility.roads]);
  const bays = [];
  for (const lot of data.street.parkingLots) {
    // 한국의집 전정과 주차장 진입로는 비워 둔다. 인접 주차장은 별도 도형이다.
    if (data.manifest?.namsanTower && lot.id === 'street_objects/osm-parking/766905411:0') continue;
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

/** Cars left along the side of residential lanes, clear of crossings, doors and poles. They are dressing too. */
export function kerbsideCars({ mobility, street, structures }, gap) {
  const blocked = areaIndex([...structures.buildings, ...street.crosswalks, ...street.parkingLots, ...street.roadSurfaces.filter(shape => shape.role === 'sidewalk')]);
  const posts = [...street.signals, ...street.lamps, ...street.fences.filter(row => row.role === 'fence')].map(row => row.point), cars = [];
  for (const road of mobility.roads) {
    if (!['living_street', 'residential'].includes(road.role)) continue;
    for (const { path, widthM } of road.middles ?? []) {
      if (widthM < 4.9 || widthM > 8.4) continue;
      path.slice(1).forEach(([bx, bz], index) => {
        const [ax, az] = path[index], length = Math.hypot(bx - ax, bz - az), [dx, dz] = [(bx - ax) / length, (bz - az) / length], side = Math.round(ax + az) % 2 ? 1 : -1;
        for (let at = 4; at + 4 < length; at += 6.2) {
          const reach = side * (widthM / 2 - 1.12), x = ax + dx * at - dz * reach, z = az + dz * at + dx * reach, seed = Math.abs(Math.round(x * 11 + z * 5));
          if (seed % 7 >= gap || posts.some(([px, pz]) => Math.abs(px - x) < 3 && Math.abs(pz - z) < 3)) continue;
          if (![[0, 0], [2.4, .9], [-2.4, .9], [2.4, -.9], [-2.4, -.9]].some(([u, v]) => blocked(x + dx * u - dz * v, z + dz * u + dx * v))) cars.push({ point: [x, z], axis: [-dz, dx], seed });
        }
      });
    }
  }
  return cars;
}
