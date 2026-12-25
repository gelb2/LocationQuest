// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import { containsPoint } from '../mapped/polygon-coverage.js';

// A car does not fit between the road and a deck closer than this: there the deck is the road. The slab takes .82 m of it and a car 1.9 m.
const clear = 2.8;
// A street climbs this much without a cost.
const slope = .12;

/** Height of the surface people and cars use: the road, or the bridge deck above the river.
 * `levels(x, z)` gives every such surface at a point, for a way that must tell the road under a bridge from the one over it. */
export function roadHeight(data, roadAt) {
  const decksAt = (x, z) => data.mobility.bridges.filter(bridge => containsPoint(bridge, [x, z]) && Number.isFinite(bridge.deckY)).map(bridge => bridge.deckY);
  const at = (x, z) => {
    const deck = data.mobility.bridges.find(bridge => containsPoint(bridge, [x, z]));
    return deck?.deckY ?? roadAt(x, z);
  };
  at.levels = (x, z) => {
    const decks = decksAt(x, z), road = roadAt(x, z);
    return decks.some(deck => deck >= road && deck - road < clear) ? decks : [...decks, road];
  };
  return at;
}

/** The height of each point of a way over the surfaces of `levels`: of all the ways to follow them, the one that jumps the least.
 * A way that goes under a bridge stays on the ground, and one that goes over it stays on the deck. */
export function wayHeights(points, levels) {
  const steps = points.map(([x, z]) => levels(x, z)), from = [];
  let costs = steps[0].map(() => 0);
  for (let i = 1; i < points.length; i++) {
    const free = slope * Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]), last = steps[i - 1];
    from.push([]);
    costs = steps[i].map((y, k) => {
      let least = Infinity;
      // `levels` lists decks first, so of two ways that jump alike the one over the bridge is kept.
      for (let j = 0; j < last.length; j++) {
        const cost = costs[j] + Math.max(0, Math.abs(y - last[j]) - free);
        if (cost < least - 1e-6) { least = cost; from[i - 1][k] = j; }
      }
      return least;
    });
  }
  let k = costs.reduce((best, cost, index) => cost < costs[best] - 1e-6 ? index : best, 0);
  const heights = new Array(points.length);
  for (let i = points.length - 1; i >= 0; i--) { heights[i] = steps[i][k]; if (i) k = from[i - 1][k]; }
  return heights;
}
