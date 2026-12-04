import { containsPoint } from './polygon-coverage.js';
import { hashId } from './spatial.js';
import { coverAt } from './surroundings.js';

const pitch = 10.5;
const planted = new WeakMap();

const boxed = reach => shape => {
  const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
  return { shape, west: Math.min(...xs) - reach, east: Math.max(...xs) + reach, north: Math.min(...zs) - reach, south: Math.max(...zs) + reach };
};
const near = ({ west, east, north, south }, x, z) => x > west && x < east && z > north && z < south;
const touches = (item, x, z, reach) => near(item, x, z)
  && [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([dx, dz]) => containsPoint(item.shape, [x + dx, z + dz]));

/** Trees stand where the satellite land cover records them, clear of buildings, streets and the river. Places stay in view. */
export function woodland(data) {
  if (planted.has(data)) return planted.get(data);
  const { cover, buildings: distant } = data.elevation.surroundings;
  const { origin: [west, north], pitch: cell, cols, rows } = cover, covered = coverAt(cover);
  const buildings = data.structures.buildings.map(boxed(20));
  const roads = [...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces, ...data.street.parkingLots].map(boxed(6));
  const river = data.elevation.surroundings.water.map(([ring, ...holes]) => ({ ring, holes }));
  const wet = [...data.surface.water, ...data.surface.riverZone, ...river].map(boxed(9));
  const fields = data.surface.green.filter(shape => shape.role === 'pitch').map(boxed(5));
  const places = data.places.landmarks.filter(place => place.point && !place.live);
  const trees = [];
  for (let z = north + pitch; z < north + (rows - 1) * cell - pitch; z += pitch) {
    for (let x = west + pitch; x < west + (cols - 1) * cell - pitch; x += pitch) {
      const seed = hashId('wood:' + Math.round(x) + ':' + Math.round(z));
      const px = x + (seed % 100 / 100 - .5) * 8, pz = z + ((seed >>> 8) % 100 / 100 - .5) * 8;
      const chance = (seed >>> 16) % 100;
      const kind = covered(px, pz);
      if (kind !== '0' && (kind !== '1' && kind !== '2' || chance > 5)) continue;
      if (buildings.some(item => near(item, px, pz))) continue;
      if (wet.some(item => touches(item, px, pz, 8)) || fields.some(item => near(item, px, pz))) continue;
      if (roads.some(item => touches(item, px, pz, 5))) continue;
      if (distant.some(([bx, bz, length, width]) => Math.abs(px - bx) < length / 2 + 6 && Math.abs(pz - bz) < Math.max(length, width) / 2 + 6)) continue;
      const gap = Math.min(...places.map(({ point }) => Math.hypot(px - point[0], pz - point[1])));
      const density = 92;
      if (gap < 22 || chance > (gap < 75 ? density * .3 : density)) continue;
      trees.push({ x: px, z: pz, seed });
    }
  }
  planted.set(data, trees);
  return trees;
}
