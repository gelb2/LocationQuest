import { areaIndex, boxOf } from './area-index.js';
import { bridgeRails } from './bridge-details.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

const reach = 24, sunk = .04, tuck = 1.6;
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

function ringDistance(ring, x, z, nearest) {
  for (let index = 1; index < ring.length; index++) {
    const from = ring[index - 1], ax = from[0], az = from[1], dx = ring[index][0] - ax, dz = ring[index][1] - az, length = dx * dx + dz * dz;
    const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - ax - part * dx, z - az - part * dz));
  }
  return nearest;
}

// 전투 중 매 프레임 수백 번 부른다. 부를 때마다 외곽선 목록을 만들지 않는다.
export function edgeDistance(shape, x, z) {
  let nearest = ringDistance(shape.ring, x, z, Infinity);
  for (let i = 0; i < shape.holes.length; i++) nearest = ringDistance(shape.holes[i], x, z, nearest);
  return nearest;
}

// The two Hannan-daero lanes share the south landing, whose edge copy has the bank height.
const hannamLanes = new Set(['osm/way/524280032', 'osm/way/59054221']);
function hannamApproaches({ mobility }) {
  const deck = mobility.bridges.find(deck => deck.sourceId === 'bridges/614');
  if (!deck) return [];
  const approaches = [];
  for (const road of mobility.roads) {
    if (!hannamLanes.has(road.sourceId)) continue;
    for (const line of road.centerlines ?? []) {
      const first = line[0], last = line.at(-1);
      if (!first || !last) continue;
      const [start, end] = first[1] > last[1] ? [first, last] : [last, first];
      if (containsPoint(deck, start)) continue;
      // The bank tile clips the lanes at its north edge, past the landing.
      const dx = end[0] - start[0], dz = end[1] - start[1], length = Math.hypot(dx, dz);
      if (length < 35 || -dz < length * .6) continue;
      const ux = dx / length, uz = dz / length;
      for (let at = 0; at < Math.min(length, 80); at++) {
        const x = start[0] + at * ux, z = start[1] + at * uz;
        if (!containsPoint(deck, [x, z])) continue;
        const rise = 36, past = 19, width = road.widthM * .5;
        const box = [Math.min(x - ux * rise, x + ux * past) - width, Math.min(z - uz * rise, z + uz * past) - width,
          Math.max(x - ux * rise, x + ux * past) + width, Math.max(z - uz * rise, z + uz * past) + width];
        approaches.push({ x, z, ux, uz, rise, past, width, box, height: 24.06 - sunk });
        break;
      }
    }
  }
  return approaches;
}

/** Every recorded street climbs to the level of the bridge it leads onto. The contours alone let it sink towards the water. */
export function bridgeGrade(data) {
  const { mobility, street, surface } = data, approaches = hannamApproaches(data);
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
    boxes: [...decks, ...approaches].map(({ box }) => box),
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
      for (const approach of approaches) {
        const { x: ax, z: az, ux, uz, rise, past, width, box: [west, north, east, south] } = approach;
        if (x < west || x > east || z < north || z > south) continue;
        const dx = x - ax, dz = z - az, along = dx * ux + dz * uz, across = Math.abs(dx * uz - dz * ux);
        const blend = smooth((along + rise) / rise) * smooth((past - along) / 6) * smooth((width - across) / 2.8);
        height = Math.max(height, height + (approach.height - height) * blend);
      }
      return height;
    },
  };
}
