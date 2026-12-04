import { areaIndex } from './area-index.js';
import { groundSampler } from './spatial.js';

const wall = 2.1, bank = .7, reach = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]];

/** The river lies level. A brook runs down with the land: low between grass banks in a river zone, and a wall's height below the street elsewhere. */
export function waterLevel({ elevation, surface }) {
  const ground = groundSampler(elevation), zone = areaIndex(surface.riverZone ?? []);
  return (x, z) => Math.max(elevation.waterY, Math.min(...reach.map(([dx, dz]) => ground(x + dx, z + dz))) - (zone(x, z) ? bank : wall));
}

export const isBrook = water => water.role === 'stream';
