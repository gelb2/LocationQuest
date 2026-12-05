import { areaIndex } from './area-index.js';
import { bridgeSites } from './bridge-sites.js';
import { groundSampler } from './spatial.js';

const wall = 2.1, bank = .7, opening = 3, reach = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]];

/** The river lies level. A brook runs down with the land: low between grass banks in a river zone, and a wall's height below the street elsewhere.
 * Below a photographed bridge it runs deeper, so the opening shows. The contours do not record its bed. */
export function waterLevel(data) {
  const { elevation, surface } = data, ground = groundSampler(elevation), zone = areaIndex(surface.riverZone ?? []), sites = bridgeSites(data).map(({ deck }) => [...deck.point, deck.deckY - opening]);
  return (x, z) => {
    let level = Math.min(...reach.map(([dx, dz]) => ground(x + dx, z + dz))) - (zone(x, z) ? bank : wall);
    for (const [px, pz, below] of sites) {
      const away = Math.hypot(px - x, pz - z);
      if (away < 90 && level > below) level += (below - level) * (1 - Math.max(0, away - 35) / 55);
    }
    return Math.max(elevation.waterY, level);
  };
}

/** Whether masonry holds both sides of a brook, as it does beside a photographed bridge. */
export const embanked = data => (x, z) => bridgeSites(data).some(({ deck: { point } }) => Math.hypot(point[0] - x, point[1] - z) < 60);

export const isBrook = water => water.role === 'stream';
