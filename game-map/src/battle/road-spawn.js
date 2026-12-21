// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
const cell = 80;
const key = (column, row) => column * 65536 + row;

export function roadSpawnCells(nodes, links) {
  const cells = new Map();
  for (let i = 0; i < links.length; i += 3) {
    const a = Math.min(links[i], links[i + 1]), b = Math.max(links[i], links[i + 1]);
    const [ax, az, ay] = nodes[a], [bx, bz, by] = nodes[b], dx = bx - ax, dz = bz - az;
    const n = Math.max(1, Math.round(links[i + 2] / 14)), along = Math.atan2(dx, dz);
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n, x = ax + dx * t, z = az + dz * t;
      const y = ay === undefined || by === undefined ? undefined : ay + (by - ay) * t;
      const id = key(Math.floor(x / cell), Math.floor(z / cell));
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id).push({ x, z, y, a, along });
    }
  }
  return cells;
}

export function nearbyRoadSpawns(cells, x, z, radius) {
  const found = [];
  if (!cells) return found;
  for (let col = Math.floor((x - radius) / cell); col <= Math.floor((x + radius) / cell); col++) {
    for (let row = Math.floor((z - radius) / cell); row <= Math.floor((z + radius) / cell); row++) {
      const local = cells.get(key(col, row));
      if (local) for (const spot of local) found.push(spot);
    }
  }
  return found;
}
