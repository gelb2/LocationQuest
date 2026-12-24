import { within } from './spatial.js';
import { containsPoint } from './polygon-coverage.js';

const span = ([ax, az], [bx, bz]) => Math.hypot(bx - ax, bz - az);

function project(point, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = dx * dx + dz * dz;
  const part = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / length)) : 0;
  return [a[0] + dx * part, a[1] + dz * part];
}

function deckGap(deck, point) {
  if (containsPoint(deck, point)) return 0;
  return Math.min(...deck.ring.slice(1).map((end, index) => span(point, project(point, deck.ring[index], end))));
}

/** Streets, paths and bridges as one network. Breaks at decks and clipped road ends are joined over short gaps. */
export function walkingNetwork({ roads, bridges }, crosswalks = []) {
  const nodes = [], edges = [], lookup = new Map();
  const node = point => {
    const key = point.map(value => value.toFixed(1)).join();
    if (!lookup.has(key)) {
      lookup.set(key, nodes.length);
      nodes.push(point);
      edges.push(new Map());
    }
    return lookup.get(key);
  };
  const join = (a, b) => {
    if (a === b) return;
    const length = span(nodes[a], nodes[b]);
    edges[a].set(b, length);
    edges[b].set(a, length);
  };
  const lines = roads.flatMap(road => road.centerlines ?? []);
  for (const line of lines) line.slice(1).forEach((point, index) => join(node(line[index]), node(point)));
  for (const { endpoints } of bridges) if (endpoints) join(node(endpoints[0]), node(endpoints[1]));

  // Official decks and the surveyed stretch of Gwangjudaero have an outline and no centre line.
  for (const deck of [...bridges.filter(bridge => !bridge.endpoints), ...roads.filter(road => road.role === 'carriageway')]) {
    const ends = nodes.map((point, index) => index).filter(index => edges[index].size === 1 && deckGap(deck, nodes[index]) < 16);
    for (const a of ends) for (const b of ends) if (a < b && span(nodes[a], nodes[b]) > 12) join(a, b);
  }
  // Where a street ends against the side of another, or a crossing reaches one, the two meet there.
  const meet = (index, point, reach) => {
    let best;
    for (let a = 0; a < nodes.length; a++) for (const b of edges[a].keys()) {
      if (b < a || a === index || b === index || edges[index]?.has(a) || edges[index]?.has(b)) continue;
      const on = project(point, nodes[a], nodes[b]), gap = span(point, on);
      if (gap < (best?.gap ?? reach)) best = { on, gap, a, b };
    }
    if (!best) return undefined;
    const at = node(best.on);
    if (at !== best.a && at !== best.b) {
      edges[best.a].delete(best.b);
      edges[best.b].delete(best.a);
      join(best.a, at);
      join(at, best.b);
    }
    return at;
  };
  for (let index = 0, count = nodes.length; index < count; index++) {
    if (edges[index].size !== 1) continue;
    const at = meet(index, nodes[index], 15);
    if (at !== undefined) join(index, at);
  }
  for (const { center, axis, lengthM } of crosswalks) {
    if (!axis || lengthM < 4) continue;
    const sides = [-1, 1].map(sign => meet(-1, center.map((value, i) => value + axis[i] * sign * (lengthM / 2 + 1)), 12));
    if (sides.every(side => side !== undefined)) join(...sides);
  }
  // Whole districts still cut off by the river or the map edge join over the shortest gap.
  for (const reach of [8, 18, 34]) {
    const group = components(edges);
    for (let end = 0; end < nodes.length; end++) {
      if (edges[end].size !== 1 && reach < 30) continue;
      let best, gap = reach;
      for (let other = 0; other < nodes.length; other++) {
        if (group[other] === group[end] || span(nodes[end], nodes[other]) >= gap) continue;
        best = other;
        gap = span(nodes[end], nodes[other]);
      }
      if (best !== undefined) {
        join(end, best);
        const from = group[end], to = group[best];
        group.forEach((value, index) => { if (value === from) group[index] = to; });
      }
    }
  }
  const group = components(edges), sizes = new Map();
  for (const value of group) sizes.set(value, (sizes.get(value) ?? 0) + 1);
  // A tile without streets has an empty network, and no walk or drive on it.
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { nodes, edges, inside: group.map(value => value === main) };
}

function components(edges) {
  const group = edges.map(() => -1);
  for (let start = 0; start < edges.length; start++) {
    if (group[start] >= 0) continue;
    const stack = [start];
    group[start] = start;
    while (stack.length) for (const next of edges[stack.pop()].keys()) {
      if (group[next] >= 0) continue;
      group[next] = start;
      stack.push(next);
    }
  }
  return group;
}

function entry({ nodes, edges, inside }, point) {
  let best;
  for (let a = 0; a < nodes.length; a++) {
    if (!inside[a]) continue;
    for (const b of edges[a].keys()) {
      if (b < a) continue;
      const on = project(point, nodes[a], nodes[b]), gap = span(point, on);
      if (!best || gap < best.gap) best = { on, gap, a, b };
    }
  }
  return best;
}

/** Whether a region's streets lead to a place. A listed place may stand elsewhere in the city; the mission is joined wherever it is. */
export const reachesOnFoot = ({ manifest }, place) => !place.ref || within(manifest.bounds, place.point);

/** The shortest walk along the network, with its length in metres, or undefined on a network without streets. */
export function walkingRoute(network, from, to) {
  const { nodes, edges } = network, start = entry(network, from), end = entry(network, to);
  if (!start || !end) return undefined;
  const cost = new Map([start.a, start.b].map(index => [index, span(start.on, nodes[index])])), back = new Map(), done = new Set();
  const leave = new Map([end.a, end.b].map(index => [index, span(end.on, nodes[index])]));
  let total = Infinity, last;
  if (start.a === end.a && start.b === end.b) total = span(start.on, end.on);
  while (true) {
    let current, least = total;
    for (const [index, value] of cost) if (!done.has(index) && value < least) [current, least] = [index, value];
    if (current === undefined) break;
    done.add(current);
    if (leave.has(current) && least + leave.get(current) < total) {
      total = least + leave.get(current);
      last = current;
    }
    for (const [next, length] of edges[current]) if (least + length < (cost.get(next) ?? Infinity)) {
      cost.set(next, least + length);
      back.set(next, current);
    }
  }
  const middle = [];
  for (let index = last; index !== undefined; index = back.get(index)) middle.unshift(nodes[index]);
  const between = [start.on, ...middle, end.on].filter((point, index, all) => span(point, from) > .3 && span(point, to) > .3 && (!index || span(point, all[index - 1]) > .3));
  const points = [from, ...between, to];
  return { points, metres: total + start.gap + end.gap };
}
