import { areaIndex, boxOf } from './area-index.js';
import { bridgeRails } from './bridge-details.js';
import { drain } from '../world-real/steps.js';
import { deckRoadSteps } from './deck-roads.js';
import { containsAt, containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

const reach = 24, sunk = .04, tuck = 1.6, shoulder = 7;
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

// 가장 가까운 변까지의 거리 제곱과 그 두 성분. 변마다 거리를 구하지 않고 제곱끼리 견준 뒤 마지막에 한 번 구한다.
let least, leastX, leastZ;
function nearRing(ring, x, z) {
  for (let index = 1; index < ring.length; index++) {
    const from = ring[index - 1], to = ring[index], ax = from[0], az = from[1], dx = to[0] - ax, dz = to[1] - az, length = dx * dx + dz * dz;
    const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0, offX = x - ax - part * dx, offZ = z - az - part * dz, away = offX * offX + offZ * offZ;
    if (away < least) { least = away; leastX = offX; leastZ = offZ; }
  }
}

// 전투 중 매 프레임 수백 번 부른다. 부를 때마다 외곽선 목록을 만들지 않는다.
export function edgeDistance(shape, x, z) {
  least = leastX = leastZ = Infinity;
  nearRing(shape.ring, x, z);
  for (let i = 0; i < shape.holes.length; i++) nearRing(shape.holes[i], x, z);
  return Math.hypot(leastX, leastZ);
}

/** 상판의 자료 번호. 국토지리정보원 교량 면은 `id`에만 있다. */
export const deckKey = deck => deck.sourceId ?? deck.id;

/** 서울 조각의 다리를 미리 구운 목록대로 정리한다: 겹쳐 적혔거나 땅에 묻힌 상판을 빼고, 높이를 맞추고, 올린 다리에 이어진 고가를 함께 올리고, 차도에 선 교각을 옮기고, 진입로, 끊긴 상판 사이를 잇는 상판, 고가 끝에 이어진 길의 둑과 올리지 못한 다리 밑으로 낮춘 도로를 단다. 페이지와 작업 스레드가 터널 다음에 함께 부른다. */
export const withBridges = (...args) => drain(bridgeDataSteps(...args));

export function* bridgeDataSteps(data, { drop = [], level = {}, rise, ramps = [], banks = [], dips = [], piers, links, linkPiers, roads } = {}) {
  const settle = decks => decks.filter(deck => !drop.includes(deckKey(deck))).map(deck => level[deckKey(deck)] === undefined ? deck : { ...deck, deckY: level[deckKey(deck)] });
  data.mobility.bridges = settle(data.mobility.bridges);
  if (data.edge?.bridges) data.edge.bridges = settle(data.edge.bridges);
  if (rise) data.viaducts = { ...data.viaducts, strips: data.viaducts.strips.map((strip, index) => rise[index] ? { ...strip, p: strip.p.map((row, at) => row.with(4, row[4] + rise[index][at])) } : strip) };
  if (piers && data.viaducts) data.viaducts = { ...data.viaducts, piers: data.viaducts.piers.flatMap((row, index) => { const fix = piers[index]; if (fix === 0) return []; if (!fix) return [row]; const [x, z, top, turn, cap, single] = fix; return [[x, z, top, turn, row[4], cap, single]]; }) };
  // 끊긴 상판 사이를 잇는 상판은 고가 목록의 뒤에 붙인다. 앞의 차례 번호를 쓰는 기록은 그대로다.
  if (links) data.viaducts = { v: 1, hide: [], piers: [], footbridges: [], ...data.viaducts, strips: [...data.viaducts?.strips ?? [], ...links] };
  // 고가 선로의 교각은 목록의 맨 뒤에 있어야 한다(withRailDecks). 이음의 교각은 그 앞에 넣는다.
  if (linkPiers) { const { piers: own, railPiers = 0 } = data.viaducts, rail = own.length - railPiers; data.viaducts = { ...data.viaducts, piers: [...own.slice(0, rail), ...linkPiers, ...own.slice(rail)] }; }
  data.ramps = ramps;
  data.dips = dips;
  data.banks = banks;
  return roads ? yield* deckRoadSteps(data, roads) : data;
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

const none = [], cell = 32;
/** 점 하나가 볼 진입로만 준다. 순서는 목록과 같아 섞은 값이 바뀌지 않는다. 땅의 점마다 부르므로 32m 칸에 미리 나눠 담는다. */
function rampsNear(ramps) {
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  for (const { box } of ramps) { west = Math.min(west, box[0]); north = Math.min(north, box[1]); east = Math.max(east, box[2]); south = Math.max(south, box[3]); }
  const wide = Math.floor((east - west) / cell) + 1, cells = [];
  for (const ramp of ramps) {
    const [a, b, c, d] = ramp.box, last = Math.floor((c - west) / cell);
    for (let row = Math.floor((b - north) / cell); row <= Math.floor((d - north) / cell); row++) {
      for (let column = Math.floor((a - west) / cell); column <= last; column++) (cells[row * wide + column] ??= []).push(ramp);
    }
  }
  return (x, z) => x < west || x > east || z < north || z > south ? none : cells[Math.floor((z - north) / cell) * wide + Math.floor((x - west) / cell)] ?? none;
}

/** 진입로가 겹치는 자리는 가까운 정도로 섞는다. `sink`이면 땅을 낮추기만 한다. 전투 중 매 프레임 부르므로 배열을 만들지 않는다. */
function overRamps(ramps, x, z, height, sink = false) {
  let sum = 0, total = 0, most = 0;
  for (const { half, path, box, most: reach, slant } of ramps) {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
    let nearest = Infinity, bound = Infinity, level = 0;
    for (let i = 3; i < path.length; i += 3) {
      const ax = path[i - 3], az = path[i - 2], dx = path[i] - ax, dz = path[i + 1] - az, length = dx * dx + dz * dz;
      const part = length ? ((x - ax) * dx + (z - az) * dz) / length : 0, t = part < 0 ? 0 : part > 1 ? 1 : part;
      // 진입로의 두 끝 너머로는 번지지 않는다.
      if ((i === 3 && part < -.02) || (i === path.length - 3 && part > 1.02)) continue;
      const offX = x - ax - t * dx, offZ = z - az - t * dz;
      // 제곱이 뚜렷이 큰 변은 거리를 구하지 않고 지난다.
      if (offX * offX + offZ * offZ > bound) continue;
      const away = Math.hypot(offX, offZ);
      if (away < nearest) { nearest = away; bound = away * away * (1 + 1e-9); level = path[i - 1] + (path[i + 2] - path[i - 1]) * t; }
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
  const { mobility, street, surface } = data, ramps = bakedRamps(data.ramps), dips = bakedRamps(data.dips, 30, 3.5), banks = bakedRamps(data.banks, .6, 6);
  const decks = mobility.bridges.filter(deck => deck.role === 'official_deck_outline' && deck.widthM >= 8).map(deck => {
    // The edges without a rail meet a street.
    const rails = bridgeRails(deck, surface.water), middle = (a, b) => [a[0] + b[0], a[1] + b[1]].map(value => value.toFixed(1)).join();
    const sides = new Set(rails.map(({ start, end }) => middle(start, end))), ends = deck.ring.slice(1).flatMap((b, index) => sides.has(middle(deck.ring[index], b)) ? [] : [{ ring: [deck.ring[index], b], holes: [] }]);
    // A path that runs on below the deck keeps its level.
    const under = areaIndex([...mobility.bikePaths, ...mobility.roads.filter(roadIsFootpath)].filter(path => path.ring.some(point => containsPoint(deck, point))));
    return { deck, ends, under, box: boxOf(deck, reach) };
  });
  const onStreet = areaIndex(street.roadSurfaces), around = [0, 0, 2.4, 0, -2.4, 0, 0, 2.4, 0, -2.4];
  /** 점과 둘레 네 점 가운데 차도에 든 몫. */
  const streetShare = (x, z, wide) => {
    let on = 0;
    for (let i = 0; i < around.length; i += 2) if (onStreet(x + around[i] * wide, z + around[i + 1] * wide)) on++;
    return on / 5;
  };
  const atEnd = (ends, x, z) => { for (let i = 0; i < ends.length; i++) if (edgeDistance(ends[i], x, z) < tuck) return true; return false; };
  const rampsAt = rampsNear(ramps), dipsAt = rampsNear(dips), banksAt = rampsNear(banks);
  return {
    boxes: [...decks, ...ramps, ...banks, ...dips].map(({ box }) => box),
    over: ground => (x, z) => {
      let height = ground(x, z);
      for (let i = 0; i < decks.length; i++) {
        const { deck, ends, under: below, box } = decks[i];
        if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
        const distance = edgeDistance(deck, x, z);
        if (distance > reach) continue;
        // Under the deck the bank is kept for a short way, so no gap opens at its end.
        const under = containsAt(deck, x, z);
        if (under && (distance > tuck || !atEnd(ends, x, z))) continue;
        if (below(x, z) && !onStreet(x, z)) continue;
        const share = streetShare(x, z, under ? 1.5 : 1);
        if (!share) continue;
        const weight = under ? 1 : smooth(share * 1.7) * (1 - smooth((distance - 1.5) / (reach - 1.5)));
        // 서울은 도로망에서 이어지는 길만 진입로로 올린다. 상판보다 훨씬 낮은 길은 다리 밑을 지난다.
        const rise = deck.deckY - sunk - height;
        height += rise * weight * (data.ramps ? 1 - smooth(rise - 1.5) : 1);
      }
      if (dips.length) height = overRamps(dipsAt(x, z), x, z, height, true);
      if (ramps.length) height = overRamps(rampsAt(x, z), x, z, height);
      return banks.length ? overRamps(banksAt(x, z), x, z, height) : height;
    },
  };
}
