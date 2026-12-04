import { boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { hashId, isTower } from './spatial.js';
import { coverAt } from './surroundings.js';

const pitch = 10.5;
const planted = new WeakMap();

/** Whether a point lies in the box of any shape, widened by `reach`, or touches the shape itself within `touch`. */
function within(shapes, reach, touch) {
  const near = boxIndex(shapes.map(shape => [...boxOf(shape, reach), shape]));
  const around = touch === undefined ? undefined : [[0, 0], [touch, 0], [-touch, 0], [0, touch], [0, -touch]];
  return (x, z) => near(x, z).some(([west, north, east, south, shape]) => x > west && x < east && z > north && z < south
    && (!around || around.some(([dx, dz]) => containsPoint(shape, [x + dx, z + dz]))));
}

/** Trees stand where the satellite land cover records them, clear of buildings, streets and the river. Places stay in view. */
export function woodland(data) {
  if (planted.has(data)) return planted.get(data);
  const { cover, buildings: distant } = data.elevation.surroundings;
  const { origin: [west, north], pitch: cell, cols, rows } = cover, covered = coverAt(cover);
  const built = within(data.structures.buildings, 20);
  const paved = within([...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces, ...data.street.parkingLots], 6, 5);
  const river = data.elevation.surroundings.water.map(([ring, ...holes]) => ({ ring, holes }));
  const wet = within([...data.surface.water, ...data.surface.riverZone, ...river], 9, 8);
  const field = within(data.surface.green.filter(shape => shape.role === 'pitch'), 5);
  const block = boxIndex(distant.map(([x, z, length, width]) => [x - length / 2 - 6, z - Math.max(length, width) / 2 - 6, x + length / 2 + 6, z + Math.max(length, width) / 2 + 6]));
  const rampart = boxIndex(data.street.fences.filter(row => row.role === 'city_wall').flatMap(({ path }) => path.slice(1).map(([bx, bz], index) => {
    const [ax, az] = path[index];
    return [Math.min(ax, bx) - 6, Math.min(az, bz) - 6, Math.max(ax, bx) + 6, Math.max(az, bz) + 6];
  })));
  const estate = within(data.structures.buildings.filter(isTower), 24), walls = within(data.structures.buildings, 8, 5.2);
  const places = data.places.landmarks.filter(place => place.point && !place.live);
  const trees = [];
  for (let z = north + pitch; z < north + (rows - 1) * cell - pitch; z += pitch) {
    for (let x = west + pitch; x < west + (cols - 1) * cell - pitch; x += pitch) {
      const seed = hashId('wood:' + Math.round(x) + ':' + Math.round(z));
      const px = x + (seed % 100 / 100 - .5) * 8, pz = z + ((seed >>> 8) % 100 / 100 - .5) * 8;
      const chance = (seed >>> 16) % 100;
      const kind = covered(px, pz);
      const planted = chance < 46 && kind !== '0' && estate(px, pz) && !walls(px, pz);
      if (kind !== '0' && (kind !== '1' && kind !== '2' || chance > 5) && !planted) continue;
      if (!planted && built(px, pz) || wet(px, pz) || field(px, pz) || paved(px, pz)) continue;
      if ([...block(px, pz), ...rampart(px, pz)].some(([west, north, east, south]) => px > west && px < east && pz > north && pz < south)) continue;
      const gap = Math.min(...places.map(({ point }) => Math.hypot(px - point[0], pz - point[1])));
      const density = 92;
      if (gap < 22 || chance > (gap < 75 ? density * .3 : density)) continue;
      trees.push({ x: px, z: pz, seed });
    }
  }
  planted.set(data, trees);
  return trees;
}
