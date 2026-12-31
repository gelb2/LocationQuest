// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 먼 물의 도형. 삼각형은 가까운 물과 같고, 자리, 높이, 물가 거리, 흐름이 모두 같은 꼭짓점을 색인 하나로 함께 쓴다. 꼭짓점과 셰이더는 가까운 물의 것이다.
import { ShaderMaterial } from 'three';
import { giveRooms, room, steps, takeRooms } from './span-ranks.js';

/** 한 번에 바꾸는 칸(m). 조건표의 물의 단위와 같다. */
const block = 64;
/** 한 걸음에 읽는 색인 수. */
const bulk = 12000;

const paints = new WeakMap();
/** 물의 재질에 먼 물의 재질을 붙인다. 셰이더 글과 값 묶음이 같은 객체라 프로그램이 늘지 않고, 거울과 빛과 시각도 함께 바뀐다. */
export function paintFarWater(material) {
  const { uniforms, vertexShader, fragmentShader, defines, lights, clipping, side } = material;
  const own = new ShaderMaterial({ name: 'Impostor water', uniforms, vertexShader, fragmentShader, defines, lights, clipping, side });
  material.addEventListener('dispose', () => own.dispose());
  paints.set(material, { kind: 'water', refresh() {}, fades: () => false, pick: () => own });
}
export const farWaterOf = material => paints.get(material);

/** 칸으로 나눈 물(part-spans.js)의 `spans` 뒤에 먼 물의 구간을 잇는다. `spans.far` 의 `from` 은 먼 구간이 시작하는 번호, `of` 는 가까운 칸마다 저를 대신하는 먼 구간, `on` 은 이번에 고른 먼 구간이다.
 * 서로 다른 꼭짓점 수가 줄지 않는 칸에는 먼 구간을 만들지 않는다. */
export function* farWaterSteps(geometry, spans) {
  const { bankDistance, current } = geometry.attributes;
  if (!bankDistance || !current) return;
  const store = takeRooms();
  try { yield* shareSteps(geometry, spans, store); } finally { giveRooms(store); }
}

/** 소수의 비트. 값이 완전히 같은지 이것으로 견준다. */
const bitsOf = ({ array }) => new Uint32Array(array.buffer, array.byteOffset, array.length);
/** 두 상자(최소 x, y, z와 최대 x, y, z)를 함께 감싸는 상자. */
const joined = (a, b) => a.map((value, k) => k < 3 ? Math.min(value, b[k]) : Math.max(value, b[k]));

function* shareSteps(geometry, spans, store) {
  const { position, bankDistance, current } = geometry.attributes, P = bitsOf(position), B = bitsOf(bankDistance), C = bitsOf(current);
  const near = geometry.index.array, total = near.length, n = B.length, { count } = spans;
  let size = 1024;
  while (size < n * 2) size *= 2;
  const mask = size - 1, table = room('water table', Uint32Array, size, store).fill(0, 0, size), shared = room('water shared', Uint32Array, total, store), mark = room('water mark', Uint32Array, n, store).fill(0, 0, n);

  /** 여섯 값이 모두 `v` 와 같은 꼭짓점 가운데 처음 본 것의 번호. */
  function first(v) {
    const p = v * 3, c = v * 2, x = P[p], y = P[p + 1], z = P[p + 2];
    let mixed = Math.imul(x, 0x9e3779b1);
    mixed = Math.imul(mixed ^ mixed >>> 15 ^ y, 0x85ebca6b);
    mixed = Math.imul(mixed ^ mixed >>> 15 ^ z, 0xc2b2ae35);
    let slot = (mixed ^ mixed >>> 15) & mask;
    for (; table[slot]; slot = slot + 1 & mask) {
      const u = table[slot] - 1, q = u * 3, d = u * 2;
      if (P[q] === x && P[q + 1] === y && P[q + 2] === z && B[u] === B[v] && C[d] === C[c] && C[d + 1] === C[c + 1]) return u;
    }
    table[slot] = v + 1;
    return v;
  }
  for (let i = 0; i < total;) {
    for (const end = Math.min(total, i + bulk); i < end; i++) shared[i] = first(near[i]);
    yield;
  }

  const blocks = new Map(), endOf = i => spans.start[i] + spans.sizes[i * steps];
  for (let i = 0; i < count; i++) {
    const v = near[spans.start[i]] * 3, key = Math.floor(position.array[v] / block) * 4096 + Math.floor(-position.array[v + 1] / block), box = Array.from(spans.boxes.subarray(i * 6, i * 6 + 6)), one = blocks.get(key);
    if (one) { one.cells.push(i); one.box = joined(one.box, box); } else blocks.set(key, { cells: [i], box });
  }
  // 64m 금에 걸친 작은 물을 한 도형으로 잇는다. 꼭짓점을 함께 쓰고, 합친 상자의 두 변이 64m를 넘지 않는 칸끼리만 잇는다.
  const lots = [...blocks.values()], pairs = new Set(), parent = lots.map((_, i) => i), rootOf = i => { while (parent[i] !== i) i = parent[i]; return i; };
  let done = 0;
  for (let number = 0; number < lots.length; number++) for (const i of lots[number].cells) {
    for (let k = spans.start[i], end = endOf(i); k < end; k++) {
      const v = shared[k], other = mark[v] - 1;
      if (other < 0) mark[v] = number + 1; else if (other !== number) pairs.add(other * lots.length + number);
    }
    if ((done += spans.sizes[i * steps]) > bulk) { done = 0; yield; }
  }
  for (const pair of pairs) {
    const a = rootOf(Math.floor(pair / lots.length)), b = rootOf(pair % lots.length), box = joined(lots[a].box, lots[b].box);
    if (a === b || Math.max(box[3] - box[0], box[5] - box[2]) > block) continue;
    lots[a].box = box; lots[a].cells.push(...lots[b].cells); lots[b].cells = []; parent[b] = a;
  }

  /** `corners` 에서 `cells` 가 쓰는 서로 다른 꼭짓점 수. 센 것에는 `stamp` 를 적는다. */
  function distinct(corners, cells, stamp) {
    let found = 0;
    for (const i of cells) for (let k = spans.start[i], end = endOf(i); k < end; k++) if (mark[corners[k]] !== stamp) { mark[corners[k]] = stamp; found++; }
    return found;
  }
  const kept = [];
  let used = 0, stamp = lots.length;
  for (const lot of lots) {
    const { cells } = lot;
    if (!cells.length) continue;
    const before = distinct(near, cells, ++stamp), after = distinct(shared, cells, ++stamp);
    if (after < before) {
      cells.sort((a, b) => a - b); kept.push(lot);
      for (const i of cells) used += spans.sizes[i * steps];
    }
    for (const i of cells) done += spans.sizes[i * steps];
    if (done > bulk) { done = 0; yield; }
  }
  if (!kept.length) return;

  const all = count + kept.length, start = new Uint32Array(all), sizes = new Uint32Array(all * steps), boxes = new Float32Array(all * 6), index = new near.constructor(total + used), of = new Uint16Array(count).fill(65535);
  start.set(spans.start); sizes.set(spans.sizes); boxes.set(spans.boxes); index.set(near);
  let at = total;
  kept.forEach(({ cells, box }, f) => {
    start[count + f] = at; boxes.set(box, (count + f) * 6);
    for (const i of cells) { of[i] = f; index.set(shared.subarray(spans.start[i], endOf(i)), at); at += spans.sizes[i * steps]; }
    sizes[(count + f) * steps] = at - start[count + f];
  });
  geometry.index.array = index; geometry.index.count = index.length;
  // 구간을 고르지 않고 통째로 그리는 길에서는 가까운 물만 나온다.
  geometry.setDrawRange(0, total);
  Object.assign(spans, { count: all, start, sizes, boxes, drawn: total, far: { from: count, of, on: new Uint8Array(kept.length) } });
}
