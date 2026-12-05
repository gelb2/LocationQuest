// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
/** The city's tile grid. A scene is laid out in metres east and south of the frame of the region it opened with. */
export const tileName = (east, south) => east + '_' + south;
export const tileOf = id => id.split('_').map(Number);

export function checkIndex(index) {
  const { grid, tiles, regions } = index ?? {};
  if (index?.schemaVersion !== 1 || grid?.projection !== 'EPSG:5186' || !Number.isFinite(grid.size) || !Number.isFinite(grid.west) || !Number.isFinite(grid.north) ||
      !tiles || !regions) throw new Error('지도 조각 목록의 형식이 다릅니다.');
  for (const [id, entry] of Object.entries(tiles)) {
    if (!/^\d+_\d+$/.test(id) || !Array.isArray(entry.center) || !Number.isFinite(entry.waterY) ||
        Object.values(entry.layers ?? {}).some(([hash, bytes]) => !/^[a-f0-9]{64}$/.test(hash) || !Number.isInteger(bytes) || bytes > 3_000_000)) {
      throw new Error('지도 조각 목록의 조각 정보가 잘못됐습니다.');
    }
  }
  return index;
}

/** Tiles laid out around the frame of `region`: where each one's middle lies in the scene, which tile holds a point, and the river level. */
export function tileFrame(index, region) {
  const { grid: { west, north, size }, tiles } = index, [east0, north0] = index.regions[region];
  const half = size / 2;
  /** Scene x and z of a tile's middle. */
  const middle = id => {
    const [east, south] = tileOf(id);
    return [west + size * east + half - east0, north0 - (north - size * south - half)];
  };
  /** The tile that holds a scene point, whether it exists or not. */
  const at = (x, z) => tileName(Math.floor((x + east0 - west) / size), Math.floor((north - north0 + z) / size));
  const known = new Map(Object.entries(tiles).filter(([, entry]) => entry.level !== null && entry.level !== undefined).map(([id, entry]) => [id, entry.level]));
  /** The level of wide water at a scene point, blended between the tiles' middles as tools/geography/tiles.py does. */
  function level(x, z) {
    const u = (x + east0 - west) / size - .5, v = (north - north0 + z) / size - .5, col = Math.floor(u), row = Math.floor(v), a = u - col, b = v - row;
    let total = 0, weight = 0;
    for (const [dc, dr, w] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) {
      const value = known.get(tileName(col + dc, row + dr));
      if (value !== undefined && w > 0) { total += value * w; weight += w; }
    }
    if (weight > 1e-9) return total / weight;
    let best, distance = Infinity;
    for (const [id, value] of known) {
      const [c, r] = tileOf(id), away = (c - u) ** 2 + (r - v) ** 2;
      if (away < distance) [best, distance] = [value, away];
    }
    return best;
  }
  /** Tiles whose square comes within `reach` metres of a scene point, nearest first. */
  function around(x, z, reach) {
    const found = [], [c0, r0] = tileOf(at(x, z)), span = Math.ceil(reach / size) + 1;
    for (let r = r0 - span; r <= r0 + span; r++) for (let c = c0 - span; c <= c0 + span; c++) {
      const id = tileName(c, r);
      if (!tiles[id]) continue;
      const [mx, mz] = middle(id), dx = Math.max(0, Math.abs(x - mx) - half), dz = Math.max(0, Math.abs(z - mz) - half), away = Math.hypot(dx, dz);
      if (away <= reach) found.push({ id, away });
    }
    return found.sort((a, b) => a.away - b.away);
  }
  /** Where another region's frame lies in this scene. */
  const shift = other => {
    const [east, northing] = index.regions[other];
    return [east - east0, north0 - northing];
  };
  return { size, half, middle, at, level, around, shift };
}
