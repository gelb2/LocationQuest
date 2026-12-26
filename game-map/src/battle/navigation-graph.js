// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
const cell = 64;
const key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function projection([x, z], a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return [a[0] + t * dx, a[1] + t * dz];
}

export function cityGraph({ nodes: coordinates, links }) {
  const nodes = [], grid = new Map();
  for (let i = 0; i < coordinates.length; i += 2) nodes.push([coordinates[i], coordinates[i + 1]]);
  const edges = nodes.map(() => []), all = [];
  for (let i = 0; i < links.length; i += 3) {
    const a = links[i], b = links[i + 1], kind = links[i + 2], from = nodes[a], to = nodes[b], length = gap(from, to);
    if (!length) continue;
    const edge = { a, b, kind, length };
    all.push(edge);
    edges[a].push(edge); edges[b].push(edge);
    const [x, z] = from, steps = Math.ceil(length / (cell / 2)), cells = new Set();
    for (let j = 0; j <= steps; j++) cells.add(key(x + (to[0] - x) * j / steps, z + (to[1] - z) * j / steps));
    for (const address of cells) {
      if (!grid.has(address)) grid.set(address, []);
      grid.get(address).push(edge);
    }
  }
  function entry(point, usable, beyond = false) {
    const [x, z] = point;
    let best, least = 600;
    function check(edge) {
      if (!usable(edge)) return;
      const on = projection(point, nodes[edge.a], nodes[edge.b]), away = gap(on, point);
      if (away < least) { best = { edge, on }; least = away; }
    }
    for (let r = 0; r <= 10 && (r - 1) * cell < least; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      for (const edge of grid.get(key(x + dx * cell, z + dz * cell)) ?? []) check(edge);
    }
    if (!best && beyond) {
      least = Infinity;
      for (const edge of all) check(edge);
    }
    return best;
  }
  const components = new Int32Array(nodes.length).fill(-1), stack = [];
  for (let i = 0; i < nodes.length; i++) {
    if (components[i] !== -1) continue;
    components[i] = i; stack.push(i);
    while (stack.length) {
      const id = stack.pop();
      for (const { a, b } of edges[id]) {
        const next = a === id ? b : a;
        if (components[next] === -1) { components[next] = i; stack.push(next); }
      }
    }
  }
  return { nodes, edges, entry, components };
}

function heap() {
  const data = [];
  return {
    push(id, cost) {
      let i = data.length;
      while (i) {
        const up = (i - 1) >> 1;
        if (data[up][1] <= cost) break;
        data[i] = data[up]; i = up;
      }
      data[i] = [id, cost];
    },
    take() {
      const first = data[0], last = data.pop();
      if (data.length) {
        let i = 0;
        for (let k = 1; k < data.length; k = i * 2 + 1) {
          if (k + 1 < data.length && data[k + 1][1] < data[k][1]) k++;
          if (last[1] <= data[k][1]) break;
          data[i] = data[k]; i = k;
        }
        data[i] = last;
      }
      return first;
    },
  };
}

/** 길 토막이 끊긴 다리 칸의 외곽 안을 지나는지 본다. 넓은 다리는 가운데에서 떨어진 차로도 함께 끊긴다. */
export function overRing([ax, az], [bx, bz], ring) {
  let from = false, to = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [px, pz] = ring[j], [qx, qz] = ring[i];
    if (pz > az !== qz > az && ax < (qx - px) * (az - pz) / (qz - pz) + px) from = !from;
    if (pz > bz !== qz > bz && bx < (qx - px) * (bz - pz) / (qz - pz) + px) to = !to;
    const a = (bx - ax) * (pz - az) - (bz - az) * (px - ax), b = (bx - ax) * (qz - az) - (bz - az) * (qx - ax);
    const c = (qx - px) * (az - pz) - (qz - pz) * (ax - px), d = (qx - px) * (bz - pz) - (qz - pz) * (bx - px);
    if (a * b < 0 && c * d < 0) return true;
  }
  return from || to;
}

/** 작은 강은 돌아가는 길이 이보다(m) 길면 물로 건넌다. */
export const crossing = 1500;
/** 상판 위에서 150° 넘게 되꺾는 자리를 지날 때 길이에 더하는 값(m). 전차가 상판에서 돌아 서는 자리를 이보다 덜 돌아가는 길이 있으면 피한다. */
export const hairpin = 100;
const back150 = Math.cos(150 * Math.PI / 180);
const onDeck = kind => kind === 1 || kind === 3;
const turnsBack = (p, q, r) => (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]) < back150 * gap(p, q) * gap(q, r);
/** `bans` 는 피할 원 [x, z, 반지름], `breaks` 는 끊긴 다리 칸의 외곽 목록이다. */
export function cityRoute(graph, from, to, bans = [], breaks = []) {
  const { nodes, edges, entry, components } = graph;
  const wet = ({ a, b, kind }) => kind === 2 || kind === 1 && breaks.some(ring => overRing(nodes[a], nodes[b], ring));
  const usable = ({ a, b }) => !bans.some(([x, z, r]) => {
    const p = [x, z];
    return gap(p, projection(p, nodes[a], nodes[b])) < r;
  });
  const dry = edge => usable(edge) && !wet(edge);
  let start = entry(from, dry, true), finish = entry(to, dry);
  if (!start || !finish) return null;
  const component = ({ a }) => components[a];
  if (component(start.edge) !== component(finish.edge)) {
    const startGroup = component(start.edge), finishGroup = component(finish.edge);
    const nearStart = entry(from, edge => dry(edge) && component(edge) === finishGroup);
    const nearFinish = entry(to, edge => dry(edge) && component(edge) === startGroup);
    const byStart = nearStart ? gap(nearStart.on, from) + gap(finish.on, to) : Infinity;
    const byFinish = nearFinish ? gap(start.on, from) + gap(nearFinish.on, to) : Infinity;
    if (byStart === Infinity && byFinish === Infinity) return null;
    if (byStart < byFinish) start = nearStart;
    else finish = nearFinish;
  }
  const queue = heap(), distances = new Map(), back = new Map(), came = new Map(), estimate = id => gap(nodes[id % nodes.length], finish.on);
  const end = finish.edge, size = nodes.length;
  let length = start.edge === end ? gap(start.on, finish.on) : Infinity, last;
  for (const id of [start.edge.a, start.edge.b]) {
    const d = gap(nodes[id], start.on);
    distances.set(id, d); queue.push(id, d + estimate(id));
  }
  for (let next; (next = queue.take()) && next[1] < length;) {
    const [state, rank] = next, id = state % size, cost = distances.get(state);
    if (rank > cost + estimate(id)) continue;
    if (id === end.a || id === end.b) { length = rank; last = state; break; }
    for (const edge of edges[id]) {
      if (!usable(edge)) continue;
      const inWater = wet(edge), node = (edge.a === id ? edge.b : edge.a) + (inWater ? size : 0);
      const before = back.get(state), turn = before !== undefined && onDeck(edge.kind) && onDeck(came.get(state)) && turnsBack(nodes[before % size], nodes[id], nodes[node % size]);
      const walked = cost + edge.length + (inWater && state < size ? crossing : 0) + (turn ? hairpin : 0);
      if (walked >= (distances.get(node) ?? Infinity)) continue;
      distances.set(node, walked); back.set(node, state); came.set(node, edge.kind); queue.push(node, walked + estimate(node));
    }
  }
  if (!Number.isFinite(length)) return null;
  const path = [finish.on];
  for (let id = last; id !== undefined; id = back.get(id)) path.push(nodes[id % size]);
  path.push(start.on);
  path.reverse();
  return path.filter((p, i) => !i || gap(p, path[i - 1]) >= .5);
}

// 도로가 반경을 처음 통과하는 곳까지만 간다. 다음 구간도 그 자리에서 잇는다.
export function routeToRadius(path, from, to, radius) {
  const limit = radius - 1, limit2 = limit * limit;
  if ((from[0] - to[0]) ** 2 + (from[1] - to[1]) ** 2 <= limit2) return [from];
  let a = from;
  for (let i = 0; i < path.length; i++) {
    const b = path[i], dx = b[0] - a[0], dz = b[1] - a[1], x = a[0] - to[0], z = a[1] - to[1];
    const square = dx * dx + dz * dz, middle = dx * x + dz * z, det = middle * middle - square * (x * x + z * z - limit2);
    if (square && det >= 0) {
      const t = (-middle - Math.sqrt(det)) / square;
      if (t >= 0 && t <= 1) return [...path.slice(0, i), [a[0] + dx * t, a[1] + dz * t]];
    }
    a = b;
  }
  return path;
}

export const roadOrigin = (graph, from) => graph.entry(from, edge => edge.kind !== 2, true)?.on;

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
