// 정본: [2D 지도 광고](../../../SKY-ADS-CANON.md#2d-지도-광고)
import { areaIndex, boxOf } from '../mapped/area-index.js';

// 작업자가 보관하는 960m 조각에만 둔다. 지붕 경계에서 높이를 낮춰 잡지 않도록 12m 칸을 스친 지붕 중 가장 높은 값을 쓴다.
const pitch = 12;
export function roofGrid(tile, frame) {
  const buildings = tile.data?.structures?.buildings ?? [], water = tile.data?.surface?.water ?? [];
  if (!buildings.length && !water.length) return;
  const side = Math.ceil(frame.size / pitch), heights = new Float32Array(side * side).fill(-Infinity);
  const cell = n => Math.floor((n + frame.size / 2) / pitch);
  for (const building of buildings) {
    const [west, north, east, south] = boxOf(building).map(cell);
    const y = building.baseY + building.heightM;
    if (!Number.isFinite(y)) continue;
    for (let row = Math.max(0, north); row <= Math.min(side - 1, south); row++) {
      for (let col = Math.max(0, west); col <= Math.min(side - 1, east); col++) {
        const k = row * side + col;
        heights[k] = Math.max(heights[k], y);
      }
    }
  }
  let levels;
  if (water.length) {
    const wet = areaIndex(water);
    levels = new Float32Array(side * side).fill(-Infinity);
    for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) {
      const x = (col + .5) * pitch - frame.size / 2, z = (row + .5) * pitch - frame.size / 2;
      if (wet(x, z)) levels[row * side + col] = tile.world.waterAt(x, z);
    }
  }
  const [x, z] = tile.shift;
  return { x: x - frame.size / 2, z: z - frame.size / 2, heights, levels, side };
}

export function roofHeight(grid, x, z, field = 'heights') {
  if (!grid?.[field]) return -Infinity;
  return grid[field][Math.floor((z - grid.z) / pitch) * grid.side + Math.floor((x - grid.x) / pitch)] ?? -Infinity;
}
