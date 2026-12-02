import { containsPoint } from './polygon-coverage.js';
import { treeForm } from './spatial.js';

export const contactBands = [
  { reach: 1, shade: .19 },
  { reach: .64, shade: .43 },
  { reach: .31, shade: .71 },
];

function bridgeEnds(bridge) {
  if (bridge.endpoints?.length === 2) return bridge.endpoints;
  const ring = bridge.ring.slice(0, -1);
  let length = 0;
  let ends = [];
  for (const [i, a] of ring.entries()) {
    for (const b of ring.slice(i + 1)) {
      const span = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      if (span > length) {
        ends = [a, b];
        length = span;
      }
    }
  }
  return ends;
}

export function objectContacts(data) {
  const outlines = data.structures.buildings.map(feature => ({
    sourceId: feature.id, shape: feature, reach: Math.max(1.8, Math.min(4, feature.heightM * .18)),
  }));
  const points = data.vegetation.trees.map(tree => ({
    sourceId: tree.id, point: tree.point, radius: treeForm(tree).radius * .91, strength: .69,
  }));
  const inWater = point => data.surface.water.some(water => containsPoint(water, point));
  for (const bridge of data.mobility.bridges) {
    for (const point of bridgeEnds(bridge)) {
      if (inWater(point)) continue;
      points.push({ sourceId: bridge.id, point, radius: Math.min(4.6, bridge.widthM * .56 + .7), strength: .76 });
    }
  }
  return { outlines, points };
}
