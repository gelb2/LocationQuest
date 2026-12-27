// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 차가 타는 길 선: 길 위의 자리, 가장 가까운 자리, 나아가는 방향.
const { hypot, max, min } = Math;

/** 길 위의 자리. `c.part` 는 지난번에 찾은 마디다. */
const spot = [0, 0, 0, 0];
export function along(lane, s, hint) {
  const { marks, points } = lane;
  s = max(0, min(lane.length, s));
  let i = hint;
  while (i < marks.length - 1 && marks[i] < s) i++;
  while (i > 1 && marks[i - 1] > s) i--;
  const [p, q] = [points[i - 1], points[i]], t = (s - marks[i - 1]) / (marks[i] - marks[i - 1] || 1);
  spot[0] = p[0] + (q[0] - p[0]) * t; spot[1] = p[1] + (q[1] - p[1]) * t; spot[2] = p[2] + (q[2] - p[2]) * t; spot[3] = i;
  return spot;
}
/** 길에서 가장 가까운 자리까지의 거리와 그 자리. */
export function nearest(lane, x, z) {
  let best = [Infinity, 0];
  for (let i = 1; i < lane.points.length; i++) {
    const [ax, az] = lane.points[i - 1], dx = lane.points[i][0] - ax, dz = lane.points[i][1] - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best[0]) best = [d, lane.marks[i - 1] + (lane.marks[i] - lane.marks[i - 1]) * t];
  }
  return best;
}
/** 길을 따라 나아가는 방향. */
export const laneWay = (lane, s) => { const [ax, az] = along(lane, s, 1), [bx, bz] = along(lane, s + 2, 1); return [bz - az, bx - ax]; };
/** 조각의 길 선을 지도 좌표로 옮긴다. 이웃한 번호의 두 길은 서로 반대 차로다. */
export function lanesOf([ox, oz], routes) {
  const lanes = routes.map(({ points, marks, length }) => ({ points: points.map(p => [p.x + ox, p.z + oz, p.y]), marks, length }));
  lanes.forEach((lane, i) => { lane.back = lanes[i ^ 1]; });
  return lanes;
}
