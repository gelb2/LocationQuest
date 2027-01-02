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

/** 서울 조각의 다리를 미리 구운 목록대로 정리한다: 겹쳐 적혔거나 땅에 묻힌 상판을 빼고, 높이를 맞추고, 올린 다리에 이어진 고가를 함께 올리고, 차도에 선 교각을 옮기고, 진입로, 끊긴 상판 사이를 잇는 상판, 고가 끝에 이어진 길의 둑, 외곽이 기록된 접속교와 올리지 못한 다리 밑으로 낮춘 도로를 단다. 페이지와 작업 스레드가 터널 다음에 함께 부른다. */
export const withBridges = (...args) => drain(bridgeDataSteps(...args));

/** 단면 목록에서 `open`(bridge-decks.mjs: `[쪽, 시작 cm, 끝 cm]`)의 구간을 열린 가장자리(1)로 바꾼다. 구간의 양 끝에는 보간한 단면을 넣어 형상은 그대로다. */
export function openStrip(strip, ranges) {
  const along = [0];
  for (let i = 1; i < strip.p.length; i++) {
    const [a, b] = [strip.p[i - 1], strip.p[i]];
    along.push(along[i - 1] + Math.hypot(b[0] + b[2] - a[0] - a[2], b[1] + b[3] - a[1] - a[3]) / 2);
  }
  // 이미 있는 단면에서 5cm 안이면 그 단면을 쓴다.
  const cuts = [...new Set(ranges.flatMap(([, from, to]) => [from, to]))].filter(s => along.every(at => Math.abs(at - s) > 5)).sort((a, b) => a - b);
  const p = [], at = [];
  strip.p.forEach((row, i) => {
    if (i) for (const s of cuts) if (s > along[i - 1] && s < along[i]) {
      const a = strip.p[i - 1], t = (s - along[i - 1]) / (along[i] - along[i - 1]), keep = shift => (a[5] >> shift & 3) && (row[5] >> shift & 3) ? a[5] >> shift & 3 : 0;
      p.push([...a.slice(0, 5).map((value, k) => Math.round(value + (row[k] - value) * t)), keep(2) << 2 | keep(0)]);
      at.push(s);
    }
    p.push([...row]);
    at.push(along[i]);
  });
  for (const [side, from, to] of ranges) p.forEach((row, i) => {
    const shift = side ? 0 : 2;
    if (at[i] >= from - 5 && at[i] <= to + 5) row[5] = row[5] & ~(3 << shift) | 1 << shift;
  });
  return { ...strip, p };
}

export function* bridgeDataSteps(data, { drop = [], level = {}, rise, open, cut = {}, caps = {}, ramps = [], banks = [], arms = [], dips = [], wells = [], piers, links, linkPiers, roads } = {}) {
  const settle = decks => decks.filter(deck => !drop.includes(deckKey(deck))).map(deck => level[deckKey(deck)] === undefined ? deck : { ...deck, deckY: level[deckKey(deck)] });
  data.mobility.bridges = settle(data.mobility.bridges);
  // 보행 상판의 끝을 물린 외곽과 난간으로 막는 끝 변(cm). 좌표가 조각마다 다르므로 이 조각이 가진 상판에만 적용한다.
  const pairs = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2] / 100, flat[i * 2 + 1] / 100]);
  if (Object.keys(cut).length || Object.keys(caps).length) data.mobility.bridges = data.mobility.bridges.map(deck => {
    const ring = cut[deckKey(deck)], ends = caps[deckKey(deck)];
    return ring || ends ? { ...deck, ...ring && { ring: pairs(ring) }, ...ends && { caps: ends.map(pairs) } } : deck;
  });
  if (data.edge?.bridges) data.edge.bridges = settle(data.edge.bridges);
  if (rise) data.viaducts = { ...data.viaducts, strips: data.viaducts.strips.map((strip, index) => rise[index] ? { ...strip, p: strip.p.map((row, at) => row.with(4, row[4] + rise[index][at])) } : strip) };
  // `rise`는 단면 수로 짝을 짓는다. 단면을 더하는 `open`은 그 뒤에 적용한다.
  if (open && data.viaducts) data.viaducts = { ...data.viaducts, strips: data.viaducts.strips.map((strip, index) => open[index] ? openStrip(strip, open[index]) : strip) };
  if (piers && data.viaducts) data.viaducts = { ...data.viaducts, piers: data.viaducts.piers.flatMap((row, index) => { const fix = piers[index]; if (fix === 0) return []; if (!fix) return [row]; return [[...fix.slice(0, 4), row[4], ...fix.slice(4)]]; }) };
  // 끊긴 상판 사이를 잇는 상판은 고가 목록의 뒤에 붙인다. 앞의 차례 번호를 쓰는 기록은 그대로다.
  if (links) data.viaducts = { v: 1, hide: [], piers: [], footbridges: [], ...data.viaducts, strips: [...data.viaducts?.strips ?? [], ...links] };
  // 고가 선로의 교각은 목록의 맨 뒤에 있어야 한다(withRailDecks). 이음의 교각은 그 앞에 넣는다.
  if (linkPiers) { const { piers: own, railPiers = 0 } = data.viaducts, rail = own.length - railPiers; data.viaducts = { ...data.viaducts, piers: [...own.slice(0, rail), ...linkPiers, ...own.slice(rail)] }; }
  data.ramps = ramps;
  data.dips = dips;
  data.banks = banks;
  data.arms = arms;
  data.wells = wells;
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

const sharp = Math.cos(Math.PI / 3);

/** 고가 끝에 이어진 땅 위 길의 좁은 둑(`[반폭, x, z, 높이, …]`, cm)을 접속교와 같은 꼴의 옹벽 외곽으로 바꾼다.
 * 비탈 대신 반폭의 선에서 수직으로 선다. 60°보다 크게 꺾인 자리에서는 외곽을 나누고, 두 조각을 반폭만큼 늘여 모서리를 메운다. */
export function bankWalls(rows = []) {
  return rows.flatMap(([wide, ...rest]) => {
    const half = wide / 100, points = [];
    for (let i = 0; i < rest.length; i += 3) {
      const point = [rest[i] / 100, rest[i + 1] / 100, rest[i + 2] / 100], last = points.at(-1);
      if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > .05) points.push(point);
    }
    if (points.length < 2) return [];
    const heading = (a, b) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / long, (b[1] - a[1]) / long]; };
    const pieces = [[points[0]]];
    for (let i = 1; i < points.length; i++) {
      pieces.at(-1).push(points[i]);
      if (i === points.length - 1) break;
      const before = heading(points[i - 1], points[i]), after = heading(points[i], points[i + 1]);
      if (before[0] * after[0] + before[1] * after[1] < sharp) pieces.push([points[i]]);
    }
    const stretch = (from, to, by) => { const [dx, dz] = heading(from, to); return [to[0] + dx * by, to[1] + dz * by, to[2]]; };
    return pieces.map((piece, at) => {
      const path = [...piece];
      if (at) path[0] = stretch(path[1], path[0], half);
      if (at < pieces.length - 1) path[path.length - 1] = stretch(path.at(-2), path.at(-1), half);
      return wall(ribbon(path, half), [path.flat()]);
    });
  });
}

/** 꺾은선 양옆 `half`m의 닫힌 외곽. 꺾인 점은 두 변의 선이 만나는 자리에 놓는다. */
function ribbon(path, half) {
  const normals = path.slice(1).map((b, i) => { const a = path[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(a[1] - b[1]) / long, (b[0] - a[0]) / long]; });
  const side = sign => path.map(([x, z], i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(normals.length - 1, i)], reach = sign * half / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x + (a[0] + b[0]) * reach, z + (a[1] + b[1]) * reach];
  });
  const left = side(1);
  return [...left, ...side(-1).reverse(), left[0]];
}

/** 외곽 안의 바닥이 길의 높이인 옹벽 한 곳. */
function wall(ring, paths) {
  const shape = { ring, holes: [] }, level = (x, z) => armLevel(paths, x, z);
  return { ...shape, box: boxOf(shape), level, holds: (x, z) => containsAt(shape, x, z), over: (x, z, height) => containsAt(shape, x, z) ? Math.max(height, level(x, z) ?? height) : height };
}

/** 둑의 바닥. 둑 외곽 안에서는 길 높이(겹치면 높은 쪽)이고, 땅이 더 높은 자리는 깎는다. */
function overBanks(walls, x, z, height) {
  let top = -Infinity;
  for (let i = 0; i < walls.length; i++) {
    const { box, holds, level } = walls[i];
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3] || !holds(x, z)) continue;
    const own = level(x, z);
    if (own > top) top = own;
  }
  return top > -Infinity ? top : height;
}

/** 묻힌 상판 밑을 파낸 자리(`[바닥, x, z, …]`, cm). 외곽 안의 땅을 바닥까지 낮추고, 둘레의 옹벽이 안을 향해 선다. */
export function bakedWells(rows = []) {
  return rows.map(([floor, ...outline]) => {
    const ring = [], level = floor / 100;
    for (let i = 0; i < outline.length; i += 2) ring.push([outline[i] / 100, outline[i + 1] / 100]);
    const shape = { ring, holes: [] };
    return { ...shape, box: boxOf(shape), level: () => level, holds: (x, z) => containsAt(shape, x, z), over: (x, z, height) => containsAt(shape, x, z) ? Math.min(height, level) : height };
  });
}

/** 땅이 수직으로 끊기는 자리: 좁은 둑, 접속교, 상판 밑을 판 자리. */
export const groundWalls = ({ arms, banks, wells }) => [...bankWalls(banks), ...bakedArms(arms), ...bakedWells(wells)];

/** 둑(`banks`), 접속교(`arms`), 판 자리(`wells`)의 옆면인지 묻는 함수. 60cm 안에서 바닥이 25cm 넘게 꺾인 자리에는 경계석도 길바닥 표시도 놓지 않는다. 그런 옆면이 없는 조각에는 함수가 없다. */
export function brinks(data, ground) {
  const boxes = groundWalls(data).map(({ box: [west, north, east, south] }) => [west - 1, north - 1, east + 1, south + 1]), by = .3, drop = .25;
  if (!boxes.length) return undefined;
  return (x, z) => boxes.some(([west, north, east, south]) => x > west && x < east && z > north && z < south)
    && (Math.abs(ground(x + by, z) - ground(x - by, z)) > drop || Math.abs(ground(x, z + by) - ground(x, z - by)) > drop);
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

/** 상판에서 땅으로 내려가는 접속교(tools/geography/bridge-decks.mjs): `[[외곽 x, z, …], [길 x, z, 높이, …], …]`(cm). 외곽 안의 바닥은 가까운 길의 높이다.
 * 외곽에서 바닥이 원래 땅까지 곧게 떨어지고(terrain-mesh.js의 `rims`), 그 면은 옹벽이 막는다(bridge-supports.js). */
export function bakedArms(rows = []) {
  return rows.map(([outline, ...lines]) => {
    const ring = [], paths = lines.map(line => line.map(value => value / 100));
    for (let i = 0; i < outline.length; i += 2) ring.push([outline[i] / 100, outline[i + 1] / 100]);
    return wall(ring, paths);
  });
}

/** 길마다 가장 가까운 점의 높이를 가까운 만큼 섞는다. 모든 길의 끝을 지난 자리는 땅에 닿은 곳이라 높이가 없다. */
function armLevel(paths, x, z) {
  let sum = 0, total = 0, open = false;
  for (const path of paths) {
    let bound = Infinity, level = 0, past = false;
    for (let i = 3; i < path.length; i += 3) {
      const ax = path[i - 3], az = path[i - 2], dx = path[i] - ax, dz = path[i + 1] - az, part = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
      const t = Math.max(0, Math.min(1, part)), offX = x - ax - t * dx, offZ = z - az - t * dz, away = offX * offX + offZ * offZ;
      if (away < bound) { bound = away; level = path[i - 1] + (path[i + 2] - path[i - 1]) * t; past = i === path.length - 3 && part > 1; }
    }
    const near = 1 / (bound + .25);
    sum += level * near; total += near; open ||= !past;
  }
  return open ? sum / total : undefined;
}

/** Every recorded street climbs to the level of the bridge it leads onto. The contours alone let it sink towards the water. */
export function bridgeGrade(data) {
  const { mobility, street, surface } = data, ramps = bakedRamps(data.ramps), dips = bakedRamps(data.dips, 30, 3.5), banks = bankWalls(data.banks), arms = bakedArms(data.arms), wells = bakedWells(data.wells);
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
    walls: [...banks, ...arms, ...wells],
    boxes: [...decks, ...ramps, ...banks, ...dips, ...arms, ...wells].map(({ box }) => box),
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
      if (banks.length) height = overBanks(banksAt(x, z), x, z, height);
      for (let i = 0; i < arms.length; i++) { const { box, over } = arms[i]; if (x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]) height = over(x, z, height); }
      for (let i = 0; i < wells.length; i++) { const { box, over } = wells[i]; if (x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]) height = over(x, z, height); }
      return height;
    },
  };
}
