// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { steps } from './span-ranks.js';

/** 격자의 칸(75m)을 가로세로 이만큼씩 모은 덩이가 화면 밖인지, 건물에 가렸는지 고르는 단위다. */
const side = 4;

/** 높이 자료 `heights`(한 변 `size`)를 `side` 칸씩 나눈 자리마다 가장 낮은 곳과 높은 곳. 이웃 자리와 만나는 줄도 넣는다. */
export function heightLots(heights, size) {
  const count = Math.ceil(size / side), low = new Float32Array(count * count).fill(Infinity), high = new Float32Array(count * count).fill(-Infinity);
  for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) {
    const lot = row * count + column;
    for (let z = row * side, south = Math.min(size - 1, z + side); z <= south; z++) for (let x = column * side, east = Math.min(size - 1, x + side); x <= east; x++) {
      const value = heights[z * size + x];
      if (value < low[lot]) low[lot] = value;
      if (value > high[lot]) high[lot] = value;
    }
  }
  return { side, count, low, high };
}

/** 한 변이 `count` 칸인 격자의 구간 목록(part-spans.js `chooseSpans`). `sort` 가 덩이마다 채운다. */
export function squareSpans(count) {
  const most = Math.ceil(count / side) ** 2;
  return { count: 0, start: new Uint32Array(most), sizes: new Uint32Array(most * steps), boxes: new Float32Array(most * 6), whole: true, beyond: true, drawn: 0 };
}

/** 먼 땅 격자에서 그릴 칸만 `into` 에 모으고 인덱스 수를 돌려준다. 격자의 가운데는 `middle` 이고 보는 지점은 거기서 반 칸 안에 있다.
 * 네 모서리가 다 선 조각 안이고 `inner` 보다 가까운 칸과, `outer` 보다 먼 칸을 뺀다. 나머지는 셰이더가 화소마다 가른다.
 * 칸은 덩이(`side`)끼리 이어 놓고 덩이마다 구간과 상자를 `spans` 에 적는다. 상자는 격자의 가운데에서 잰 자리이고, 높이는 `lots`(heightLots)에서 읽어 `sink` 만큼 내린다. `node` 는 격자 북서쪽 끝의 높이 자료 번호다. */
export function groundSquares(into, all, { count, pitch, middle: [mx, mz], cells, corner: [west, north], size, inner, outer, spans, lots, node, sink }) {
  const slack = Math.SQRT2 * pitch, half = count / 2;
  const stands = (x, z) => {
    const column = Math.floor((x - west) / size), row = Math.floor((z - north) / size);
    return column >= 0 && column < 5 && row >= 0 && row < 5 && (cells >> (row * 5 + column) & 1) === 1;
  };
  let used = 0, n = 0;
  for (let top = 0; top < count; top += side) for (let left = 0; left < count; left += side) {
    const from = used;
    for (let row = top; row < Math.min(count, top + side); row++) for (let column = left; column < Math.min(count, left + side); column++) take(row, column);
    if (used === from) continue;
    spans.start[n] = from; spans.sizes[n * steps] = used - from;
    const box = n++ * 6, { boxes } = spans;
    boxes[box] = (left - half) * pitch; boxes[box + 2] = (top - half) * pitch; boxes[box + 3] = boxes[box] + side * pitch; boxes[box + 5] = boxes[box + 2] + side * pitch;
    let low = Infinity, high = -Infinity;
    // 자료 밖의 칸은 가장자리의 높이를 읽는다.
    const lot = at => Math.max(0, Math.min(lots.count - 1, Math.floor(at / side)));
    for (let z = lot(node[1] + top); z <= lot(node[1] + top + side); z++) for (let x = lot(node[0] + left); x <= lot(node[0] + left + side); x++) {
      low = Math.min(low, lots.low[z * lots.count + x]); high = Math.max(high, lots.high[z * lots.count + x]);
    }
    boxes[box + 1] = low - sink; boxes[box + 4] = high - sink;
  }
  spans.count = n; spans.drawn = used;
  return used;
  function take(row, column) {
    const dx = (column + .5 - half) * pitch, dz = (row + .5 - half) * pitch, away = Math.sqrt(dx * dx + dz * dz);
    if (away - slack > outer) return;
    if (away + slack < inner) {
      const x = mx + dx, z = mz + dz, near = pitch / 2;
      if (stands(x - near, z - near) && stands(x + near, z - near) && stands(x - near, z + near) && stands(x + near, z + near)) return;
    }
    const from = (row * count + column) * 6;
    for (let i = 0; i < 6; i++) into[used++] = all[from + i];
  }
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
