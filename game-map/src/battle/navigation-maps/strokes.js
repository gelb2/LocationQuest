// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 두 지도가 함께 쓰는 색과 선 긋기.
export const route = '#ffa24a', ground = '#171f1e', roads = '#75827a', river = '#304e56', blocks = '#343e39';
export const track = (ctx, points, start, x, z, scale, linked = false) => {
  if (start >= points.length) return;
  if (linked) ctx.lineTo((points[start][0] - x) * scale, (points[start][1] - z) * scale);
  else ctx.moveTo((points[start][0] - x) * scale, (points[start][1] - z) * scale);
  for (let i = start + 1; i < points.length; i++) ctx.lineTo((points[i][0] - x) * scale, (points[i][1] - z) * scale);
};

export function cityBackground(ctx, raster, grid, x, z, scale, large = false) {
  if (!raster) return;
  const [left, top, right, bottom] = raster.bounds;
  ctx.drawImage(large ? raster.large : raster.image, (left + grid[0] - x) * scale, (top + grid[1] - z) * scale, (right - left) * scale, (bottom - top) * scale);
}
