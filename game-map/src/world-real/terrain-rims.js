// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 외곽이 기록된 접속교(mapped/bridge-grade.js의 arms)에서 땅이 끊기는 선. 1.5m 격자에 급한 비탈을 걸면 톱니가 되므로, 선이 지나는 칸을 선에서 잘라 위와 아래를 따로 만든다.

const least = .02, small = 1e-4, near = .001;

/** `across`, `down` 은 격자의 가로와 세로 점 수다. 선이 지나는 1.5m 칸마다 그 칸을 자를 변들: `열 + 행 * across` → 변의 목록. 양쪽 높이가 같은 곳은 자르지 않는다. */
export function rimCells(rims, ground, [originX, originZ], pitch, across, down) {
  const cells = new Map();
  for (const { ring } of rims) for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], length = Math.hypot(bx - ax, bz - az);
    if (length < small) continue;
    const nx = (bz - az) / length * .01, nz = (ax - bx) / length * .01, edge = [ax, az, bx, bz];
    const count = Math.ceil(length / pitch), apart = part => { const x = ax + (bx - ax) * part, z = az + (bz - az) * part; return Math.abs(ground(x + nx, z + nz) - ground(x - nx, z - nz)); };
    let drop = 0;
    for (let step = 0; step < count; step++) drop = Math.max(drop, apart((step + .5) / count));
    if (drop < least) continue;
    const range = (p, q, origin, points) => [Math.max(0, Math.floor((Math.min(p, q) - near - origin) / pitch)), Math.min(points - 2, Math.floor((Math.max(p, q) + near - origin) / pitch))];
    const [west, east] = range(ax, bx, originX, across), [north, south] = range(az, bz, originZ, down);
    for (let row = north; row <= south; row++) for (let col = west; col <= east; col++) {
      const x = originX + col * pitch, z = originZ + row * pitch;
      const frame = [[x, z], [x, z + pitch], [x + pitch, z + pitch], [x + pitch, z]];
      // 선이 모서리만 스치는 칸도 담는다. 선 위의 격자점은 칸마다 제 쪽의 높이를 써야 한다.
      if (!inside(edge, frame) && !frame.some(corner => onRim([edge], ...corner))) continue;
      const key = col + row * across;
      if (cells.has(key)) cells.get(key).push(edge); else cells.set(key, [edge]);
    }
  }
  return cells;
}

const sideOf = ([ax, az, bx, bz], [x, z]) => ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az);

/** 변이 볼록한 조각의 안을 지나는지. 변을 조각의 변마다 잘라 남는 길이를 본다. */
function inside([ax, az, bx, bz], piece) {
  let from = 0, to = 1;
  for (let i = 0; i < piece.length; i++) {
    const p = piece[i], q = piece[(i + 1) % piece.length], line = [p[0], p[1], q[0], q[1]];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < small) continue;
    // 조각은 위에서 보아 안쪽이 음수인 차례로 적혀 있다.
    const a = sideOf(line, [ax, az]) + small, b = sideOf(line, [bx, bz]) + small;
    if (a >= 0 && b >= 0) return false;
    if (a >= 0) from = Math.max(from, a / (a - b)); else if (b >= 0) to = Math.min(to, a / (a - b));
  }
  return (to - from) * Math.hypot(bx - ax, bz - az) > small;
}

/** 볼록한 조각을 변들에서 잘라 낸 볼록한 조각들. 변이 안을 지나는 조각만 그 변을 이은 선에서 둘로 나눈다. */
export function rimPieces(piece, edges) {
  let pieces = [piece];
  for (const edge of edges) pieces = pieces.flatMap(each => {
    if (!inside(edge, each)) return [each];
    const left = [], right = [];
    each.forEach((p, i) => {
      const q = each[(i + 1) % each.length], a = sideOf(edge, p), b = sideOf(edge, q);
      if (a >= -small) left.push(p);
      if (a <= small) right.push(p);
      if (Math.abs(a) > small && Math.abs(b) > small && a * b < 0) { const t = a / (a - b), cut = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; left.push(cut); right.push(cut); }
    });
    return [left, right].filter(part => part.length > 2);
  });
  return pieces;
}

/** 점이 끊기는 선 위에 있는지. */
export const onRim = (edges, x, z) => edges.some(edge => {
  const [ax, az, bx, bz] = edge, t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2);
  return t > -small && t < 1 + small && Math.abs(sideOf(edge, [x, z])) < near;
});

/** 칸(`frame`)의 변 위에 놓인 점의 양쪽 이웃: 그 변의 모서리나, 끊기는 선이 그 변을 지나는 자리. 칸 안의 점이면 없다. */
export function besideCuts(frame, edges, x, z) {
  for (let i = 0; i < frame.length; i++) {
    const p = frame[i], q = frame[(i + 1) % frame.length], line = [p[0], p[1], q[0], q[1]], long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (Math.abs(sideOf(line, [x, z])) > near) continue;
    const along = point => ((point[0] - p[0]) * (q[0] - p[0]) + (point[1] - p[1]) * (q[1] - p[1])) / long, here = along([x, z]);
    let before = p, after = q;
    for (const [ax, az, bx, bz] of edges) {
      const a = sideOf(line, [ax, az]), b = sideOf(line, [bx, bz]);
      if (a * b > 0 || a === b) continue;
      const t = a / (a - b), cut = [ax + (bx - ax) * t, az + (bz - az) * t], at = along(cut);
      if (at > along(before) && at < here) before = cut;
      if (at < along(after) && at > here) after = cut;
    }
    return [before, after];
  }
  return undefined;
}
