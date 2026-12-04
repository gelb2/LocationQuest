import { bridgeRails, railTop } from './bridge-details.js';
import { facadeGrid, facadeWindow, storeys } from './facade-grid.js';
import { hashId } from './spatial.js';

function glazing(building) {
  const { ring, baseY, heightM, id } = building;
  const { width, size, rows, columns } = facadeGrid, tile = storeys(building).height * rows;
  return ring.slice(1).flatMap((end, edge) => {
    const start = ring[edge];
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const length = Math.hypot(dx, dz);
    if (length < 3.5) return [];
    const hash = hashId(id + '/' + edge);
    const normal = [dz / length, 0, -dx / length];
    const row = (hash >>> 8) % rows;
    const column = ((hash >>> 16) % columns);
    const { x, y } = facadeWindow(row, column);
    const along = (x + 6) / size * width;
    const above = (1 - (y + 5) / size) * tile;
    if (along > length - .16 || above < .35 || above > heightM - .18) return [];
    return [{
      point: [start[0] + dx * along / length + normal[0] * .055,
        baseY + above, start[1] + dz * along / length + normal[2] * .055],
      normal, phase: (hash % 1024) / 1024, kind: 'glass', id,
    }];
  }).slice(0, 3);
}

export function objectReflections(data, compact, replaced) {
  const rail = data.mobility.bridges.flatMap(bridge => bridgeRails(bridge, data.surface.water).flatMap(({ posts }) =>
    posts.filter((_, index) => index % (compact ? 3 : 2) === 0).map(([x, z], index) => ({
      point: [x, bridge.deckY + railTop + .019, z],
      normal: [0, 1, 0], phase: (hashId(bridge.id + ':' + x + ':' + index) % 1024) / 1024,
      kind: 'metal', id: bridge.id,
    })),
  ));
  const glass = data.structures.buildings.filter(building => !replaced?.has(building.id)).flatMap(glazing);
  glass.sort((a, b) => a.phase - b.phase);
  return [...rail, ...glass].slice(0, compact ? 640 : 1600);
}
