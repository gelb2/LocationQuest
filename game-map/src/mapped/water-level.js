import { groundSampler } from './spatial.js';

const wall = 1.5, reach = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]];

/** The river lies level. A brook runs down with the land, a wall's height below its lower bank. */
export function waterLevel({ elevation }) {
  const ground = groundSampler(elevation);
  return (x, z) => Math.max(elevation.waterY, Math.min(...reach.map(([dx, dz]) => ground(x + dx, z + dz))) - wall);
}

export const isBrook = water => water.role === 'stream';
