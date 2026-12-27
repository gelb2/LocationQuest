// 정본: [계단·사면·터널 입구](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
import inner from '../world-real/tunnel-inner.json' with { type: 'json' };
import joined from '../world-real/tunnel-joined.json' with { type: 'json' };
import { boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { coversRoad, recordsOf } from './street-records-of.js';
import { roadIsFootpath } from './road-roles.js';
import { sections } from './viaducts.js';
import { drain } from '../world-real/steps.js';

export const along = path => path.slice(1).reduce((sum, [x, z], index) => sum + Math.hypot(x - path[index][0], z - path[index][1]), 0);
export const closed = ring => ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring : [...ring, ring[0]];

/** A path cut into `count` equal parts. */
export function evenly(path, count) {
  const total = along(path), out = [path[0]];
  let walked = 0, index = 1;
  for (let part = 1; part < count; part++) {
    const want = total * part / count;
    for (;;) {
      const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (walked + length >= want || index === path.length - 1) { const t = length ? Math.min(1, (want - walked) / length) : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); break; }
      walked += length;
      index++;
    }
  }
  return [...out, path.at(-1)];
}

/** The two long sides of a strip's outline, from one end to the other. Its ends are the pair of sides between which the strip is nowhere wide: the widest of twelve lines across it is the shortest. */
export function tubeSides(outline) {
  const ring = closed(outline).slice(0, -1), count = ring.length, sides = Float64Array.from(ring, (a, index) => { const b = ring[(index + 1) % count]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  // 한 끝 변 `i` 에서 양쪽으로 걸어간 거리. 걸음 `k` 까지의 합이라 두 벽의 길이와 고른 점의 자리를 다시 더하지 않고 읽는다.
  const ahead = new Float64Array(count), behind = new Float64Array(count), p = [0, 0], q = [0, 0];
  let best;
  for (let i = 0; i < count; i++) {
    for (let k = 1; k < count; k++) { ahead[k] = ahead[k - 1] + sides[(i + k) % count]; behind[k] = behind[k - 1] + sides[(i - k + count) % count]; }
    // 왼쪽 벽은 i+1 부터 앞으로 j 까지, 오른쪽 벽은 i 부터 뒤로 j+1 까지다.
    for (let j = i + 1; j < count; j++) {
      const left = j - i - 1, right = count - (j - i) - 1;
      if (left < 1 || right < 1) continue;
      const ends = (sides[i] + sides[j]) * .05;
      let most = Math.max(sides[i], sides[j]);
      // 가운데 점부터 보면 넓게 벌어진 짝을 먼저 버린다.
      for (let step = 0; step < 11 && (!best || most + ends < best.score); step++) {
        const part = 6 + (step % 2 ? (step + 1) / 2 : -step / 2);
        partWay(ring, sides, ahead, i + 1, 1, left, part, p);
        partWay(ring, sides, behind, i, -1, right, part, q);
        most = Math.max(most, Math.hypot(p[0] - q[0], p[1] - q[1]));
      }
      if (!best || most + ends < best.score) best = { score: most + ends, i, j };
    }
  }
  if (!best) return undefined;
  const run = (from, to) => { const path = []; for (let index = from; ; index = (index + 1) % count) { path.push(ring[index]); if (index === to) return path; } };
  return { score: best.score, left: run((best.i + 1) % count, best.j), right: run((best.j + 1) % count, best.i).toReversed() };
}

/** `evenly(벽, 12)[part]` 를 배열 없이 `out` 에 적는다. 벽은 `from` 번째 점부터 `way` 쪽으로 변 `long` 개이고, `walked[k]` 는 변 k 개를 지난 거리다. */
function partWay(ring, sides, walked, from, way, long, part, out) {
  const count = ring.length, want = walked[long] * part / 12;
  let low = 1, high = long;
  while (low < high) { const middle = (low + high) >> 1; if (walked[middle] >= want) high = middle; else low = middle + 1; }
  const at = (from + way * (low - 1) + count) % count, a = ring[at], b = ring[(at + way + count) % count], length = sides[way > 0 ? at : (at - 1 + count) % count];
  const t = length ? Math.min(1, (want - walked[low - 1]) / length) : 0;
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
}

/** 입구에서 안으로 이만큼은 내벽을 짓고 그 자리의 땅을 길 높이로 판다. */
export const mouthDeep = 14;
// 땅은 1.5m 격자로 그린다. 파낸 자리의 비탈이 내벽 안으로 들어오지 않게 한 칸을 더 판다.
export const besideCut = 1.8;
// 앞길을 입구 바닥까지 내리는 경사의 가장 긴 길이와, 그 옆이 원래 땅으로 돌아가는 폭.
const rampMost = 40, rampSide = 4;

const known = new WeakMap();

/** 밖에서 볼 때 앞벽의 앞면이 보이도록 두 벽의 순서를 맞춘다. */
function facing(left, right) {
  const [a, b] = [left[0], right[0]], [p, q] = [left, right].map(path => evenly(path, 8)[1]), inward = [(p[0] + q[0] - a[0] - b[0]) / 2, (p[1] + q[1] - a[1] - b[1]) / 2];
  return (b[0] - a[0]) * inward[1] - (b[1] - a[1]) * inward[0] < 0 ? [left, right] : [right, left];
}

/** 외곽의 끝이 뾰족하거나 비스듬하거나 옆굴로 벌어진 만큼 걷어 내, 보통 폭의 두 벽이 직각으로 마주 보는 첫 자리를 입구로 삼는다. 30m 안에 그런 자리가 없으면 입구를 내지 않는다. */
function squared(left, right, atEnd) {
  const count = Math.max(2, Math.ceil(Math.max(along(left), along(right)) / 2)), [a, b] = [evenly(left, count), evenly(right, count)];
  const middle = widths => widths.toSorted((p, q) => p - q)[(widths.length - 1) >> 1];
  const found = fit(a, b, middle(a.map((p, index) => Math.hypot(p[0] - b[index][0], p[1] - b[index][1]))));
  if (found || !atEnd) return found;
  // 긴 굴은 휘거나 좁아져 같은 차례의 점이 어긋난다. 맞은편 벽의 가장 가까운 점까지를 폭으로, 그 끝 30m에서 먼저 재고 다음에 굴 전체에서 잰다.
  const near = nearestIn(b);
  return fit(a, b, middle(a.slice(0, 16).map(near))) ?? fit(a, b, middle(a.map(near)));
}

/** `path` 의 가장 가까운 점까지의 거리. 이어진 점 열여섯 개의 상자가 이미 찾은 점보다 뚜렷이 멀면 그 안은 재지 않는다. */
function nearestIn(path) {
  const lots = [];
  for (let from = 0; from < path.length; from += 16) { const lot = path.slice(from, from + 16); lots.push({ lot, box: boxOf({ ring: lot }) }); }
  // 벽을 따라 차례로 묻는다. 앞 점과 가장 가까웠던 묶음부터 재면 나머지는 상자만 보고 지난다.
  let first = lots[0];
  return ([x, z]) => {
    let least = Infinity, bound = Infinity, best = first;
    const look = lot => {
      for (let i = 0; i < lot.lot.length; i++) {
        const dx = x - lot.lot[i][0], dz = z - lot.lot[i][1];
        if (dx * dx + dz * dz > bound) continue;
        const here = Math.hypot(dx, dz);
        if (here < least) { least = here; best = lot; bound = least * least * (1 + 1e-9); }
      }
    };
    look(first);
    for (let i = 0; i < lots.length; i++) {
      const { box } = lots[i], outX = Math.max(box[0] - x, 0, x - box[2]), outZ = Math.max(box[1] - z, 0, z - box[3]);
      if (lots[i] !== first && outX * outX + outZ * outZ <= bound) look(lots[i]);
    }
    first = best;
    return least;
  };
}

/** 폭이 `usual`인 두 벽에서 입구 자리를 찾는다. */
function fit(a, b, usual) {
  if (usual < 4 || usual > 45) return undefined;
  let best;
  for (let i = 0; i <= 15 && i + 4 < a.length; i++) for (let j = 0; j <= 15 && j + 4 < b.length; j++) {
    if (best && i + j >= best.i + best.j) break;
    const across = [b[j][0] - a[i][0], b[j][1] - a[i][1]], wide = Math.hypot(...across);
    if (wide < 4 || wide < usual * .7 || wide > usual * 1.4) continue;
    // 8m 안쪽까지의 두 벽 방향이 모두 앞벽과 직각에 가까워야 한다.
    const lean = [[a, i], [b, j]].map(([path, at]) => { const to = path[at + 4], run = [to[0] - path[at][0], to[1] - path[at][1]]; return Math.abs(run[0] * across[0] + run[1] * across[1]) / (Math.hypot(...run) || 1) / wide; });
    // 끝마무리 변을 따라 뒤로 접힌 벽에서 재면 파낸 자리가 비틀려 땅이 솟는다. 두 벽이 14m까지 안으로만 가는 자리를 쓴다.
    const sum = [a[i + 4][0] - a[i][0] + b[j + 4][0] - b[j][0], a[i + 4][1] - a[i][1] + b[j + 4][1] - b[j][1]], turn = across[0] * sum[1] - across[1] * sum[0] < 0 ? -1 : 1, inward = [-across[1] / wide * turn, across[0] / wide * turn];
    const folded = [[a, i], [b, j]].some(([path, at]) => path.slice(at, at + 8).some((p, k, all) => k && (p[0] - all[k - 1][0]) * inward[0] + (p[1] - all[k - 1][1]) * inward[1] < -1.5));
    if (Math.max(...lean) < .3 && !folded) best = { i, j };
  }
  if (!best) return undefined;
  const long = Math.min(a.length - best.i, b.length - best.j);
  return [a.slice(best.i, best.i + long), b.slice(best.j, best.j + long)];
}

/** 두 굴을 외곽 하나로 적은 기록은 굴을 둘로 나눈다. */
function tubes(left, right) {
  const wide = Math.hypot(left[0][0] - right[0][0], left[0][1] - right[0][1]);
  if (wide <= 22) return [[left, right]];
  const line = t => left.map((p, index) => [p[0] + (right[index][0] - p[0]) * t, p[1] + (right[index][1] - p[1]) * t]), gap = .8 / wide;
  return [[left, line(.5 - gap)], [line(.5 + gap), right]];
}

/** 그 점에 차가 다니는 길이나 다리 상판이 있는지 묻는 함수. 보도와 산책로는 세지 않는다. */
function carriageways(data) {
  const shapes = [...(data.street?.roadSurfaces ?? []).filter(item => item.role !== 'sidewalk'), ...(data.mobility?.roads ?? []).filter(item => !roadIsFootpath(item)), ...data.mobility?.bridges ?? []].filter(item => item.ring);
  for (const strip of data.viaducts?.strips ?? []) for (const [index, b, a] of sections(strip).map((b, index, all) => [index, b, all[index - 1]])) if (index) { shapes.push({ ring: [a.l, b.l, b.r, a.r, a.l], holes: [] }); }
  const boxed = shapes.map(({ ring, holes = [] }) => { const [west, north, east, south] = boxOf({ ring }); return { ring, holes, west, east, north, south }; });
  return (x, z) => boxed.some(item => x >= item.west && x <= item.east && z >= item.north && z <= item.south && containsPoint(item, [x, z]));
}

/** 입구 밖으로 난 길이 있는지 본다. 기록의 외곽은 굴 가운데에서 끝나기도 해서, 길이 닿지 않는 끝에는 입구를 내지 않는다. 조각 밖은 알 수 없으므로 낸다. */
function roadOutside(data, half) {
  const onRoad = carriageways(data);
  return ([left, right]) => {
    const [a, b] = [left[0], right[0]], [p, q] = [left, right].map(path => evenly(path, 8)[1]), out = [(a[0] + b[0] - p[0] - q[0]) / 2, (a[1] + b[1] - p[1] - q[1]) / 2], long = Math.hypot(...out) || 1;
    return [4, 10, 18, 26].some(far => [.2, .5, .8].some(t => {
      const x = a[0] + (b[0] - a[0]) * t + out[0] / long * far, z = a[1] + (b[1] - a[1]) * t + out[1] / long * far;
      return Math.max(Math.abs(x), Math.abs(z)) > half || onRoad(x, z);
    }));
  };
}

/** 벽에서 `far`m 들어간 자리. */
function into(path, far) {
  let walked = 0;
  for (let index = 1; index < path.length; index++) {
    const [a, b] = [path[index - 1], path[index]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long && walked + long >= far) return { index, point: [a[0] + (b[0] - a[0]) * (far - walked) / long, a[1] + (b[1] - a[1]) * (far - walked) / long] };
    walked += long;
  }
  return { index: path.length - 1, point: path.at(-1) };
}

const crosses = (a, b, c, d) => { const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0; };

/** 땅 위를 건너는 도로망의 선(`data.tunnelWays`)이 파낼 자리의 옆벽에 걸리면 입구를 그 길 3m 안쪽으로 물린다. 길은 그대로 둔다. */
function pastRoads(data, left, right) {
  const lines = data.tunnelWays ?? [];
  let back = 0;
  for (let far = 0; far < back + mouthDeep + 3 && far < 45; far++) {
    const walls = [left, right].map(path => [into(path, far).point, into(path, far + 1).point]);
    if (lines.some(line => line.some((q, index) => index && walls.some(([u, w]) => crosses(line[index - 1], q, u, w))))) back = far + 4;
  }
  if (!back || back > 45 || Math.min(along(left), along(right)) < back + 5) return [left, right];
  return [left, right].map(path => { const { index, point } = into(path, back); return [point, ...path.slice(index)]; });
}

/** 터널 면이 토막으로 적혀 굴 가운데에 난 입구(tools/geography/tunnel_inner.py)인지. */
const midway = (id, { left, right }) => (inner[id] ?? []).some(([x, z]) => Math.hypot((left[0][0] + right[0][0]) / 2 - x, (left[0][1] + right[0][1]) / 2 - z) < 3);

/** 산 터널의 입구: 조각 경계에서 잘리지 않은 끝마다 하나. `left`와 `right`는 입구에서 안으로 들어가는 두 벽이다. */
export const tunnelMouths = (...args) => drain(tunnelMouthSteps(...args));

/** 긴 굴 하나의 입구를 찾는 데 몇 ms가 든다. 굴마다 쉰다. */
export function* tunnelMouthSteps(data, half = 480) {
  if (known.has(data)) return known.get(data);
  const cut = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > half - .5, found = [];
  let reached;
  for (const row of recordsOf(data)) {
    if (row.role !== 'tunnel_area' || coversRoad(row)) continue;
    if (found.length) yield;
    const sides = tubeSides(row.ring), clear = ([left, right]) => Math.max(Math.abs(left[0][0] + right[0][0]), Math.abs(left[0][1] + right[0][1])) / 2 < half - 10;
    const ends = !sides ? [] : [[sides.left, sides.right], [sides.left.toReversed(), sides.right.toReversed()]].filter(([left, right]) => !cut(left[0]) || !cut(right[0]));
    const square = [];
    for (const end of ends) { if (square.length) yield; square.push(squared(...end, clear(end))); }
    found.push({ row, sides, ends: square.filter(Boolean).filter(end => (reached ??= roadOutside(data, half))(end)).flatMap(end => tubes(...facing(...end))).map(end => row.listed ? pastRoads(data, ...end) : end).map(([left, right]) => ({ left, right, deep: Math.min(mouthDeep, along(left) * .95 / ends.length) })).filter(end => !midway(row.id, end)) });
  }
  known.set(data, found);
  return found;
}

/** 입구의 바닥: 앞벽 아래 차로 자리의 길 높이. 모서리는 산비탈이나 둑에 걸려 길보다 낮거나 높다. */
export const mouthFloor = (road, a, b) => Math.min(...[.25, .5, .75].map(t => road(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)));

/** 입구 안쪽의 땅을 입구 앞 길 높이로 파고, 앞길을 그 바닥까지 경사로 잇는다. 낮은 땅은 그대로 둔다.
 * `over(ground)`는 땅이나 길에 같은 자리를 판 높이고, `boxes`는 촘촘히 그릴 자리다. */
export function tunnelCut(data, ground, road = ground) {
  const cuts = [];
  for (const { ends } of tunnelMouths(data)) for (const end of ends) {
    // 앞벽도 이 높이에 선다. 땅을 판 뒤에 다시 재면 겹친 옆 입구의 바닥이 섞인다.
    const { left, right, deep } = end, [a, b] = [left[0], right[0]], floor = (end.road = mouthFloor(road, a, b)) - .15;
    const [inner, outer] = [left, right].map(path => { const long = along(path); return evenly(path, Math.max(2, Math.ceil(long / 2))).filter((_, index, all) => index * long / (all.length - 1) <= deep + 2.2); });
    const rows = Math.min(inner.length, outer.length);
    if (rows < 2) continue;
    const wide = (p, q) => { const w = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / w * besideCut, (q[1] - p[1]) / w * besideCut]; return [[p[0] - u[0], p[1] - u[1]], [q[0] + u[0], q[1] + u[1]]]; };
    const pairs = Array.from({ length: rows }, (_, index) => wide(inner[index], outer[index]));
    // 앞벽 아래로 비탈이 걸치지 않게 입구 앞 2m도 함께 판다.
    // 방향은 8m 안쪽 점에서 잰다. 첫 토막이 뒤로 꺾인 벽에서도 앞으로 판다.
    pairs.unshift(pairs[0].map((p, side) => { const q = pairs[Math.min(4, rows - 1)][side], w = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / w * 2, p[1] + (p[1] - q[1]) / w * 2]; }));
    // 앞길은 입구 앞 2m의 바닥에서 원래 높이까지 이어진다. 많이 파인 입구일수록 멀리서부터 내려간다.
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ahead = pairs[0].map((p, side) => [p[0] - pairs[1][side][0], p[1] - pairs[1][side][1]]), way = [ahead[0][0] + ahead[1][0], ahead[0][1] + ahead[1][1]], long = Math.hypot(...way) || 1, out = way.map(v => v / long);
    const half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + besideCut, step = [2, 4, 6].reduce((most, far) => Math.max(most, road(middle[0] + out[0] * far, middle[1] + out[1] * far) - floor), 0), run = step > .3 ? Math.min(rampMost, 10 + step * 8) : 0;
    const ring = closed([...pairs.map(pair => pair[0]), ...pairs.map(pair => pair[1]).toReversed()]);
    const reach = [-1, 1].flatMap(side => [0, run + 2].map(far => [0, 1].map(axis => middle[axis] + out[axis] * far + [-out[1], out[0]][axis] * (half + rampSide) * side)));
    const xs = [...ring, ...run ? reach : []].map(([x]) => x), zs = [...ring, ...run ? reach : []].map(([, z]) => z);
    cuts.push({ floor, area: { ring, holes: [] }, middle, out, half, run, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
  }
  if (!cuts.length) return { surface: ground, over: under => under, boxes: [] };
  const over = under => (x, z) => {
    let y = under(x, z);
    for (const { floor, area, middle, out, half, run, box } of cuts) {
      if (y <= floor || x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
      if (containsPoint(area, [x, z])) { y = floor; continue; }
      const dx = x - middle[0], dz = z - middle[1], far = dx * out[0] + dz * out[1] - 2, beside = Math.abs(dz * out[0] - dx * out[1]) - half;
      if (!run || far < -2 || far >= run || beside >= rampSide) continue;
      const t = Math.max(0, far) / run, kept = Math.max(t * t * (3 - 2 * t), Math.max(0, beside) / rampSide);
      y = floor + (y - floor) * kept;
    }
    return y;
  };
  return { boxes: cuts.map(({ box: [west, north, east, south] }) => [west - 3, north - 3, east + 3, south + 3]), over, surface: over(ground) };
}

/** 산속에 묻힌 구간의 외곽. 입구를 낸 끝은 내벽 깊이만큼 짧다. 이 자리의 도로 포장은 땅 위에 그리지 않는다(tools/geography/tunnel_paving.py). */
export function tunnelBodies(data) {
  return tunnelMouths(data).filter(({ sides }) => sides).map(({ row, sides: { left, right }, ends }) => {
    const count = Math.max(4, Math.ceil(Math.max(along(left), along(right)) / 2)), step = Math.max(along(left), along(right)) / count, [a, b] = [evenly(left, count), evenly(right, count)];
    const middle = a.map((p, index) => [(p[0] + b[index][0]) / 2, (p[1] + b[index][1]) / 2]), doors = ends.map(end => [(end.left[0][0] + end.right[0][0]) / 2, (end.left[0][1] + end.right[0][1]) / 2]);
    let from = 0, to = count;
    for (const [index, door] of doors.entries()) {
      const near = middle.reduce((best, p, at) => Math.hypot(p[0] - door[0], p[1] - door[1]) < Math.hypot(middle[best][0] - door[0], middle[best][1] - door[1]) ? at : best, 0), deep = Math.ceil(ends[index].deep / step);
      if (near < count / 2) from = Math.max(from, near + deep); else to = Math.min(to, near - deep);
    }
    return to - from < 1 ? undefined : { id: row.id, ring: closed([...a.slice(from, to + 1), ...b.slice(from, to + 1).toReversed()]), doors };
  }).filter(Boolean);
}

/** 시설 기록 층이 없는 조각에 터널 기록과 포장을 더한다(tools/geography/tunnel_records.py). 입구를 구하기 전에 부른다. */
export function withTunnelRecords(data, added) {
  if (!added) return data;
  data.street.records = [...data.street.records ?? [], ...added.records.map(whole)];
  data.street.roadSurfaces = [...data.street.roadSurfaces, ...added.surfaces];
  data.tunnelWays = added.ways;
  return data;
}

/** 입구 쪽 토막이 조각 경계에 8m만 걸려 벽을 잴 수 없는 굴은 두 조각의 외곽을 이은 것(world-real/tunnel-joined.json)으로 읽는다. */
function whole(row) {
  const join = joined[row.id];
  return join && row.ring?.some(([x, z]) => Math.hypot(x - join.piece[0], z - join.piece[1]) < 2) ? { ...row, ring: join.ring } : row;
}

/** 선분에서 볼록한 네모 안에 든 부분의 처음과 끝(0~1). 닿지 않으면 undefined. */
function within(a, b, box) {
  let from = 0, to = 1;
  const turn = Math.sign(box.reduce((sum, p, index) => { const q = box[(index + 1) % box.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0));
  for (const [index, p] of box.entries()) {
    const q = box[(index + 1) % box.length], side = v => turn * ((q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0])), [m, n] = [side(a), side(b)];
    if (m < 0 && n < 0) return undefined;
    if (m < 0) from = Math.max(from, m / (m - n)); else if (n < 0) to = Math.min(to, m / (m - n));
  }
  return from < to ? [from, to] : undefined;
}

/**
 * 산 터널이 지나는 조각을 고친다. 묻힌 구간의 포장을 빼고(`paving`: 포장 id마다 남는 외곽), 입구를 가로막는 담·옹벽·난간을 그 자리에서 자른다.
 * 페이지와 작업 스레드가 고가도로를 넣은 다음 함께 부른다. `added`는 시설 기록 층이 없는 조각의 터널 목록이다.
 */
export const withTunnels = (...args) => drain(tunnelRecordSteps(...args));

export function* tunnelRecordSteps(data, paving, added) {
  withTunnelRecords(data, added);
  yield;
  const mouths = yield* tunnelMouthSteps(data);
  yield;
  const doors = mouths.flatMap(({ ends }) => ends).map(({ left, right, deep }) => {
    const [a, b] = [left[0], right[0]], [p, q] = [left, right].map(path => evenly(path, 8)[1]), inward = [(p[0] + q[0] - a[0] - b[0]) / 2, (p[1] + q[1] - a[1] - b[1]) / 2], long = Math.hypot(...inward) || 1;
    const at = (t, far) => [a[0] + (b[0] - a[0]) * t + inward[0] / long * far, a[1] + (b[1] - a[1]) * t + inward[1] / long * far];
    const box = [at(.04, -8), at(.96, -8), at(.96, deep), at(.04, deep)];
    return { at, deep, axis: inward.map(v => v / long), box, around: boxOf({ ring: box }) };
  }), beside = ({ path }) => { const [west, north, east, south] = boxOf({ ring: path }); return doors.some(({ around: box }) => west <= box[2] && east >= box[0] && north <= box[3] && south >= box[1]); };
  if (doors.length) data.street.fences = data.street.fences.flatMap(row => {
    if (!row.path || !/_wall$|^median$|^fence$/u.test(row.role) || row.role === 'city_wall' || !beside(row)) return [row];
    const parts = [[]];
    let cut = false;
    for (let index = 1; index < row.path.length; index++) {
      const [a, b] = [row.path[index - 1], row.path[index]], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      // 길을 따라 선 난간과 담은 그대로 두고, 입구 앞을 비스듬히라도 건너는 것만 자른다.
      const hits = doors.filter(({ axis }) => Math.abs((b[0] - a[0]) * axis[0] + (b[1] - a[1]) * axis[1]) < long * .8).map(({ box }) => within(a, b, box)).filter(Boolean);
      if (!parts.at(-1).length) parts.at(-1).push(a);
      let done = 0;
      for (const [from, to] of hits.sort((m, n) => m[0] - n[0])) {
        if (to <= done) continue;
        cut = true;
        if (from > done) parts.at(-1).push(at(from));
        if (from >= done) parts.push([]);
        done = to;
        parts[parts.length - 1] = to < 1 ? [at(to)] : [];
      }
      if (parts.at(-1).length) parts.at(-1).push(b);
    }
    return cut ? parts.filter(path => path.length > 1 && along(path) > .3).map(path => ({ ...row, path })) : [row];
  });
  // 기록의 포장은 입구 앞에서 보도나 풀밭으로 끊기기도 한다. 길이 시작되는 곳까지 굴의 폭으로 잇는다.
  const onRoad = doors.length ? carriageways(data) : undefined, joins = doors.map(({ at, deep }, index) => {
    let far = 1;
    while (far < 30 && !onRoad(...at(.5, -far))) far++;
    const ring = closed([at(.03, -far - 1), at(.97, -far - 1), at(.97, deep + 1), at(.03, deep + 1)]);
    return { id: 'tunnel/door/' + index, source: 'street_objects', role: 'road_surface', door: true, name: null, ring, holes: [], point: at(.5, 0) };
  });
  if (paving) data.street.roadSurfaces = data.street.roadSurfaces.flatMap(item => paving[item.id] ? paving[item.id].map((part, index) => ({ ...item, ...part, id: item.id + '~' + index })) : [item]);
  if (joins.length) data.street.roadSurfaces = [...data.street.roadSurfaces, ...joins];
  return data;
}
