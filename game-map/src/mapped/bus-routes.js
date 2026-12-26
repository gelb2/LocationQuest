// 정본: [시내버스](../../../SKY-ADS-CANON.md#시내버스)
// 시내버스가 다니는 길. 서울에서 가장 넓은 길(primary)만 고르고, 조각의 한 끝에서 다른 끝까지 이어지는 것만 쓴다.
import { keep } from './region-box.js';

const { abs, floor, hypot, max, min } = Math;
/** 차로 하나만큼(m) 오른쪽으로 비켜 달린다. 길을 나누는 간격(m)은 굽은 길과 비탈을 따라가는 촘촘함이다. */
const lane = 3.2, step = 8, shortest = 420;
const span = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
const way = (a, b) => { const length = span(a, b) || 1; return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]; };
const nameOf = point => point[0].toFixed(1) + ',' + point[1].toFixed(1);

/** 갈라지고 만나는 자리에서 끊긴 선을 가는 쪽으로 잇는다. 이름이 같은 길을 먼저 고르고, 45도 넘게 꺾이면 잇지 않는다. */
function chains(lines) {
  const starts = new Map(), taken = new Uint8Array(lines.length);
  lines.forEach(({ line }, i) => { const key = nameOf(line[0]), list = starts.get(key); if (list) list.push(i); else starts.set(key, [i]); });
  const follow = lines.map(({ line, name }, i) => {
    const [ax, az] = way(line.at(-2), line.at(-1));
    let best = -1, most = 0;
    for (const j of starts.get(nameOf(line.at(-1))) ?? []) {
      const [bx, bz] = way(lines[j].line[0], lines[j].line[1]), along = ax * bx + az * bz, score = along + (lines[j].name === name ? 1 : 0);
      if (j !== i && along > .7 && score > most) { most = score; best = j; }
    }
    return best;
  });
  for (const j of follow) if (j >= 0) taken[j] = 1;
  return lines.flatMap(({ line }, i) => {
    if (taken[i]) return [];
    const points = [...line], seen = new Set([i]);
    for (let j = follow[i]; j >= 0 && !seen.has(j); j = follow[j]) { seen.add(j); points.push(...lines[j].line.slice(1)); }
    return [points];
  });
}

/** 고른 간격의 점으로 다시 나누고 꺾인 자리를 둥글린 뒤 오른쪽 차로로 옮긴다. */
function laid(points) {
  const marks = [0];
  for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + span(points[i], points[i - 1]));
  const count = max(2, Math.round(marks.at(-1) / step)), even = [];
  for (let k = 0, i = 1; k <= count; k++) {
    const at = marks.at(-1) * k / count;
    while (i < marks.length - 1 && marks[i] < at) i++;
    const t = (at - marks[i - 1]) / (marks[i] - marks[i - 1] || 1);
    even.push([points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t]);
  }
  const soft = even.map((point, i) => i && i < even.length - 1 ? point.map((value, k) => (even[i - 1][k] + value * 2 + even[i + 1][k]) / 4) : point);
  return soft.map(([x, z], i) => { const [dx, dz] = way(soft[max(0, i - 1)], soft[min(soft.length - 1, i + 1)]); return [x - dz * lane, z + dx * lane]; });
}

/** 마주 오는 차로의 선이 왼쪽 8~45m 에 따로 있는 길인가. 없으면 선 하나가 두 방향을 함께 나타낸다. */
function divided(points, lines) {
  let found = 0, asked = 0;
  for (let i = floor(points.length / 8); i < points.length - 1; i += max(1, floor(points.length / 4))) {
    asked++;
    const [x, z] = points[i], [dx, dz] = way(points[i], points[i + 1]);
    if (lines.some(({ line }) => line.some((from, k) => {
      if (!k) return false;
      const [ax, az] = line[k - 1], [bx, bz] = way(line[k - 1], from), t = max(0, min(span(line[k - 1], from), (x - ax) * bx + (z - az) * bz)), gx = ax + bx * t - x, gz = az + bz * t - z, left = gx * dz - gz * dx;
      return bx * dx + bz * dz < -.7 && left > 5 && left < 45 && abs(gx * dx + gz * dz) < 12;
    }))) found++;
  }
  return found * 2 >= asked;
}

/** 버스가 다니는 길 선. 둘씩 짝이고(마주 오는 차로), `empty` 는 짝을 맞추려고 넣은 길이라 버스를 세우지 않는다. */
export function busRoutes({ mobility, manifest: { bounds: [west, north, east, south] } }) {
  const lines = mobility.roads.filter(road => road.role === 'primary').flatMap(({ name, centerlines }) => (centerlines ?? []).filter(line => line.length > 1).map(line => ({ name, line })));
  const atEdge = ([x, z]) => min(x - west, east - x, z - north, south - z) < keep / 2;
  return chains(lines).filter(points => atEdge(points[0]) && atEdge(points.at(-1)) && span(points[0], points.at(-1)) > shortest).flatMap(points => {
    const road = laid(points);
    return [{ points: road }, { points: laid(points.toReversed()), empty: divided(laid(points), lines) }];
  });
}
