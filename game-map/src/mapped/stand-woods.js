// 정본: [숲의 수종](../../../design/TERRAIN-DATA-CANON.md#숲의-수종)
// The woods of Seoul's biotope map as shapes (vegetation.stands). The woodland grid plants them; this file gives a stand its letter,
// the second storey its record names, and a tree to a stand too small for the 7 m grid.
import { containsPoint } from './polygon-coverage.js';
import { hashId } from './spatial.js';
import { treeSpecies } from './tree-species.js';

/** The letter the forest grid uses for a biotope code: H1..H12 are A..L, E1..E9 are 1..9 (tools/geography/forest_types.py). */
export function standLetter(code = '') {
  const number = Number(code.slice(1));
  if (code[0] === 'H' && number >= 1 && number <= 12) return String.fromCharCode(64 + number);
  return code[0] === 'E' && number >= 1 && number <= 9 ? String(number) : undefined;
}
export const letterless = letter => !letter || letter === '.';

// Trees of the second storey stand under the crowns, on their own grid of 14 m.
const lowerPitch = 14;

/** The trees the stands add to `trees`: young trees under the crowns where the record counts three storeys (층위구조 3), and one tree for a stand that has none. */
export function standTrees(stands, trees, { clear, letterAt }) {
  const added = [], seen = new Set();
  const kind = (stand, x, z, seed) => treeSpecies(letterless(letterAt(x, z)) ? standLetter(stand.role) : letterAt(x, z), seed, true);
  for (const stand of stands) {
    const xs = stand.ring.map(([x]) => x), zs = stand.ring.map(([, z]) => z), [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    if (Number(stand.structure) >= 3) for (let x = Math.ceil(west / lowerPitch) * lowerPitch; x < east; x += lowerPitch) for (let z = Math.ceil(north / lowerPitch) * lowerPitch; z < south; z += lowerPitch) {
      const key = x + ':' + z, seed = hashId('lower:' + key), px = x + 3.5 + seed % 40 / 10 - 2, pz = z + 3.5 + (seed >>> 8) % 40 / 10 - 2;
      if (seen.has(key) || !containsPoint(stand, [px, pz]) || !clear(px, pz)) continue;
      seen.add(key);
      added.push({ x: px, z: pz, seed, species: kind(stand, px, pz, seed), low: .42 + seed % 20 / 100 });
    }
    const inside = ({ x, z }) => x >= west && x <= east && z >= north && z <= south && containsPoint(stand, [x, z]);
    if (trees.some(inside) || added.some(inside)) continue;
    // Its own point first, then every 3 m of it. A stand with no clear place lies under buildings, streets or water.
    const seed = hashId('stand:' + stand.id), spots = [stand.point];
    for (let x = west + 1.5; x < east; x += 3) for (let z = north + 1.5; z < south; z += 3) if (containsPoint(stand, [x, z])) spots.push([x, z]);
    const spot = spots.find(([x, z]) => clear(x, z));
    if (spot) added.push({ x: spot[0], z: spot[1], seed, species: kind(stand, ...spot, seed), low: .8 });
  }
  return added;
}
