import { summitForest, gardenPlot } from './namsan-parks.js';
import { onBallast, railPieces } from './rail-lines.js';
import { recordsOf } from './street-records-of.js';
import { boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { hashId, isTower } from './spatial.js';
import { coverAt } from './land-cover.js';
import { opensWithRegion } from './region-box.js';
import { roadIsFootpath } from './road-roles.js';
import { letterless, standLetter, standTrees } from './stand-woods.js';

// Trees of a wood stand 7 m apart, so their crowns meet as they do on Namsan. Elsewhere as many trees stand on a square metre as at 10.5 m.
const pitch = 7, thin = (pitch / 10.5) ** 2;
const planted = new WeakMap();

/** The six kinds of tree the map draws: their order is the order of the models. */
export const species = ['pine', 'oak', 'acacia', 'cherry', 'ginkgo', 'maple'];
// The share of needleleaved trees under each letter of a tile's forest grid (forest_types.py).
// OpenStreetMap leaf_type: n, b, m. The biotope types H1..H12 (A..L) and E1..E9 (1..9) take the shares OpenStreetMap's tagged woods
// have inside them across Seoul (2026-12-13, OA-21145 2025 and the 2026-12-11 extract, mixed counting half). Without a grid a quarter.
const needles = { n: .85, b: .1, m: .45, A: .38, B: .36, C: .4, D: .31, E: .14, F: .52, G: .45, H: .32, I: .35, J: .5, K: .43, L: .35,
  1: .22, 2: .36, 3: .5, 4: .3, 5: 0, 6: .15, 7: .17, 8: .3, 9: .3 };
// Broadleaved trees of a wood, and the trees of gardens around flats: display estimates (oak and acacia lead Seoul's hills).
const broadleaved = [[1, .52], [2, .24], [3, .1], [5, .14]];
const garden = [[0, .2], [1, .25], [3, .25], [5, .2], [4, .1]];
const pick = (weights, part) => {
  for (const [kind, share] of weights) if ((part -= share) < 0) return kind;
  return weights.at(-1)[0];
};

/** The kind of a tree with `seed` over the forest grid's `letter`. `wood` for trees of a wood, else a garden's. */
export function treeSpecies(letter, seed, wood) {
  const part = (seed >>> 20) % 1000 / 1000, other = (seed >>> 10) % 1000 / 1000;
  if (!wood) return pick(garden, part);
  return part < (needles[letter] ?? .25) ? 0 : pick(broadleaved, other);
}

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
  // Paths through a wood stay open under the sky, as wide as a crown reaches over them, so the trail shows from above.
  const trail = within(data.mobility.roads.filter(roadIsFootpath), 9, 8);
  const field = within(data.surface.green.filter(shape => shape.role === 'pitch'), 5);
  const park = data.surface.green.filter(summitForest);
  const rails = railPieces(recordsOf(data)), track = rails.pieces.length ? onBallast(rails, 4) : () => false;
  const groves = data.surface.green.filter(shape => ['pine', 'ginkgo'].includes(gardenPlot(shape)));
  const namsan = park.length && within(park, 0, 0);
  const rampart = boxIndex(data.street.fences.filter(row => row.role === 'city_wall').flatMap(({ path }) => path.slice(1).map(([bx, bz], index) => {
    const [ax, az] = path[index];
    return [Math.min(ax, bx) - 6, Math.min(az, bz) - 6, Math.max(ax, bx) + 6, Math.max(az, bz) + 6, ax, az, bx - ax, bz - az];
  })));
  const estate = within(data.structures.buildings.filter(isTower), 24), walls = within(data.structures.buildings, 8, 5.2);
  // OpenStreetMap woods and forests (봉은사 숲 w338324434) are planted whatever the satellite cover says, up to the walls of the halls in them.
  const forest = within(data.surface.green.filter(shape => shape.role === 'wood' || shape.role === 'forest'), 0, 0);
  // The stands of the city's biotope map (vegetation.stands) are woods too, where the satellite cover shows grass or paving.
  const stands = data.vegetation?.stands ?? [], standsNear = boxIndex(stands.map(shape => [...boxOf(shape), shape]));
  const standAt = (x, z) => standsNear(x, z).find(([west, north, east, south, shape]) => x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]))?.[4];
  const kindOfWood = data.vegetation?.forest ? coverAt(data.vegetation.forest) : () => undefined;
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
      const px = x + (seed % 100 / 100 - .5) * 5.4, pz = z + ((seed >>> 8) % 100 / 100 - .5) * 5.4;
      const chance = (seed >>> 16) % 100;
      const kind = covered(px, pz);
      const stand = stands.length ? standAt(px, pz) : undefined, wood = (stand || forest(px, pz)) && !walls(px, pz);
      const planted = wood || chance < 46 * thin && kind !== '0' && estate(px, pz) && !walls(px, pz);
      if (kind !== '0' && (kind !== '1' && kind !== '2' || chance > 5 * thin) && !planted) continue;
      if (!planted && built(px, pz) || wet(px, pz) || track(px, pz) || field(px, pz) || paved(px, pz) || trail(px, pz)) continue;
      const inPark = wood && namsan && namsan(px, pz);
      if (rampart(px, pz).some(([west, north, east, south, x, z, dx, dz]) => {
        if (px <= west || px >= east || pz <= north || pz >= south) return false;
        if (!inPark) return true;
        // The bounding box of a diagonal stretch of the Namsan wall also covers wooded hillside.
        const t = Math.min(1, Math.max(0, ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1)));
        return (px - x - t * dx) ** 2 + (pz - z - t * dz) ** 2 < 36;
      })) continue;
      const gap = Math.min(...places.map(({ point }) => Math.hypot(px - point[0], pz - point[1])));
      const density = 92;
      if (gap < (wood ? 12 : 22) || chance > (gap < 75 && !wood ? density * .3 * thin : density)) continue;
      if (opens(px, pz) === early) {
        const grove = groves.length && groves.find(area => containsPoint(area, [px, pz]));
        const species = grove ? (gardenPlot(grove) === 'pine' ? 0 : 4)
          : treeSpecies(stand && letterless(kindOfWood(px, pz)) ? standLetter(stand.role) : kindOfWood(px, pz), seed, wood || kind === '0');
        const tree = { x: px, z: pz, seed, species };
        if (inPark && (species === 1 || species === 2)) tree.canopy = pitch;
        trees.push(tree);
      }
    }
  }
  if (early && anchor) trees.push(...standTrees(stands, trees, { clear: (x, z) => !walls(x, z) && !wet(x, z) && !track(x, z) && !paved(x, z) && !field(x, z) && opens(x, z), letterAt: kindOfWood }));
  planted.set(data, trees);
  return trees;
}
