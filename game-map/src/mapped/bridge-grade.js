import { areaIndex, boxOf } from './area-index.js';
import { bridgeRails } from './bridge-details.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

const reach = 24, sunk = .04, tuck = 1.6, shoulder = 7;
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

/** 상판의 자료 번호. 국토지리정보원 교량 면은 `id`에만 있다. */
export const deckKey = deck => deck.sourceId ?? deck.id;

/** 서울 조각의 다리를 미리 구운 목록대로 정리한다: 겹쳐 적혔거나 땅에 묻힌 상판을 빼고, 높이를 맞추고, 올린 다리에 이어진 고가를 함께 올리고, 진입로와 올리지 못한 다리 밑으로 낮춘 도로를 단다. 페이지와 작업 스레드가 터널 다음에 함께 부른다. */
export function withBridges(data, { drop = [], level = {}, rise, ramps = [], dips = [] } = {}) {
  const settle = decks => decks.filter(deck => !drop.includes(deckKey(deck))).map(deck => level[deckKey(deck)] === undefined ? deck : { ...deck, deckY: level[deckKey(deck)] });
  data.mobility.bridges = settle(data.mobility.bridges);
  if (data.edge?.bridges) data.edge.bridges = settle(data.edge.bridges);
  if (rise) data.viaducts = { ...data.viaducts, strips: data.viaducts.strips.map((strip, index) => rise[index] ? { ...strip, p: strip.p.map((row, at) => row.with(4, row[4] + rise[index][at])) } : strip) };
  data.ramps = ramps;
  data.dips = dips;
  return data;
}

/** 미리 구운 진입로(tools/geography/bridge-decks.mjs): `[반폭, x, z, 높이, …]`(cm). 거리 자료가 없는 도로와 좁은 다리도 상판 높이로 잇는다. */
function bakedRamps(rows = [], most = shoulder, slant = 1.3) {
  return rows.map(([wide, ...rest]) => {
    const path = [];
    for (let i = 0; i < rest.length; i += 3) path.push(rest[i] / 100, rest[i + 1] / 100, rest[i + 2] / 100);
    const xs = path.filter((_, i) => i % 3 === 0), zs = path.filter((_, i) => i % 3 === 1), half = wide / 100, far = half + most;
    return { half, path, most, slant, box: [Math.min(...xs) - far, Math.min(...zs) - far, Math.max(...xs) + far, Math.max(...zs) + far] };
  });
}

/** 진입로가 겹치는 자리는 가까운 정도로 섞는다. `sink`이면 땅을 낮추기만 한다. 전투 중 매 프레임 부르므로 배열을 만들지 않는다. */
function overRamps(ramps, x, z, height, sink = false) {
  let sum = 0, total = 0, most = 0;
  for (const { half, path, box, most: reach, slant } of ramps) {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
    let nearest = Infinity, level = 0;
    for (let i = 3; i < path.length; i += 3) {
      const ax = path[i - 3], az = path[i - 2], dx = path[i] - ax, dz = path[i + 1] - az, length = dx * dx + dz * dz;
      const part = length ? ((x - ax) * dx + (z - az) * dz) / length : 0, t = part < 0 ? 0 : part > 1 ? 1 : part;
      // 진입로의 두 끝 너머로는 번지지 않는다.
      if ((i === 3 && part < -.02) || (i === path.length - 3 && part > 1.02)) continue;
      const away = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (away < nearest) { nearest = away; level = path[i - 1] + (path[i + 2] - path[i - 1]) * t; }
    }
    if (sink && level > height) level = height;
    const slope = Math.min(reach, 1.5 + Math.abs(level - height) * slant), weight = 1 - smooth((nearest - half) / slope);
    if (!(weight > 0)) continue;
    sum += level * weight; total += weight; most = Math.max(most, weight);
  }
  return total ? height + (sum / total - height) * most : height;
}

/** Every recorded street climbs to the level of the bridge it leads onto. The contours alone let it sink towards the water. */
export function bridgeGrade(data) {
  const { mobility, street, surface } = data, approaches = hannamApproaches(data), ramps = bakedRamps(data.ramps), dips = bakedRamps(data.dips, 30, 3.5);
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
    boxes: [...decks, ...approaches, ...ramps, ...dips].map(({ box }) => box),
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
        // 서울은 도로망에서 이어지는 길만 진입로로 올린다. 상판보다 훨씬 낮은 길은 다리 밑을 지난다.
        const rise = deck.deckY - sunk - height;
        height += rise * weight * (data.ramps ? 1 - smooth(rise - 1.5) : 1);
      }
      for (const approach of approaches) {
        const { x: ax, z: az, ux, uz, rise, past, width, box: [west, north, east, south] } = approach;
        if (x < west || x > east || z < north || z > south) continue;
        const dx = x - ax, dz = z - az, along = dx * ux + dz * uz, across = Math.abs(dx * uz - dz * ux);
        const blend = smooth((along + rise) / rise) * smooth((past - along) / 6) * smooth((width - across) / 2.8);
        height = Math.max(height, height + (approach.height - height) * blend);
      }
      if (dips.length) height = overRamps(dips, x, z, height, true);
      return ramps.length ? overRamps(ramps, x, z, height) : height;
    },
  };
}
