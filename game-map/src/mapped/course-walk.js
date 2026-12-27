// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
import { cell, cost } from './course-grid.js';

const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** 값이 가장 작은 것부터 꺼내는 줄. */
function makeHeap() {
  const keys = [], items = [];
  return {
    get size() { return keys.length; },
    push(key, item) {
      let at = keys.length;
      while (at > 0) { const up = (at - 1) >> 1; if (keys[up] <= key) break; keys[at] = keys[up]; items[at] = items[up]; at = up; }
      keys[at] = key; items[at] = item;
    },
    pop() {
      const item = items[0], key = keys.pop(), last = items.pop(), size = keys.length;
      if (size) {
        let at = 0;
        for (;;) { let down = at * 2 + 1; if (down >= size) break; if (down + 1 < size && keys[down + 1] < keys[down]) down++; if (keys[down] >= key) break; keys[at] = keys[down]; items[at] = items[down]; at = down; }
        keys[at] = key; items[at] = last;
      }
      return item;
    },
  };
}

/** 차도나 길로 이어진 칸 가운데 가장 넓은 덩어리. 담 안에 따로 있는 길은 빠진다. `off` 를 주면 길 밖으로 이어진 칸도 든다. */
export function mainStreets({ cols, rows, values }, off = false) {
  // 두 길 끝이 8m 안에서 떨어져 있으면 이어진 것으로 본다.
  let near = Uint8Array.from(values, value => value > 0 && (off || value !== cost.off) ? 1 : 0);
  for (let turn = 0; turn < 2; turn++) near = near.map((value, at) => value || values[at] && steps.some(([dc, dr]) => near[at + dc + dr * cols]) ? 1 : 0);
  const group = new Int32Array(values.length), stack = [], open = index => near[index] > 0;
  let best = 0, most = 0, name = 0;
  for (let start = 0; start < values.length; start++) {
    if (group[start] || !open(start)) continue;
    let size = 0;
    group[start] = ++name; stack.push(start);
    while (stack.length) {
      const at = stack.pop(), col = at % cols, row = Math.floor(at / cols);
      size++;
      for (const [dc, dr] of steps) {
        const c = col + dc, r = row + dr, next = r * cols + c;
        if (c < 0 || r < 0 || c >= cols || r >= rows || group[next] || !open(next)) continue;
        group[next] = name; stack.push(next);
      }
    }
    if (size > most) [best, most] = [name, size];
  }
  return index => group[index] === best;
}

/** 이어진 길이나 보도에서 가장 가까운 칸. */
export function nearestWalk(grid, [x, z], joined, most = cost.lane, reach = 200) {
  let best, gap = reach;
  for (let index = 0; index < grid.values.length; index++) {
    if (!joined(index) || grid.values[index] > most) continue;
    const point = grid.point(index), away = Math.hypot(point[0] - x, point[1] - z);
    if (away < gap) [best, gap] = [point, away];
  }
  return best && { point: best, gap };
}

/** 두 자리 사이에서 값이 가장 작은 길의 칸들. */
export function cheapest(grid, from, to) {
  const { cols, rows, values } = grid, start = grid.index(...from), end = grid.index(...to);
  const total = new Float64Array(values.length).fill(Infinity), back = new Int32Array(values.length).fill(-1), done = new Uint8Array(values.length), heap = makeHeap();
  const [ex, ez] = [end % cols, Math.floor(end / cols)], left = index => Math.hypot(index % cols - ex, Math.floor(index / cols) - ez) * cell;
  total[start] = 0; heap.push(left(start), start);
  while (heap.size) {
    const now = heap.pop();
    if (now === end) break;
    if (done[now]) continue;
    done[now] = 1;
    const col = now % cols, row = Math.floor(now / cols);
    for (const [dc, dr] of steps) {
      const c = col + dc, r = row + dr, next = r * cols + c;
      if (c < 0 || r < 0 || c >= cols || r >= rows || !values[next] || done[next]) continue;
      if (dc && dr && (!values[row * cols + c] || !values[r * cols + col])) continue;
      const sum = total[now] + Math.hypot(dc, dr) * cell * (values[now] + values[next]) / 2;
      if (sum < total[next]) { total[next] = sum; back[next] = now; heap.push(sum + left(next), next); }
    }
  }
  if (back[end] < 0 && start !== end) return undefined;
  const path = [];
  for (let at = end; at >= 0; at = back[at]) path.push(at);
  return path.reverse().map(grid.point);
}

/** 곧게 가는 값. 막힌 칸을 지나면 무한대다. */
function straight(grid, a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), parts = Math.max(1, Math.ceil(length / (cell / 8)));
  let sum = 0;
  for (let i = 0; i <= parts; i++) {
    const value = grid.at(a[0] + (b[0] - a[0]) * i / parts, a[1] + (b[1] - a[1]) * i / parts);
    if (!value) return Infinity;
    sum += value;
  }
  return sum / (parts + 1) * length;
}

/** 칸의 계단을 편다. 펴서 더 비싼 칸을 지나게 되면 펴지 않는다. */
export function smooth(grid, points) {
  const out = [points[0]];
  for (let at = 0; at < points.length - 1;) {
    let next = at + 1, walked = 0;
    for (let i = at + 1; i < Math.min(points.length, at + 120); i++) {
      walked += straight(grid, points[i - 1], points[i]);
      if (straight(grid, points[at], points[i]) <= walked + .01) next = i;
    }
    out.push(points[next]); at = next;
  }
  return out;
}

/** 선이 길 밖과 차도를 지나는 미터. 산책로는 한 칸 너비로 칠하므로 옆 칸이 길이면 길 위로 본다. */
export function strayed(grid, line) {
  const beside = (x, z) => [-cell, 0, cell].some(dx => [-cell, 0, cell].some(dz => { const value = grid.at(x + dx, z + dz); return value > 0 && value <= cost.surface; }));
  let off = 0, road = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az), parts = Math.max(1, Math.ceil(length));
    for (let part = 0; part < parts; part++) {
      const share = (part + .5) / parts, x = ax + (bx - ax) * share, z = az + (bz - az) * share, value = grid.at(x, z);
      if (value === cost.road) road += length / parts;
      else if ((!value || value === cost.off) && !beside(x, z)) off += length / parts;
    }
  }
  return { off, road };
}
