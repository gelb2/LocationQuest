import { areaIndex, boxOf } from './area-index.js';
import { bridgeRails } from './bridge-details.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

const reach = 24, sunk = .04, tuck = 1.6;
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function edgeDistance(shape, x, z) {
  let nearest = Infinity;
  for (const ring of [shape.ring, ...shape.holes]) for (let index = 1; index < ring.length; index++) {
    const [ax, az] = ring[index - 1], dx = ring[index][0] - ax, dz = ring[index][1] - az, length = dx * dx + dz * dz;
    const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - ax - part * dx, z - az - part * dz));
  }
  return nearest;
}

/** Every recorded street climbs to the level of the bridge it leads onto. The contours alone let it sink towards the water. */
export function bridgeGrade({ mobility, street, surface }) {
  const decks = mobility.bridges.filter(deck => deck.role === 'official_deck_outline' && deck.widthM >= 8).map(deck => {
    // The edges without a rail meet a street.
    const rails = bridgeRails(deck, surface.water), middle = (a, b) => [a[0] + b[0], a[1] + b[1]].map(value => value.toFixed(1)).join();
    const sides = new Set(rails.map(({ start, end }) => middle(start, end))), ends = deck.ring.slice(1).flatMap((b, index) => sides.has(middle(deck.ring[index], b)) ? [] : [{ ring: [deck.ring[index], b], holes: [] }]);
    // A path that runs on below the deck keeps its level.
    const under = areaIndex([...mobility.bikePaths, ...mobility.roads.filter(roadIsFootpath)].filter(path => path.ring.some(point => containsPoint(deck, point))));
    return { deck, ends, under, box: boxOf(deck, reach) };
  });
  const onStreet = areaIndex(street.roadSurfaces), around = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]];
  return {
    boxes: decks.map(({ box }) => box),
    over: ground => (x, z) => {
      let height = ground(x, z);
      for (const { deck, ends, under: below, box: [west, north, east, south] } of decks) {
        if (x < west || x > east || z < north || z > south) continue;
        const distance = edgeDistance(deck, x, z);
        if (distance > reach) continue;
        // Under the deck the bank is kept for a short way, so no gap opens at its end.
        const under = containsPoint(deck, [x, z]);
        if (under && (distance > tuck || !ends.some(end => edgeDistance(end, x, z) < tuck))) continue;
        if (below(x, z) && !onStreet(x, z)) continue;
        const share = around.filter(([dx, dz]) => onStreet(x + dx * (under ? 1.5 : 1), z + dz * (under ? 1.5 : 1))).length / around.length;
        if (!share) continue;
        const weight = under ? 1 : smooth(share * 1.7) * (1 - smooth((distance - 1.5) / (reach - 1.5)));
        height += (deck.deckY - sunk - height) * weight;
      }
      return height;
    },
  };
}
