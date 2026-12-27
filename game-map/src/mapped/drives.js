import { walkingNetwork, walkingRoute } from './walking-route.js';

const wide = new Set(['secondary', 'tertiary', 'unclassified', 'carriageway']);
const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

import { keep } from './region-box.js';
import { drain } from '../world-real/steps.js';

/** Whether more than `most` of the points lie within 9 m of a drive that is there already. */
function crowded(points, routes, most) {
  let shared = 0;
  for (const point of points) if (routes.some(route => route.some(other => span(point, other) < 9)) && ++shared > most) return true;
  return false;
}

/** Drives along the wider streets from one edge of the map to another, kept right of the centre line. */
export const driveRoutes = data => drain(driveRouteSteps(data));

/** 길 하나를 찾을 때마다 쉰다. */
export function* driveRouteSteps({ mobility, manifest }) {
  // Cars come and go at the edge of what opens with the region.
  const [west, north, east, south] = manifest.focus ? manifest.focus.map((value, index) => value + (index < 2 ? -keep : keep)) : manifest.bounds;
  // 선으로 적힌 다리는 거의 보행로와 자전거길이다. 차는 넓은 길의 다리와 상판만 건넌다.
  const network = walkingNetwork({ roads: mobility.roads.filter(road => wide.has(road.role)), bridges: mobility.bridges.filter(bridge => !bridge.endpoints || wide.has(bridge.role)) });
  yield;
  const gates = network.nodes.filter((point, index) => network.inside[index] && network.edges[index].size === 1
    && Math.min(point[0] - west, east - point[0], point[1] - north, south - point[1]) < 30);
  const pairs = gates.flatMap((from, index) => gates.slice(index + 1).map(to => [from, to])).filter(([from, to]) => span(from, to) > 420)
    .sort((a, b) => span(...b) - span(...a));
  yield;
  const routes = [], used = new Map();
  for (const [from, to] of pairs) {
    // No gate carries more than two drives, so traffic spreads over the streets.
    if ([from, to].some(gate => (used.get(gate) ?? 0) > 1)) continue;
    const points = round(walkingRoute(network, from, to).points);
    yield;
    // Two drives on one street would run through each other.
    if (crowded(points, routes, points.length * .3)) continue;
    for (const gate of [from, to]) used.set(gate, (used.get(gate) ?? 0) + 1);
    routes.push(keepRight(points), keepRight(points.toReversed()));
  }
  return routes;
}

/** Cuts corners twice, so a car turns instead of snapping to a new direction. */
function round(points) {
  for (let pass = 0; pass < 2; pass++) {
    const next = [points[0]];
    for (let index = 1; index < points.length; index++) {
      const [a, b] = [points[index - 1], points[index]], cut = Math.min(.3, 6 / (span(a, b) || 1));
      next.push([a[0] + (b[0] - a[0]) * cut, a[1] + (b[1] - a[1]) * cut], [b[0] - (b[0] - a[0]) * cut, b[1] - (b[1] - a[1]) * cut]);
    }
    points = [...next, points.at(-1)];
  }
  return points.filter((point, index) => !index || span(point, points[index - 1]) > .4);
}

function keepRight(points) {
  return points.map(([x, z], index) => {
    const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)], length = span(before, after) || 1;
    return [x - (after[1] - before[1]) / length * 1.8, z + (after[0] - before[0]) / length * 1.8];
  });
}
