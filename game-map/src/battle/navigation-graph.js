// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { avoidance } from './navigation-avoid.js';
import { segmentOverRing } from './navigation-ring.js';

const cell = 64;
const key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ints = values => values instanceof Int32Array ? values : Int32Array.from(values);

function coordinateArray(values) {
  if (values instanceof Int32Array) return values;
  // Use compact storage only when the signed 32-bit conversion is exact.
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (value !== (value | 0)) return Float64Array.from(values);
  }
  return Int32Array.from(values);
}

function project(x, z, ax, az, dx, dz) {
  return Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
}

function offsets(counts) {
  const starts = new Int32Array(counts.length + 1);
  for (let i = 0; i < counts.length; i++) starts[i + 1] = starts[i] + counts[i];
  return starts;
}

function spatial(nodes, links, lengths) {
  const buckets = new Map(), cells = new Set();
  function collect(edge) {
    const a = links[edge * 3] * 2, b = links[edge * 3 + 1] * 2;
    const x = nodes[a], z = nodes[a + 1], dx = nodes[b] - x, dz = nodes[b + 1] - z;
    const steps = Math.ceil(lengths[edge] / (cell / 2));
    cells.clear();
    for (let j = 0; j <= steps; j++) cells.add(key(x + dx * j / steps, z + dz * j / steps));
  }
  for (let edge = 0; edge < lengths.length; edge++) {
    if (!lengths[edge]) continue;
    collect(edge);
    for (const address of cells) buckets.set(address, (buckets.get(address) ?? 0) + 1);
  }
  const keys = Float64Array.from(buckets.keys()).sort();
  const starts = offsets(Int32Array.from(keys, address => buckets.get(address)));
  const refs = new Int32Array(starts.at(-1)), cursor = starts.slice(0, -1);
  for (let i = 0; i < keys.length; i++) buckets.set(keys[i], i);
  // Keep the original edge order in each cell, including ties at a projection.
  for (let edge = 0; edge < lengths.length; edge++) {
    if (!lengths[edge]) continue;
    collect(edge);
    for (const address of cells) refs[cursor[buckets.get(address)]++] = edge;
  }
  return { keys, starts, refs };
}

function cellAt(keys, address) {
  let low = 0, high = keys.length;
  while (low < high) {
    const mid = (low + high) >>> 1, candidate = keys[mid];
    if (candidate === address) return mid;
    if (candidate < address) low = mid + 1;
    else high = mid;
  }
  return -1;
}

export function cityGraph({ nodes: coordinates, links: endpoints, grid, water }) {
  const nodes = coordinateArray(coordinates), links = ints(endpoints), size = nodes.length / 2;
  const lengths = new Float64Array(links.length / 3), degrees = new Int32Array(size);
  for (let edge = 0; edge < lengths.length; edge++) {
    const a = links[edge * 3], b = links[edge * 3 + 1];
    lengths[edge] = Math.hypot(nodes[a * 2] - nodes[b * 2], nodes[a * 2 + 1] - nodes[b * 2 + 1]);
    if (lengths[edge]) { degrees[a]++; degrees[b]++; }
  }
  const starts = offsets(degrees), edges = new Int32Array(starts.at(-1));
  const targets = new Int32Array(edges.length), cursor = starts.slice(0, -1);
  for (let edge = 0; edge < lengths.length; edge++) {
    if (!lengths[edge]) continue;
    const a = links[edge * 3], b = links[edge * 3 + 1], forward = cursor[a]++, reverse = cursor[b]++;
    edges[forward] = edges[reverse] = edge;
    targets[forward] = b; targets[reverse] = a;
  }
  const spatialCells = spatial(nodes, links, lengths);
  const components = new Int32Array(size).fill(-1), chain = new Int32Array(size * 2);
  for (let i = 0; i < size; i++) {
    if (components[i] !== -1) continue;
    let count = 0;
    components[i] = i; chain[count++] = i;
    while (count) {
      const id = chain[--count];
      for (let j = starts[id]; j < starts[id + 1]; j++) {
        const next = targets[j];
        if (components[next] === -1) { components[next] = i; chain[count++] = next; }
      }
    }
  }
  const search = {
    dist: new Float64Array(size * 2), prev: new Int32Array(size * 2),
    seen: new Uint32Array(size * 2), seenStamp: 0, came: new Int32Array(size * 2),
    chain, heap: heap(),
  };
  return { nodes, links, water, size, lengths, starts, edges, targets, spatialCells, components, search,
    avoid: grid && avoidance(nodes, links, lengths, grid) };
}

function entry({ nodes, links, lengths, spatialCells }, [x, z], usable, beyond = false) {
  const { keys, starts, refs } = spatialCells;
  let best = -1, least = 600, onX, onZ;
  function check(edge) {
    if (!usable(edge)) return;
    const a = links[edge * 3] * 2, b = links[edge * 3 + 1] * 2;
    const ax = nodes[a], az = nodes[a + 1], dx = nodes[b] - ax, dz = nodes[b + 1] - az;
    const t = project(x, z, ax, az, dx, dz), px = ax + t * dx, pz = az + t * dz;
    const away = Math.hypot(px - x, pz - z);
    if (away < least) { best = edge; least = away; onX = px; onZ = pz; }
  }
  for (let r = 0; r <= 10 && (r - 1) * cell < least; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const at = cellAt(keys, key(x + dx * cell, z + dz * cell));
    if (at >= 0) for (let i = starts[at]; i < starts[at + 1]; i++) check(refs[i]);
  }
  if (best < 0 && beyond) {
    least = Infinity;
    for (let edge = 0; edge < lengths.length; edge++) if (lengths[edge]) check(edge);
  }
  if (best >= 0) return { edge: best, on: [onX, onZ] };
}

function heap() {
  return {
    ids: new Int32Array(256), ranks: new Float64Array(256), count: 0,
    id: 0, rank: 0,
    push(id, rank) {
      const i = this.count++;
      if (i === this.ids.length) {
        const ids = new Int32Array(i * 2), ranks = new Float64Array(i * 2);
        ids.set(this.ids); ranks.set(this.ranks);
        this.ids = ids; this.ranks = ranks;
      }
      const { ids, ranks } = this;
      let at = i;
      while (at) {
        const up = (at - 1) >> 1;
        if (ranks[up] <= rank) break;
        ids[at] = ids[up]; ranks[at] = ranks[up]; at = up;
      }
      ids[at] = id; ranks[at] = rank;
    },
    take() {
      if (!this.count) return false;
      const { ids, ranks } = this, end = --this.count;
      this.id = ids[0]; this.rank = ranks[0];
      const id = ids[end], rank = ranks[end];
      let at = 0;
      for (let k = 1; k < end; k = at * 2 + 1) {
        if (k + 1 < end && ranks[k + 1] < ranks[k]) k++;
        if (rank <= ranks[k]) break;
        ids[at] = ids[k]; ranks[at] = ranks[k]; at = k;
      }
      ids[at] = id; ranks[at] = rank;
      return true;
    },
  };
}

/** 작은 강은 돌아가는 길이 이보다(m) 길면 물로 건넌다. */
export const crossing = 1500;
/** 상판 위에서 150° 넘게 되꺾는 자리를 지날 때 길이에 더하는 값(m). 전차가 상판에서 돌아 서는 자리를 이보다 덜 돌아가는 길이 있으면 피한다. */
export const hairpin = 100;
const back150 = Math.cos(150 * Math.PI / 180);
const onDeck = kind => kind === 1 || kind === 3;

function turnsBack(nodes, a, b, c) {
  const x = nodes[b] - nodes[a], z = nodes[b + 1] - nodes[a + 1];
  const dx = nodes[c] - nodes[b], dz = nodes[c + 1] - nodes[b + 1];
  return x * dx + z * dz < back150 * Math.hypot(-x, -z) * Math.hypot(-dx, -dz);
}

/** `bans` 는 피할 원 [x, z, 반지름], `breaks` 는 끊긴 다리 칸의 외곽 목록이다. */
function findRoute(graph, from, to, bans = [], breaks = []) {
  const { nodes, links, lengths, starts, edges, targets, size, components, search } = graph;
  const extra = graph.avoid?.(from, to);
  const wet = edge => {
    const at = edge * 3, kind = links[at + 2];
    if (kind === 2) return true;
    if (kind !== 1 || !breaks.length) return false;
    const a = links[at] * 2, b = links[at + 1] * 2;
    return breaks.some(ring => segmentOverRing(nodes[a], nodes[a + 1], nodes[b], nodes[b + 1], ring));
  };
  const usable = edge => {
    if (!bans.length) return true;
    const at = edge * 3, a = links[at] * 2, b = links[at + 1] * 2;
    const ax = nodes[a], az = nodes[a + 1], dx = nodes[b] - ax, dz = nodes[b + 1] - az;
    for (const [x, z, radius] of bans) {
      const t = project(x, z, ax, az, dx, dz);
      if (Math.hypot(x - (ax + t * dx), z - (az + t * dz)) < radius) return false;
    }
    return true;
  };
  const dry = edge => usable(edge) && !wet(edge);
  let start = entry(graph, from, dry, true), finish = entry(graph, to, dry);
  if (!start || !finish) return;
  const component = edge => components[links[edge * 3]];
  const startGroup = component(start.edge), finishGroup = component(finish.edge);
  if (startGroup !== finishGroup) {
    const nearStart = entry(graph, from, edge => dry(edge) && component(edge) === finishGroup);
    const nearFinish = entry(graph, to, edge => dry(edge) && component(edge) === startGroup);
    const byStart = nearStart ? gap(nearStart.on, from) + gap(finish.on, to) : Infinity;
    const byFinish = nearFinish ? gap(start.on, from) + gap(nearFinish.on, to) : Infinity;
    if (byStart === Infinity && byFinish === Infinity) return;
    if (byStart < byFinish) start = nearStart;
    else finish = nearFinish;
  }
  const { heap: queue, dist, seen, prev, came, chain } = search;
  // A stamp makes old distances and predecessors invisible without clearing the arrays.
  const stamp = search.seenStamp = (search.seenStamp + 1) >>> 0 || 1;
  if (stamp === 1) seen.fill(0);
  queue.count = 0;
  const estimate = id => Math.hypot(nodes[id * 2] - finish.on[0], nodes[id * 2 + 1] - finish.on[1]);
  const end = finish.edge * 3, startAt = start.edge * 3;
  let length = start.edge === finish.edge ? gap(start.on, finish.on) : Infinity, last = -1;
  for (let i = startAt; i < startAt + 2; i++) {
    const id = links[i], d = Math.hypot(nodes[id * 2] - start.on[0], nodes[id * 2 + 1] - start.on[1]);
    seen[id] = stamp; dist[id] = d; prev[id] = -1;
    queue.push(id, d + estimate(id));
  }
  while (queue.take() && queue.rank < length) {
    const state = queue.id, id = state % size, cost = dist[state];
    if (queue.rank > cost + estimate(id)) continue;
    if (id === links[end] || id === links[end + 1]) { length = queue.rank; last = state; break; }
    for (let i = starts[id]; i < starts[id + 1]; i++) {
      const edge = edges[i];
      if (!usable(edge)) continue;
      const inWater = wet(edge), next = targets[i], node = next + (inWater ? size : 0), kind = links[edge * 3 + 2];
      const before = prev[state], turn = before !== -1 && onDeck(kind) && onDeck(came[state]) && turnsBack(nodes, before % size * 2, id * 2, next * 2);
      const walked = cost + lengths[edge] + (inWater && state < size ? crossing : 0) + (turn ? hairpin : 0) + (extra ? extra(edge) : 0);
      if (walked >= (seen[node] === stamp ? dist[node] : Infinity)) continue;
      seen[node] = stamp; dist[node] = walked; prev[node] = state; came[node] = kind;
      queue.push(node, walked + estimate(next));
    }
  }
  if (!Number.isFinite(length)) return;
  let count = 0;
  for (let state = last; state !== -1; state = prev[state]) chain[count++] = state % size * 2;
  return { start: start.on, finish: finish.on, count };
}

function walkRoute({ nodes, search: { chain } }, { start, finish, count }, visit) {
  let [x, z] = start;
  if (visit(x, z)) return;
  for (let i = count - 1; i >= 0; i--) {
    const at = chain[i], px = nodes[at], pz = nodes[at + 1];
    if (Math.hypot(px - x, pz - z) >= .5 && visit(px, pz)) return;
    // Filtering compares consecutive raw vertices, including a vertex that was filtered out.
    x = px; z = pz;
  }
  if (Math.hypot(finish[0] - x, finish[1] - z) >= .5) visit(...finish);
}

export function cityRoute(graph, from, to, bans, breaks) {
  const route = findRoute(graph, from, to, bans, breaks);
  if (!route) return null;
  const path = [];
  walkRoute(graph, route, (x, z) => { path.push([x, z]); });
  return path;
}

function radiusHit(dx, dz, x, z, limit2) {
  const square = dx * dx + dz * dz, middle = dx * x + dz * z;
  const det = middle * middle - square * (x * x + z * z - limit2);
  if (square && det >= 0) {
    const t = (-middle - Math.sqrt(det)) / square;
    if (t >= 0 && t <= 1) return t;
  }
}

// 도로가 반경을 처음 통과하는 곳까지만 간다. 다음 구간도 그 자리에서 잇는다.
export function routeToRadius(path, from, to, radius) {
  const limit2 = (radius - 1) ** 2;
  if ((from[0] - to[0]) ** 2 + (from[1] - to[1]) ** 2 <= limit2) return [from];
  let a = from;
  for (let i = 0; i < path.length; i++) {
    const b = path[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = radiusHit(dx, dz, a[0] - to[0], a[1] - to[1], limit2);
    if (t !== undefined) return [...path.slice(0, i), [a[0] + dx * t, a[1] + dz * t]];
    a = b;
  }
  return path;
}

export const roadOrigin = (graph, from) => entry(graph, from, edge => graph.links[edge * 3 + 2] !== 2, true)?.on;

export function routeLegs(net, from, stops, bans, breaks) {
  const paths = [];
  let metres = 0;
  for (const [x, z, radius] of stops) {
    const to = [x, z];
    const path = radius && Math.hypot(x - from[0], z - from[1]) <= radius ? [from] : cityRoute(net, from, to, bans, breaks);
    if (!path) break;
    const leg = radius ? routeToRadius(path, from, to, radius) : path;
    paths.push(leg);
    for (const point of leg) {
      metres += Math.hypot(point[0] - from[0], point[1] - from[1]);
      from = point;
    }
  }
  return { paths, metres: paths.length === stops.length ? metres : null };
}

export function routeDistanceOnly(net, from, stops, bans, breaks, [dx, dz], [sceneX, sceneZ]) {
  let [x, z] = from, metres = 0;
  function measure(px, pz) {
    const nextX = px + dx, nextZ = pz + dz;
    metres += Math.hypot(nextX - sceneX, nextZ - sceneZ);
    x = px; z = pz; sceneX = nextX; sceneZ = nextZ;
  }
  for (const [toX, toZ, radius] of stops) {
    const awayX = x - toX, awayZ = z - toZ;
    if (radius && Math.hypot(-awayX, -awayZ) <= radius) { measure(x, z); continue; }
    const route = findRoute(net, [x, z], [toX, toZ], bans, breaks);
    if (!route) return null;
    const limit2 = (radius - 1) ** 2;
    if (radius && awayX ** 2 + awayZ ** 2 <= limit2) { measure(x, z); continue; }
    walkRoute(net, route, (px, pz) => {
      if (radius) {
        const vx = px - x, vz = pz - z, t = radiusHit(vx, vz, x - toX, z - toZ, limit2);
        if (t !== undefined) { measure(x + vx * t, z + vz * t); return true; }
      }
      measure(px, pz);
    });
  }
  return metres;
}
