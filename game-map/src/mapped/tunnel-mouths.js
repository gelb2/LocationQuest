// 정본: [계단·사면·터널 입구](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
import { containsPoint } from './polygon-coverage.js';
import { coversRoad, recordsOf } from './street-records-of.js';

export const along = path => path.slice(1).reduce((sum, [x, z], index) => sum + Math.hypot(x - path[index][0], z - path[index][1]), 0);
export const closed = ring => ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring : [...ring, ring[0]];

/** A path cut into `count` equal parts. */
export function evenly(path, count) {
  const total = along(path), out = [path[0]];
  let walked = 0, index = 1;
  for (let part = 1; part < count; part++) {
    const want = total * part / count;
    for (;;) {
      const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (walked + length >= want || index === path.length - 1) { const t = length ? Math.min(1, (want - walked) / length) : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); break; }
      walked += length;
      index++;
    }
  }
  return [...out, path.at(-1)];
}

/** The two long sides of a strip's outline, from one end to the other. Its ends are the pair of sides between which the strip is nowhere wide: the widest of twelve lines across it is the shortest. */
export function tubeSides(outline) {
  const ring = closed(outline).slice(0, -1), count = ring.length, side = index => Math.hypot(ring[(index + 1) % count][0] - ring[index][0], ring[(index + 1) % count][1] - ring[index][1]);
  const run = (from, to) => { const path = []; for (let index = from; ; index = (index + 1) % count) { path.push(ring[index]); if (index === to) return path; } };
  let best;
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
    const left = run((i + 1) % count, j), right = run((j + 1) % count, i).toReversed();
    if (left.length < 2 || right.length < 2) continue;
    const [a, b] = [evenly(left, 12), evenly(right, 12)], score = Math.max(...a.map((point, at) => Math.hypot(point[0] - b[at][0], point[1] - b[at][1]))) + (side(i) + side(j)) * .05;
    if (!best || score < best.score) best = { score, left, right };
  }
  return best;
}

/** 입구에서 안으로 이만큼은 내벽을 짓고 그 자리의 땅을 길 높이로 판다. */
export const mouthDeep = 14;
// 땅은 1.5m 격자로 그린다. 파낸 자리의 비탈이 내벽 안으로 들어오지 않게 한 칸을 더 판다.
export const besideCut = 1.8;

const known = new WeakMap();

/** 밖에서 볼 때 앞벽의 앞면이 보이도록 두 벽의 순서를 맞춘다. */
function facing(left, right) {
  const [a, b] = [left[0], right[0]], [p, q] = [left, right].map(path => evenly(path, 8)[1]), inward = [(p[0] + q[0] - a[0] - b[0]) / 2, (p[1] + q[1] - a[1] - b[1]) / 2];
  return (b[0] - a[0]) * inward[1] - (b[1] - a[1]) * inward[0] < 0 ? [left, right] : [right, left];
}

/** 외곽의 끝이 뾰족하거나 옆굴로 벌어진 만큼 걷어 내, 보통 폭이 시작되는 자리를 입구로 삼는다. 30m 안에 그런 자리가 없으면 입구를 내지 않는다. */
function squared(left, right) {
  const count = Math.max(2, Math.ceil(Math.max(along(left), along(right)) / 2)), [a, b] = [evenly(left, count), evenly(right, count)];
  const widths = a.map((p, index) => Math.hypot(p[0] - b[index][0], p[1] - b[index][1])), usual = widths.toSorted((p, q) => p - q)[widths.length >> 1];
  const from = widths.findIndex(wide => wide > usual * .7 && wide < usual * 1.4);
  return usual < 4 || usual > 45 || from < 0 || from > 15 || a.length - from < 5 ? undefined : [a.slice(from), b.slice(from)];
}

/** 두 굴을 외곽 하나로 적은 기록은 굴을 둘로 나눈다. */
function tubes(left, right) {
  const wide = Math.hypot(left[0][0] - right[0][0], left[0][1] - right[0][1]);
  if (wide <= 22) return [[left, right]];
  const line = t => left.map((p, index) => [p[0] + (right[index][0] - p[0]) * t, p[1] + (right[index][1] - p[1]) * t]), gap = .8 / wide;
  return [[left, line(.5 - gap)], [line(.5 + gap), right]];
}

/** 산 터널의 입구: 조각 경계에서 잘리지 않은 끝마다 하나. `left`와 `right`는 입구에서 안으로 들어가는 두 벽이다. */
export function tunnelMouths(data, half = 480) {
  if (known.has(data)) return known.get(data);
  const cut = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > half - .5, found = [];
  for (const row of recordsOf(data)) {
    if (row.role !== 'tunnel_area' || coversRoad(row)) continue;
    const sides = tubeSides(row.ring);
    const ends = !sides ? [] : [[sides.left, sides.right], [sides.left.toReversed(), sides.right.toReversed()]].filter(([left, right]) => !cut(left[0]) || !cut(right[0]));
    found.push({ row, sides, ends: ends.map(end => squared(...end)).filter(Boolean).flatMap(end => tubes(...facing(...end))).map(([left, right]) => ({ left, right, deep: Math.min(mouthDeep, along(left) * .95 / ends.length) })) });
  }
  known.set(data, found);
  return found;
}

/** 입구 안쪽의 땅을 입구 앞 길 높이로 판 땅. 낮은 땅은 그대로 둔다. `boxes`는 촘촘히 그릴 자리다. */
export function tunnelCut(data, ground, road = ground) {
  const cuts = [];
  for (const { ends } of tunnelMouths(data)) for (const { left, right, deep } of ends) {
    const [a, b] = [left[0], right[0]], floor = Math.min(road(...a), road(...b)) - .15;
    const [inner, outer] = [left, right].map(path => evenly(path, Math.max(2, Math.ceil(along(path) / 2))).filter((_, index, all) => index * along(path) / (all.length - 1) <= deep + 2.2));
    const rows = Math.min(inner.length, outer.length);
    if (rows < 2) continue;
    const wide = (p, q) => { const w = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / w * besideCut, (q[1] - p[1]) / w * besideCut]; return [[p[0] - u[0], p[1] - u[1]], [q[0] + u[0], q[1] + u[1]]]; };
    const pairs = Array.from({ length: rows }, (_, index) => wide(inner[index], outer[index]));
    // 앞벽 아래로 비탈이 걸치지 않게 입구 앞 2m도 함께 판다.
    pairs.unshift(pairs[0].map((p, side) => { const q = pairs[1][side], w = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / w * 2, p[1] + (p[1] - q[1]) / w * 2]; }));
    const ring = closed([...pairs.map(pair => pair[0]), ...pairs.map(pair => pair[1]).toReversed()]), xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z);
    cuts.push({ floor, area: { ring, holes: [] }, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
  }
  if (!cuts.length) return { surface: ground, boxes: [] };
  return {
    boxes: cuts.map(({ box: [west, north, east, south] }) => [west - 3, north - 3, east + 3, south + 3]),
    surface(x, z) {
      let y = ground(x, z);
      for (const { floor, area, box } of cuts) if (y > floor && x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3] && containsPoint(area, [x, z])) y = floor;
      return y;
    },
  };
}
