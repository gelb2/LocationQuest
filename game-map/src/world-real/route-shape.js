// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 걷는 길의 띠. 꼭짓점은 3m마다 한 줄씩 한 벌만 두고, 단계마다 어느 줄을 이을지만 다르게 고른다.
import { Color } from 'three';
import { wayHeights } from '../mapped/road-height.js';

/** 어두운 테두리와 노란 가운데의 너비 절반(m). */
export const edge = 1.75, core = 1.25;
export const dark = new Color('#172c31'), bright = new Color('#fac84d');
/** 한 칸의 줄 사이 수. 48m다. 칸마다 화면 밖, 건물에 가림, 단계를 따로 본다. */
const cellSteps = 16;
/** 줄을 솎아도 띠의 두 가장자리가 어긋나지 않는 폭(m). 단계가 바뀌는 자리에서 그림의 반 화소보다 작다. 테두리의 폭 3.5m가 68화소면 1m가 19화소, 여유까지 넣은 10.75화소면 3.1화소다. */
const slack = [0, .015, .16];

/** 줄 `a` 와 `b` 를 곧게 이었을 때 그 사이의 줄이 벗어나는 가장 먼 거리와 그 줄. */
function farthest(places, a, b) {
  let worst = 0, at = -1;
  for (let i = a + 1; i < b; i++) for (const side of [0, 3]) {
    const from = a * 12 + side, to = b * 12 + side, here = i * 12 + side;
    const dx = places[to] - places[from], dy = places[to + 1] - places[from + 1], dz = places[to + 2] - places[from + 2];
    const x = places[here] - places[from], y = places[here + 1] - places[from + 1], z = places[here + 2] - places[from + 2];
    const share = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1))), off = Math.hypot(x - dx * share, y - dy * share, z - dz * share);
    if (off > worst) { worst = off; at = i; }
  }
  return [worst, at];
}
/** 두 끝의 줄은 늘 남긴다. 그래야 단계가 다른 이웃 칸과 이어진다. */
function thinned(places, a, b, most) {
  const [worst, at] = farthest(places, a, b);
  return worst > most ? [...thinned(places, a, at, most), ...thinned(places, at, b, most).slice(1)] : [a, b];
}

/** `points` 를 잇는 띠. `places` 와 `colors` 는 줄마다 꼭짓점 넷(테두리 둘, 가운데 둘), `across` 는 임포스터가 색을 가르는 자리다.
 * `cells` 의 `rows` 는 단계마다 이을 줄이고 `box` 는 그 칸의 네모(낮은 쪽 셋, 높은 쪽 셋)다. */
export function routeShape(points, levels, scale) {
  const even = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let step = i === 1 ? 0 : 1; step <= steps; step++) even.push([a[0] + (b[0] - a[0]) * step / steps, a[1] + (b[1] - a[1]) * step / steps]);
  }
  const heights = wayHeights(even, levels), count = even.length, places = new Float32Array(count * 12), colors = new Float32Array(count * 12), across = new Float32Array(count * 4);
  even.forEach(([x, z], i) => {
    const before = even[Math.max(0, i - 1)], after = even[Math.min(count - 1, i + 1)], length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    [[edge, 0, dark], [core, .06, bright]].forEach(([half, lift, color], strip) => {
      const nx = (after[1] - before[1]) / length * half * scale, nz = -(after[0] - before[0]) / length * half * scale, y = heights[i] + .3 + lift, at = i * 12 + strip * 6;
      places.set([x + nx, y, z + nz, x - nx, y, z - nz], at);
      color.toArray(colors, at); color.toArray(colors, at + 3);
      across.set([half / edge, -half / edge], i * 4 + strip * 2);
    });
  });
  const cells = [];
  for (let from = 0; from < count - 1; from += cellSteps) {
    const to = Math.min(count - 1, from + cellSteps), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = from * 12; k < (to + 1) * 12; k++) { const side = k % 3; box[side] = Math.min(box[side], places[k]); box[side + 3] = Math.max(box[side + 3], places[k]); }
    cells.push({ box, rows: slack.map(most => most ? thinned(places, from, to, most) : Array.from({ length: to - from + 1 }, (_, i) => from + i)) });
  }
  return { places, colors, across, cells, count };
}

/** 줄 `rows` 를 잇는 삼각형의 번호를 `into` 의 `at` 부터 적고 다음 자리를 준다. `strip` 은 0 이 테두리, 1 이 가운데다. */
export function strips(rows, strip, into, at) {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1] * 4 + strip * 2, c = rows[i] * 4 + strip * 2;
    into[at] = a; into[at + 1] = c; into[at + 2] = a + 1; into[at + 3] = a + 1; into[at + 4] = c; into[at + 5] = c + 1;
    at += 6;
  }
  return at;
}
