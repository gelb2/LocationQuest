// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { steps } from './span-ranks.js';

/** 격자의 칸(75m)을 가로세로 이만큼씩 모은 덩이가 화면 밖인지, 건물에 가렸는지 고르는 단위다. */
export const side = 4;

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

/** 높이 자료의 가로 `west`~`east` 번째, 세로 `north`~`south` 번째 줄이 든 자리의 가장 낮은 곳과 높은 곳을 `sink` 만큼 내려 `boxes` 의 `box` 번째 상자에 적는다. 자료 밖은 가장자리의 높이를 읽는다. */
export function writeHeights(lots, west, north, east, south, boxes, box, sink) {
  const last = lots.count - 1, left = Math.max(0, Math.min(last, Math.floor(west / side))), right = Math.max(0, Math.min(last, Math.floor(east / side))), bottom = Math.max(0, Math.min(last, Math.floor(south / side)));
  let low = Infinity, high = -Infinity;
  for (let z = Math.max(0, Math.min(last, Math.floor(north / side))); z <= bottom; z++) for (let x = left; x <= right; x++) {
    low = Math.min(low, lots.low[z * lots.count + x]); high = Math.max(high, lots.high[z * lots.count + x]);
  }
  boxes[box + 1] = low - sink; boxes[box + 4] = high - sink;
}

/** 한 변이 `count` 칸인 격자의 구간 목록(part-spans.js `chooseSpans`). `groundSquares` 가 덩이마다 채운다. `most` 는 담을 수 있는 구간의 수다. */
export function squareSpans(count, most = Math.ceil(count / side) ** 2) {
  return { count: 0, start: new Uint32Array(most), sizes: new Uint32Array(most * steps), boxes: new Float32Array(most * 6), whole: true, beyond: true, drawn: 0 };
}

/** 먼 땅 격자에서 그릴 칸만 `into` 에 모으고 인덱스 수를 돌려준다. 격자의 가운데는 `middle` 이고 보는 지점은 거기서 반 칸 안에 있다.
 * 네 모서리가 다 선 조각 안이고 `hole`(격자의 가운데에서 잰 x, z)에서 `inner` 보다 가까운 칸과, `outer` 보다 먼 칸을 뺀다. 나머지는 셰이더가 화소마다 가른다.
 * 칸은 덩이(`side`)끼리 이어 놓고 덩이마다 구간과 상자를 `spans` 에 적는다. 상자는 격자의 가운데에서 잰 자리이고, 높이는 `lots`(heightLots)에서 읽어 `sink` 만큼 내린다. `node` 는 격자 북서쪽 끝의 높이 자료 번호다. */
export function groundSquares(into, all, { count, pitch, middle: [mx, mz], cells, corner: [west, north], size, inner, outer, hole: [hx, hz] = [0, 0], spans, lots, node, sink }) {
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
    writeHeights(lots, node[0] + left, node[1] + top, node[0] + left + side, node[1] + top + side, boxes, box, sink);
  }
  spans.count = n; spans.drawn = used;
  return used;
  function take(row, column) {
    const dx = (column + .5 - half) * pitch, dz = (row + .5 - half) * pitch, away = Math.sqrt(dx * dx + dz * dz);
    if (away - slack > outer) return;
    if (Math.hypot(dx - hx, dz - hz) + slack < inner) {
      const x = mx + dx, z = mz + dz, near = pitch / 2;
      if (stands(x - near, z - near) && stands(x + near, z - near) && stands(x - near, z + near) && stands(x + near, z + near)) return;
    }
    const from = (row * count + column) * 6;
    for (let i = 0; i < 6; i++) into[used++] = all[from + i];
  }
}
