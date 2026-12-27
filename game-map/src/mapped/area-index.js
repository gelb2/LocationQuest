import { containsAt } from './polygon-coverage.js';

const cell = 24;

/** Sorts boxes [west, north, east, south, item] into squares, so a point is compared with its neighbours only. */
export function boxIndex(boxes, side = cell) {
  const cells = new Map(), none = [];
  for (const box of boxes) {
    const [west, north, east, south] = box.slice(0, 4).map(value => Math.floor(value / side));
    for (let row = north; row <= south; row++) for (let col = west; col <= east; col++) {
      const key = col * 4096 + row;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(box);
    }
  }
  return (x, z) => cells.get(Math.floor(x / side) * 4096 + Math.floor(z / side)) ?? none;
}

export function boxOf({ ring }, reach = 0) {
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  for (const [x, z] of ring) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    north = Math.min(north, z);
    south = Math.max(south, z);
  }
  return [west - reach, north - reach, east + reach, south + reach];
}

/** Finds the shape under a point. 도형의 상자와 칸은 숫자 배열 셋에 담는다. 조각마다 색인을 열 개 넘게 만들어서 도형마다 배열을 두면 버린 메모리가 쌓인다. */
export function areaIndex(shapes) {
  const count = shapes.length, boxes = new Float64Array(count * 4);
  let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  for (let i = 0; i < count; i++) {
    const { ring } = shapes[i];
    let w = Infinity, n = Infinity, e = -Infinity, s = -Infinity;
    for (let k = 0; k < ring.length; k++) {
      const x = ring[k][0], z = ring[k][1];
      if (x < w) w = x;
      if (x > e) e = x;
      if (z < n) n = z;
      if (z > s) s = z;
    }
    boxes[i * 4] = w; boxes[i * 4 + 1] = n; boxes[i * 4 + 2] = e; boxes[i * 4 + 3] = s;
    if (w < west) west = w;
    if (e > east) east = e;
    if (n < north) north = n;
    if (s > south) south = s;
  }
  if (!(east >= west && south >= north)) return () => undefined;
  // 넓은 범위는 칸을 두 배씩 키워 칸 수를 묶는다.
  let side = cell, wide, tall;
  for (;; side *= 2) {
    wide = Math.floor((east - west) / side) + 1;
    tall = Math.floor((south - north) / side) + 1;
    if (wide * tall <= 65536) break;
  }
  const from = new Uint32Array(wide * tall + 1), column = x => Math.floor((x - west) / side), row = z => Math.floor((z - north) / side);
  const each = visit => {
    for (let i = 0; i < count; i++) {
      const c1 = column(boxes[i * 4 + 2]), r1 = row(boxes[i * 4 + 3]);
      for (let r = row(boxes[i * 4 + 1]); r <= r1; r++) for (let c = column(boxes[i * 4]); c <= c1; c++) visit(r * wide + c, i);
    }
  };
  each(at => { from[at + 1]++; });
  for (let i = 0; i < wide * tall; i++) from[i + 1] += from[i];
  const items = new Uint32Array(from[wide * tall]);
  // 뒤에서부터 채우면 자리표를 따로 두지 않고도 각 칸이 넣은 차례를 지킨다.
  for (let i = count - 1; i >= 0; i--) {
    const r0 = row(boxes[i * 4 + 1]), c0 = column(boxes[i * 4]);
    for (let r = row(boxes[i * 4 + 3]); r >= r0; r--) for (let c = column(boxes[i * 4 + 2]); c >= c0; c--) items[--from[r * wide + c + 1]] = i;
  }
  return (x, z) => {
    if (!(x >= west && x <= east && z >= north && z <= south)) return undefined;
    const at = row(z) * wide + column(x) + 1, end = at < from.length - 1 ? from[at + 1] : items.length;
    for (let k = from[at]; k < end; k++) {
      const i = items[k], b = i * 4;
      if (x >= boxes[b] && x <= boxes[b + 2] && z >= boxes[b + 1] && z <= boxes[b + 3] && containsAt(shapes[i], x, z)) return shapes[i];
    }
    return undefined;
  };
}
