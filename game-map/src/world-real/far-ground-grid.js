// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)

/** 먼 땅 격자에서 그릴 칸만 `into` 에 모으고 인덱스 수를 돌려준다. 격자의 가운데는 `middle` 이고 보는 지점은 거기서 반 칸 안에 있다.
 * 네 모서리가 다 선 조각 안이고 `inner` 보다 가까운 칸과, `outer` 보다 먼 칸을 뺀다. 나머지는 셰이더가 화소마다 가른다. */
export function groundSquares(into, all, { count, pitch, middle: [mx, mz], cells, corner: [west, north], size, inner, outer }) {
  const slack = Math.SQRT2 * pitch, half = count / 2;
  const stands = (x, z) => {
    const column = Math.floor((x - west) / size), row = Math.floor((z - north) / size);
    return column >= 0 && column < 5 && row >= 0 && row < 5 && (cells >> (row * 5 + column) & 1) === 1;
  };
  let used = 0;
  for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) {
    const dx = (column + .5 - half) * pitch, dz = (row + .5 - half) * pitch, away = Math.sqrt(dx * dx + dz * dz);
    if (away - slack > outer) continue;
    if (away + slack < inner) {
      const x = mx + dx, z = mz + dz, side = pitch / 2;
      if (stands(x - side, z - side) && stands(x + side, z - side) && stands(x - side, z + side) && stands(x + side, z + side)) continue;
    }
    const from = (row * count + column) * 6;
    for (let i = 0; i < 6; i++) into[used++] = all[from + i];
  }
  return used;
}

/** 선 조각 가운데 보는 지점에서 `within` 미터 안에 드는 조각만 남긴 비트. */
export function nearTiles(cells, corner, size, target, within) {
  let near = 0;
  for (let i = 0; i < 25; i++) {
    if (!(cells >> i & 1)) continue;
    const west = corner[0] + i % 5 * size, north = corner[1] + Math.floor(i / 5) * size;
    const dx = Math.max(west - target.x, 0, target.x - west - size), dz = Math.max(north - target.z, 0, target.z - north - size);
    if (dx * dx + dz * dz < within * within) near |= 1 << i;
  }
  return near;
}

/** 고를 때 서 있어 상자를 뺀 조각 가운데 지금은 서지 않은 조각이 있는지. */
export function tileLeft(picked, cells, corner, size) {
  for (let i = 0; i < 25; i++) {
    if (!(picked.cells >> i & 1)) continue;
    const column = Math.round((picked.x - corner[0]) / size) + i % 5, row = Math.round((picked.z - corner[1]) / size) + Math.floor(i / 5);
    if (column >= 0 && column < 5 && row >= 0 && row < 5 && !(cells >> (row * 5 + column) & 1)) return true;
  }
  return false;
}
