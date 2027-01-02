// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
/** The city's tile grid. A scene is laid out in metres east and south of the frame of the region it opened with. */
export const tileName = (east, south) => east + '_' + south;
export const tileOf = id => id.split('_').map(Number);

/** 상자에 닿는 조각 자리의 번호. 조각이 없는 자리도 든다. */
export function squares(frame, [west, north, east, south]) {
  const [c0, r0] = tileOf(frame.at(west, north)), [c1, r1] = tileOf(frame.at(east, south)), found = [];
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) found.push(tileName(col, row));
  return found;
}

/** WGS84 longitude and latitude to EPSG:5186 easting and northing (transverse Mercator on GRS80, origin 127°E 38°N, 200 km east, 600 km north).
 * The series stays within a millimetre across the city; the region's own shortcut drifts by metres ten kilometres out. */
export function epsg5186(longitude, latitude) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), e4 = e2 * e2, e6 = e4 * e2, ep2 = e2 / (1 - e2);
  const meridian = phi => a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - 35 * e6 / 3072 * Math.sin(6 * phi));
  const phi = latitude * Math.PI / 180, sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
  const n = a / Math.sqrt(1 - e2 * sin * sin), t = tan * tan, c = ep2 * cos * cos, A = (longitude - 127) * Math.PI / 180 * cos;
  const x = n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5 / 120);
  const y = meridian(phi) - meridian(38 * Math.PI / 180) + n * tan * (A * A / 2 + (5 - t + 9 * c + 4 * c * c) * A ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6 / 720);
  return [200000 + x, 600000 + y];
}

export function checkIndex(index) {
  const { grid, tiles, regions } = index ?? {};
  if (index?.schemaVersion !== 1 || grid?.projection !== 'EPSG:5186' || !Number.isFinite(grid.size) || !Number.isFinite(grid.west) || !Number.isFinite(grid.north) ||
      !tiles || !regions) throw new Error('지도 조각 목록의 형식이 다릅니다.');
  for (const [id, entry] of Object.entries(tiles)) {
    if (!/^-?\d+_-?\d+$/.test(id) || !Array.isArray(entry.center) || !Number.isFinite(entry.waterY) ||
        Object.values(entry.layers ?? {}).some(([hash, bytes, key]) => (key !== undefined && !/^[a-f0-9]{12}$/.test(key)) || !/^[a-f0-9]{64}$/.test(hash) || !Number.isInteger(bytes) || bytes > 3_000_000)) {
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
  // 매 장 부르는 곳(움직이는 전동차)이 있어 한 번 지은 이름은 되쓴다.
  const names = new Map();
  const at = (x, z) => {
    const col = Math.floor((x + east0 - west) / size), row = Math.floor((north - north0 + z) / size), key = col * 65536 + row;
    let name = names.get(key);
    if (name === undefined) names.set(key, name = tileName(col, row));
    return name;
  };
  // 둘레에 강이 없는 조각의 수면은 제 못의 높이라 섞지 않는다(tools/geography/lake-levels.mjs 가 적는 `blend: false`).
  const known = new Map(Object.entries(tiles).filter(([, entry]) => entry.level !== null && entry.level !== undefined && entry.blend !== false).map(([id, entry]) => [id, entry.level]));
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
  // 전투는 프레임마다 여러 번 묻는다. 이름을 글자로 만들어 찾지 않게 조각의 자리를 한 번만 적어 둔다.
  const rows = new Map();
  for (const id in tiles) {
    const [c, r] = tileOf(id), [x, z] = middle(id);
    if (!rows.has(r)) rows.set(r, new Map());
    rows.get(r).set(c, { id, x, z });
  }
  /** Tiles whose square comes within `reach` metres of a scene point, nearest first. */
  function around(x, z, reach) {
    const found = [], c0 = Math.floor((x + east0 - west) / size), r0 = Math.floor((north - north0 + z) / size), span = Math.ceil(reach / size) + 1;
    for (let r = r0 - span; r <= r0 + span; r++) for (let c = c0 - span, row = rows.get(r); row && c <= c0 + span; c++) {
      const tile = row.get(c);
      if (!tile) continue;
      const { id } = tile, dx = Math.max(0, Math.abs(x - tile.x) - half), dz = Math.max(0, Math.abs(z - tile.z) - half), away = Math.hypot(dx, dz);
      if (away <= reach) found.push({ id, away });
    }
    return found.sort((a, b) => a.away - b.away);
  }
  /** Where another region's frame lies in this scene. */
  const shift = other => {
    const [east, northing] = index.regions[other];
    return [east - east0, north0 - northing];
  };
  /** Scene x and z of a WGS84 position. */
  const point = (longitude, latitude) => {
    const [east, northing] = epsg5186(longitude, latitude);
    return [east - east0, north0 - northing];
  };
  return { size, half, middle, at, level, around, shift, point, easting: x => x + east0 };
}

/** The name of the neighbourhood under a scene point: a course region inside its frame, else the administrative dong, else ''. */
export function areaNamer(areas, frame) {
  // A name's number takes `digits` base-36 characters a square: one in Gwangju's file, two where a city has more than 36 names.
  const { cells, names, tiles, digits = 1 } = areas, step = frame.size / cells;
  const cell = value => Math.min(cells - 1, Math.max(0, Math.floor(value / step)));
  return (x, z) => {
    const id = frame.at(x, z), row = tiles[id];
    if (!row) return '';
    const [mx, mz] = frame.middle(id);
    const at = (cell(z - mz + frame.half) * cells + cell(x - mx + frame.half)) * digits;
    return names[parseInt(row.slice(at, at + digits), 36)] ?? '';
  };
}
