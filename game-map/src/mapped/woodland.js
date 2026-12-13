import { boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { hashId, isTower } from './spatial.js';
import { coverAt } from './land-cover.js';
import { opensWithRegion } from './region-box.js';

const pitch = 10.5;
const planted = new WeakMap();

/** Whether a point lies in the box of any shape, widened by `reach`, or touches the shape itself within `touch`. */
function within(shapes, reach, touch) {
  const near = boxIndex(shapes.map(shape => [...boxOf(shape, reach), shape]));
  const around = touch === undefined ? undefined : [[0, 0], [touch, 0], [-touch, 0], [0, touch], [0, -touch]];
  return (x, z) => near(x, z).some(([west, north, east, south, shape]) => x > west && x < east && z > north && z < south
    && (!around || around.some(([dx, dz]) => containsPoint(shape, [x + dx, z + dz]))));
}

/** Takes the woodland a worker worked out for `data`, so the page does not work it out again. */
export function knownWoodland(data, trees) {
  if (!planted.has(data)) planted.set(data, trees);
}

/** Trees stand where the satellite land cover records them, clear of buildings, streets and the river. Places stay in view. */
export function woodland(data) {
  if (planted.has(data)) return planted.get(data);
  const { cover } = data.elevation;
  const { origin: [west, north], pitch: cell, cols, rows } = cover, covered = coverAt(cover);
  const built = within(data.structures.buildings, 20);
  const paved = within([...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces, ...data.street.parkingLots], 6, 5);
  const wet = within([...data.surface.water, ...data.surface.riverZone], 9, 8);
  const field = within(data.surface.green.filter(shape => shape.role === 'pitch'), 5);
  const rampart = boxIndex(data.street.fences.filter(row => row.role === 'city_wall').flatMap(({ path }) => path.slice(1).map(([bx, bz], index) => {
    const [ax, az] = path[index];
    return [Math.min(ax, bx) - 6, Math.min(az, bz) - 6, Math.max(ax, bx) + 6, Math.max(az, bz) + 6];
  })));
  const estate = within(data.structures.buildings.filter(isTower), 24), walls = within(data.structures.buildings, 8, 5.2);
  // OpenStreetMap woods and forests (봉은사 숲 w338324434) are planted whatever the satellite cover says, up to the walls of the halls in them.
  const forest = within(data.surface.green.filter(shape => shape.role === 'wood' || shape.role === 'forest'), 0, 0);
  const places = data.places.landmarks.filter(place => place.point && !place.live);
  // Before its surroundings arrive a region plants only what opens with it. With them, only the surroundings.
  // A tile plants on the city grid and only on its own square, so neighbours meet without a seam.
  const { anchor, bounds } = data.manifest, [ax, az] = anchor ?? [0, 0];
  const opens = anchor ? (x, z) => x >= bounds[0] && x < bounds[2] && z >= bounds[1] && z < bounds[3] : opensWithRegion(data), early = anchor ? true : !data.complete;
  const first = (edge, shift) => anchor ? Math.ceil((edge + pitch + shift) / pitch) * pitch - shift : edge + pitch;
  const trees = [];
  for (let z = first(north, az); z < north + (rows - 1) * cell - pitch; z += pitch) {
    for (let x = first(west, ax); x < west + (cols - 1) * cell - pitch; x += pitch) {
      const seed = hashId('wood:' + Math.round(x + ax) + ':' + Math.round(z + az));
      const px = x + (seed % 100 / 100 - .5) * 8, pz = z + ((seed >>> 8) % 100 / 100 - .5) * 8;
      const chance = (seed >>> 16) % 100;
      const kind = covered(px, pz);
      const wood = forest(px, pz) && !walls(px, pz);
      const planted = wood || chance < 46 && kind !== '0' && estate(px, pz) && !walls(px, pz);
      if (kind !== '0' && (kind !== '1' && kind !== '2' || chance > 5) && !planted) continue;
      if (!planted && built(px, pz) || wet(px, pz) || field(px, pz) || paved(px, pz)) continue;
      if (rampart(px, pz).some(([west, north, east, south]) => px > west && px < east && pz > north && pz < south)) continue;
      const gap = Math.min(...places.map(({ point }) => Math.hypot(px - point[0], pz - point[1])));
      const density = 92;
      if (gap < (wood ? 12 : 22) || chance > (gap < 75 && !wood ? density * .3 : density)) continue;
      if (opens(px, pz) === early) trees.push({ x: px, z: pz, seed });
    }
  }
  planted.set(data, trees);
  return trees;
}
