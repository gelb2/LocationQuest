import { within } from './spatial.js';
import { containsPoint } from './polygon-coverage.js';
import { floorJoins, land, lineFloors } from './way-floors.js';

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

/** Whether the straight line between two ends of a deck keeps to it. A bent deck has ends that only meet across the ground beside it. */
function follows(deck, a, b) {
  const count = Math.ceil(span(a, b) / 8);
  return Array.from({ length: count + 1 }, (_, i) => a.map((from, k) => from + (b[k] - from) * i / count)).every(point => deckGap(deck, point) < 16);
}

/** Streets, paths and bridges as one network. Breaks at decks and clipped road ends are joined over short gaps.
 * A line and the points it shares with another line are one road and stay joined. The joints guessed here from the distance alone need `levels(x, z)`:
 * with it, two ways meet only where the floor goes on from one to the other, so a street under a bridge stays apart from the deck over it.
 * `floors` holds the floors of each node: the height of a deck, or nothing for the ground. */
export function walkingNetwork({ roads, bridges, levels }, crosswalks = []) {
  const nodes = [], edges = [], floors = [], lookup = new Map();
  const add = (point, floor) => {
    nodes.push(point.length > 2 ? point.slice(0, 2) : point);
    edges.push(new Map());
    return floors.push([floor]) - 1;
  };
  const shared = point => point.slice(0, 2).map(value => value.toFixed(1)).join();
  /** A point of a line. Lines that share it meet there, whatever their floors. */
  const node = (point, floor = land) => {
    const key = shared(point), found = lookup.get(key)?.[0];
    if (found === undefined) lookup.set(key, [add(point, floor)]);
    else if (!floors[found].includes(floor)) floors[found].push(floor);
    return found ?? lookup.get(key)[0];
  };
  /** A guessed point on a line. It takes a node that is there only on the same floor. */
  const nodeOn = (point, floor) => {
    const key = shared(point), here = lookup.get(key) ?? [];
    const found = here.find(index => floors[index].includes(floor));
    if (found !== undefined) return found;
    lookup.set(key, [...here, add(point, floor)]);
    return lookup.get(key).at(-1);
  };
  const join = (a, b) => {
    if (a === b) return;
    const length = span(nodes[a], nodes[b]);
    edges[a].set(b, length);
    edges[b].set(a, length);
  };
  const lines = roads.flatMap(road => road.centerlines ?? []);
  const meets = (a, b) => !levels || floorJoins(levels, nodes[a], nodes[b], floors[a], floors[b]);
  const lay = (line, on) => line.slice(1).forEach((point, index) => {
    join(node(line[index], on?.[index]), node(point, on?.[index + 1]));
  });
  if (levels) layByFloor([...lines, ...bridges.flatMap(({ endpoints }) => endpoints ? [endpoints] : [])], levels, lay);
  else {
    for (const line of lines) lay(line);
    for (const { endpoints } of bridges) if (endpoints) lay(endpoints);
  }

  // Official decks and the surveyed stretch of Gwangjudaero have an outline and no centre line.
  for (const deck of [...bridges.filter(bridge => !bridge.endpoints), ...roads.filter(road => road.role === 'carriageway')]) {
    const ends = nodes.map((point, index) => index).filter(index => edges[index].size === 1 && deckGap(deck, nodes[index]) < 16);
    for (const a of ends) for (const b of ends) if (a < b && span(nodes[a], nodes[b]) > 12 && (!levels || follows(deck, nodes[a], nodes[b])) && meets(a, b)) join(a, b);
  }
  // Where a street ends against the side of another, or a crossing reaches one, the two meet there.
  const meet = (index, point, reach) => {
    let best;
    for (let a = 0; a < nodes.length; a++) for (const b of edges[a].keys()) {
      if (b < a || a === index || b === index || edges[index]?.has(a) || edges[index]?.has(b)) continue;
      const on = project(point, nodes[a], nodes[b]), gap = span(point, on);
      if (gap >= (best?.gap ?? reach)) continue;
      const floor = levels ? floorBetween(levels, on, [nodes[a], floors[a]], [nodes[b], floors[b]]) : land;
      if (!levels || index < 0 || floorJoins(levels, point, on, floors[index], [floor])) best = { on, gap, a, b, floor };
    }
    if (!best) return undefined;
    const at = nodeOn(best.on, best.floor);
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
        if (group[other] === group[end] || span(nodes[end], nodes[other]) >= gap || !meets(end, other)) continue;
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
  return { nodes, edges, floors, inside: group.map(value => value === main) };
}

/** Lays the lines whose floor is plain first. A short line wholly under or on a bridge then takes the floor of the way it carries on. */
function layByFloor(lines, levels, lay) {
  const known = new Map(), key = point => point[0].toFixed(1) + ',' + point[1].toFixed(1), at = point => known.get(key(point));
  const put = (line, floors) => {
    lay(line, floors);
    line.forEach((point, i) => { if (!known.has(key(point))) known.set(key(point), { floor: floors[i] }); });
  };
  let left = lines.filter(line => {
    const { floors, unsure } = lineFloors(line, levels);
    if (!unsure) put(line, floors);
    return unsure;
  });
  while (left.length) {
    const next = left.filter(line => !line.some(at));
    if (next.length === left.length) next.shift();
    const open = new Set(next);
    for (const line of left) if (!open.has(line)) put(line, lineFloors(line, levels, at).floors);
    left = next;
  }
}

/** The floor at a point between two joined nodes. */
function floorBetween(levels, on, ...ends) {
  const [near, far] = ends.sort((a, b) => span(a[0], on) - span(b[0], on));
  const all = levels(...on);
  if (all.length > 1) for (const [point, floor] of [near, far]) for (const each of all) if (floorJoins(levels, point, on, floor, [each.floor])) return each.floor;
  return all[0].floor;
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

/** Walking pace shared by the explore guide and the course facts. */
export const metresPerMinute = 63;

/** Whether a region's streets lead to a place. A listed place may stand elsewhere in the city; the mission is joined wherever it is.
 * `shift` is where a region switched to on an open map stands on that map. Its streets are not the opened region's, so nothing outside them is joined. */
export const reachesOnFoot = ({ manifest }, place, shift) => !shift && !place.ref
  || within(manifest.bounds, shift ? [place.point[0] - shift[0], place.point[1] - shift[1]] : place.point);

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
