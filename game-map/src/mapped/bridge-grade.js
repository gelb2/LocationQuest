import { areaIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';

const reach = 24, below = .04, tuck = 1.6;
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
export function bridgeGrade({ mobility, street }) {
  const decks = mobility.bridges.filter(deck => deck.role === 'official_deck_outline' && deck.widthM >= 8).map(deck => ({ deck, box: boxOf(deck, reach) }));
  const onStreet = areaIndex(street.roadSurfaces), around = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]];
  return {
    boxes: decks.map(({ box }) => box),
    over: ground => (x, z) => {
      let height = ground(x, z);
      for (const { deck, box: [west, north, east, south] } of decks) {
        if (x < west || x > east || z < north || z > south) continue;
        const distance = edgeDistance(deck, x, z);
        if (distance > reach) continue;
        // Under the deck the bank is kept for a short way, so no gap opens at its end.
        const under = containsPoint(deck, [x, z]);
        if (under && distance > tuck) continue;
        const share = around.filter(([dx, dz]) => onStreet(x + dx * (under ? 1.5 : 1), z + dz * (under ? 1.5 : 1))).length / around.length;
        if (!share) continue;
        const weight = under ? 1 : smooth(share * 1.7) * (1 - smooth((distance - 1.5) / (reach - 1.5)));
        height += (deck.deckY - below - height) * weight;
      }
      return height;
    },
  };
}
