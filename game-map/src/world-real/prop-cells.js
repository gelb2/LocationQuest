// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 벽과 옥상 물건을 칸마다 나누고, 모형의 테두리와 그것을 대신할 상자를 잰다.
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';

/** 놓은 것 하나가 쓰는 칸 수: 자리 셋, 벽이 바라보는 각도, 폭과 높이의 배율, 색 번호. */
export const propStride = 7;
const stride = propStride, none = new Float32Array(0), { cell: cellSize } = drawRules().reach;
/** 나누는 동안 물건마다의 칸 번호를 적는 자리. 조각을 지을 때마다 다시 쓴다. */
let homes = new Uint16Array(4096);

/** 밑면이 없는 1m 상자. 먼 물건은 종류를 가리지 않고 이 상자 하나를 늘여 한 번에 그린다. */
export function unitBox() {
  const box = new THREE.BoxGeometry(), count = box.attributes.position.count, under = 3, shape = new THREE.BufferGeometry();
  shape.setAttribute('position', box.attributes.position);
  shape.setAttribute('normal', box.attributes.normal);
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  shape.setAttribute('thinCore', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  shape.setAttribute('thinReach', new THREE.BufferAttribute(new Float32Array(count * 3).fill(.5), 3));
  shape.setIndex([...box.index.array].filter((_, at) => Math.floor(at / 6) !== under));
  return shape;
}

/** 모형을 대신할 상자의 크기, 가운데, 색. 색은 모형의 면을 넓이만큼 섞은 값이고, `width` 는 둥근 통처럼 테두리보다 홀쭉한 것의 폭이다. */
export function solidOf(geometry, width) {
  const { position, color } = geometry.attributes, index = geometry.index?.array, corners = index?.length ?? position.count;
  const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3()), tone = [0, 0, 0];
  let area = 0;
  for (let i = 0; i < corners; i += 3) {
    const [u, v, w] = [0, 1, 2].map(k => index ? index[i + k] : i + k);
    a.fromBufferAttribute(position, u); b.fromBufferAttribute(position, v).sub(a); c.fromBufferAttribute(position, w).sub(a);
    const size = b.cross(c).length();
    area += size;
    for (let k = 0; k < 3; k++) tone[k] += size * color.array[u * color.itemSize + k];
  }
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return { size: [width ?? max.x - min.x, max.y - min.y, width ?? max.z - min.z], middle: [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2], tone: tone.map(sum => sum / area) };
}

/** 종류마다 모형의 테두리(가로와 깊이는 가운데에서 가장 먼 데까지, 세로는 가운데와 절반)와 대신할 상자. */
export function formOf(geometry, width) {
  const solid = solidOf(geometry, width), { min, max } = geometry.boundingBox;
  return { ...solid, wide: Math.max(-min.x, max.x), deep: Math.max(-min.z, max.z), centre: (min.y + max.y) / 2, half: (max.y - min.y) / 2 };
}

/** `lists`를 칸마다 나눈다. 칸마다 종류별 목록, 놓은 자리의 테두리(`box`), 모형까지 담은 상자(`hull`)를 돌려준다. `[east, south]`는 조각의 자리다. */
export function byCell(lists, [east, south], kinds, forms) {
  const cells = [], numbers = new Map();
  for (const [k, kind] of kinds.entries()) {
    const list = lists[kind] ?? none, count = list.length / stride, { wide, deep, centre, half } = forms[k];
    if (homes.length < count) homes = new Uint16Array(count * 1.5 | 0);
    let last = NaN, number = 0;
    for (let i = 0, at = 0; i < count; i++, at += stride) {
      list[at] += east;
      list[at + 2] += south;
      // 담긴 값(32비트)을 다시 읽는다. 더한 값 그대로 테두리를 재면 가장자리의 물건이 테두리 밖으로 나간다.
      const x = list[at], z = list[at + 2], key = Math.floor(x / cellSize) * 65536 + Math.floor(z / cellSize);
      if (key !== last) {
        last = key;
        number = numbers.get(key) ?? cells.length;
        if (number === cells.length) {
          numbers.set(key, number);
          cells.push({ lists: Object.fromEntries(kinds.map(each => [each, none])), box: [Infinity, Infinity, -Infinity, -Infinity],
            hull: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], held: 0, from: 0 });
        }
      }
      const cell = cells[homes[i] = number], { box, hull } = cell, long = wide * list[at + 4], angle = list[at + 3];
      // 벽 하나를 가로지르는 창턱과 난간은 벽 방향으로만 길다.
      const slim = long > 4, reachX = slim ? Math.abs(Math.sin(angle)) * long + deep : long + deep, reachZ = slim ? Math.abs(Math.cos(angle)) * long + deep : long + deep;
      const middle = list[at + 1] + centre * list[at + 5], tall = half * list[at + 5];
      cell.held++;
      if (x < box[0]) box[0] = x;
      if (z < box[1]) box[1] = z;
      if (x > box[2]) box[2] = x;
      if (z > box[3]) box[3] = z;
      if (x - reachX < hull[0]) hull[0] = x - reachX;
      if (middle - tall < hull[1]) hull[1] = middle - tall;
      if (z - reachZ < hull[2]) hull[2] = z - reachZ;
      if (x + reachX > hull[3]) hull[3] = x + reachX;
      if (middle + tall > hull[4]) hull[4] = middle + tall;
      if (z + reachZ > hull[5]) hull[5] = z + reachZ;
    }
    const sorted = new Float32Array(list.length);
    let start = 0;
    for (const cell of cells) {
      cell.from = start;
      if (cell.held) cell.lists[kind] = sorted.subarray(start, start += cell.held * stride);
      cell.held = 0;
    }
    for (let i = 0, read = 0; i < count; i++) {
      const cell = cells[homes[i]];
      for (let step = 0; step < stride; step++) sorted[cell.from++] = list[read++];
    }
  }
  return cells.map(({ lists: own, box, hull }) => ({ lists: own, box, hull, stages: undefined, seen: -1, alive: false, hidden: false }));
}
