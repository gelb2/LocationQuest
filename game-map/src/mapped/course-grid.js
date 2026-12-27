// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 코스 길 만들기 도구(tools/courses)와 운영 화면의 길 찾기(course-legs.js)가 함께 쓴다.
// 지도 조각의 길·보도·건물·물을 한 칸 2m의 판에 칠한다. 칸의 값은 1m를 걷는 값이고 0은 지나갈 수 없는 칸이다.
export const cell = 2;
export const cost = { off: 25, road: 30, surface: 8, lane: 1.2, walk: 1 };
const lanes = new Set(['residential', 'service', 'living_street', 'unclassified', 'track']);
// 보도를 따로 그리지 않은 좁은 길이다. 북촌의 창덕궁1길이 여기에 든다.
const narrow = 9;
const walks = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway']);

const isLane = road => lanes.has(road.role) || road.role.startsWith('tertiary') && road.widthM <= narrow;

/** `tiles` 는 조각의 장면과 그 가운데 자리의 목록이다. */
export function paintGrid(tiles, [west, north, east, south]) {
  const cols = Math.ceil((east - west) / cell), rows = Math.ceil((south - north) / cell), values = new Float32Array(cols * rows).fill(cost.off);
  /** 꼭짓점 목록 안의 칸을 칠한다. 구멍은 비워 둔다. */
  function fill(rings, [ox, oz], value) {
    let top = Infinity, bottom = -Infinity;
    for (const [, z] of rings[0]) { top = Math.min(top, z + oz); bottom = Math.max(bottom, z + oz); }
    for (let row = Math.max(0, Math.ceil((top - north) / cell - .5)); row < rows; row++) {
      const z = north + (row + .5) * cell - oz;
      if (z + oz > bottom) break;
      const cuts = [];
      for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, az] = ring[j], [bx, bz] = ring[i];
        if (az > z !== bz > z) cuts.push(ax + (z - az) / (bz - az) * (bx - ax) + ox);
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        for (let col = Math.max(0, Math.ceil((cuts[i] - west) / cell - .5)); col < cols && west + (col + .5) * cell <= cuts[i + 1]; col++) values[row * cols + col] = value;
      }
    }
  }
  /** 선이 지나는 칸을 칠한다. */
  function trace(line, [ox, oz], value) {
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell / 2)));
      for (let step = 0; step <= steps; step++) {
        const col = Math.floor((ax + (bx - ax) * step / steps + ox - west) / cell), row = Math.floor((az + (bz - az) * step / steps + oz - north) / cell);
        if (col >= 0 && row >= 0 && col < cols && row < rows) values[row * cols + col] = value;
      }
    }
  }
  const area = (item, at, value) => fill([item.ring, ...item.holes ?? []], at, value);
  const every = paint => { for (const tile of tiles) paint(tile.scene, tile.middle); };
  every(({ surface, structures }, at) => {
    for (const water of surface.water) area(water, at, 0);
    for (const building of structures.buildings) area(building, at, 0);
  });
  every(({ street, mobility }, at) => {
    for (const surface of street.roadSurfaces) if (surface.role !== 'sidewalk') area(surface, at, cost.surface);
    for (const road of mobility.roads) if (!isLane(road) && !walks.has(road.role)) area(road, at, cost.road);
  });
  every(({ mobility }, at) => {
    for (const road of mobility.roads) if (isLane(road)) { area(road, at, cost.lane); for (const line of road.centerlines ?? []) trace(line, at, cost.lane); }
  });
  every(({ street, mobility }, at) => {
    for (const surface of street.roadSurfaces) if (surface.role === 'sidewalk') area(surface, at, cost.walk);
    for (const road of mobility.roads) if (walks.has(road.role)) { area(road, at, cost.walk); for (const line of road.centerlines ?? []) trace(line, at, cost.walk); }
    for (const { center: [x, z], axis, lengthM } of street.crosswalks) {
      if (!axis) continue;
      const reach = lengthM / 2 + cell;
      for (const side of [-1, 0, 1]) trace([-1, 1].map(sign => [x + axis[0] * reach * sign - axis[1] * side * cell, z + axis[1] * reach * sign + axis[0] * side * cell]), at, cost.walk);
    }
    for (const { path } of street.footbridges ?? []) trace(path, at, cost.walk);
  });
  const col = x => Math.floor((x - west) / cell), row = z => Math.floor((z - north) / cell);
  return {
    cols, rows, values,
    at: (x, z) => col(x) < 0 || row(z) < 0 || col(x) >= cols || row(z) >= rows ? 0 : values[row(z) * cols + col(x)],
    index: (x, z) => row(z) * cols + col(x),
    point: index => [west + (index % cols + .5) * cell, north + (Math.floor(index / cols) + .5) * cell],
  };
}
