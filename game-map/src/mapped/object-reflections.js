import { bridgeRails, railTop } from './bridge-details.js';
import { facadeGrid, facadeWindow, storeys } from './facade-grid.js';
import { hashId } from './spatial.js';
import { drain } from '../world-real/steps.js';

function glazing(building) {
  const { ring, baseY, heightM, id } = building;
  const { width, size, rows, columns } = facadeGrid, tile = storeys(building).height * rows, found = [];
  for (let edge = 0; edge < ring.length - 1 && found.length < 3; edge++) {
    const start = ring[edge], end = ring[edge + 1];
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const length = Math.hypot(dx, dz);
    if (length < 3.5) continue;
    const hash = hashId(id + '/' + edge);
    const normal = [dz / length, 0, -dx / length];
    const row = (hash >>> 8) % rows;
    const column = ((hash >>> 16) % columns);
    const { x, y } = facadeWindow(row, column);
    const along = (x + 6) / size * width;
    const above = (1 - (y + 5) / size) * tile;
    if (along > length - .16 || above < .35 || above > heightM - .18) continue;
    found.push({
      point: [start[0] + dx * along / length + normal[0] * .055,
        baseY + above, start[1] + dz * along / length + normal[2] * .055],
      normal, phase: (hash % 1024) / 1024, kind: 'glass', id,
    });
  }
  return found;
}

export const objectReflections = (data, replaced) => drain(objectReflectionSteps(data, replaced));

/** 건물 300채마다 쉰다. */
export function* objectReflectionSteps(data, replaced) {
  const rail = data.mobility.bridges.flatMap(bridge => bridgeRails(bridge, data.surface.water).flatMap(({ posts }) =>
    posts.filter((_, index) => index % 2 === 0).map(([x, z], index) => ({
      point: [x, bridge.deckY + railTop + .019, z],
      normal: [0, 1, 0], phase: (hashId(bridge.id + ':' + x + ':' + index) % 1024) / 1024,
      kind: 'metal', id: bridge.id,
    })),
  ));
  yield;
  const { buildings } = data.structures, glass = [];
  for (let from = 0; from < buildings.length; from += 300) {
    for (const building of buildings.slice(from, from + 300)) if (!replaced?.has(building.id)) glass.push(...glazing(building));
    yield;
  }
  glass.sort((a, b) => a.phase - b.phase);
  return [...rail, ...glass].slice(0, 1600);
}
