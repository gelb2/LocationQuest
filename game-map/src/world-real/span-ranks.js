// 정본: [묶음과 단계](../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
// 삼각형마다 화면에서 몇 화소가 될 때까지 남길지 정한다. 붙어 있는 덩어리의 폭과 그 안의 면의 폭을 잰다.

/** 단계마다 빼는 폭(m)과 단계 수. 0단계는 모두 그린다. */
export const steps = 16;
const least = .008, ratio = 1.45;
export const widthOf = level => level ? least * ratio ** level : 0;
/** 화면에서 `width` m 보다 좁은 것을 빼는 단계. */
export const levelFor = width => width <= least ? 0 : Math.min(steps - 1, Math.floor(Math.log(width / least) / Math.log(ratio)));

// 묶는 동안만 쓰는 자리. 조각마다 새로 잡지 않는다.
const scratch = {};
/** 중간에 쉬는 일은 저마다 제 자리를 빌린다. 쉬는 사이에 다른 묶기나 장식 칸을 나누는 일(detail-range/squares.js)이 `scratch` 를 덮어쓴다. 자리는 겹쳐 도는 일의 수만큼만 생긴다. */
const spareRooms = [];
export const takeRooms = () => spareRooms.pop() ?? {};
export const giveRooms = store => { spareRooms.push(store); };
export function room(name, Type, length, store = scratch) {
  if (!store[name] || store[name].length < length) store[name] = new Type(Math.ceil(length * 1.25));
  return store[name];
}
let bits, bitsOf;
const asBits = array => { if (bitsOf !== array) { bitsOf = array; bits = new Int32Array(array.buffer, array.byteOffset, array.length); } return bits; };

/** 자리가 같은 꼭짓점의 대표 번호를 `same` 에 적는 일. 부르면 `from` 부터 `to` 까지 적는다. */
function meeting(position, first, count, same, store) {
  let size = 1024;
  while (size < count * 2) size *= 2;
  const table = room('table', Int32Array, size, store).fill(-1, 0, size), mask = size - 1;
  return (from, to) => {
    const whole = asBits(position);
    for (let v = first + from; v < first + to; v++) {
      const a = whole[v * 3], b = whole[v * 3 + 1], c = whole[v * 3 + 2];
      let at = Math.imul(Math.imul(Math.imul(a, 0x9e3779b1) ^ b, 0x85ebca6b) ^ c, 0xc2b2ae35);
      at = (at ^ at >>> 15) & mask;
      for (;;) {
        const other = table[at];
        if (other < 0) { table[at] = v; same[v - first] = v - first; break; }
        if (whole[other * 3] === a && whole[other * 3 + 1] === b && whole[other * 3 + 2] === c) { same[v - first] = other - first; break; }
        at = at + 1 & mask;
      }
    }
  };
}

function rootOf(parent, i) {
  while (parent[i] !== i) i = parent[i] = parent[parent[i]];
  return i;
}

/** 단계를 정하는 일을 차례로 `[길이, (from, to) => …]` 로 내놓는다. 앞일을 끝까지 한 뒤에 다음 일을 받는다. */
function* rankWork(position, first, count, corners, from, total, kept, sealed, store) {
  const parent = room('parent', Int32Array, count, store), triangles = total / 3;
  yield [count, meeting(position, first, count, parent, store)];
  yield [triangles, (t, end) => {
    for (let i = from + t * 3; i < from + end * 3; i += 3) {
      const a = rootOf(parent, corners[i] - first), b = rootOf(parent, corners[i + 1] - first), c = rootOf(parent, corners[i + 2] - first), low = Math.min(a, b, c);
      parent[a] = parent[b] = parent[c] = low;
    }
  }];
  // 덩어리마다 가장 먼 두 점을 잇는 축과, 그 축에서 가장 먼 점까지의 거리.
  const near = room('near', Int32Array, count, store).fill(-1, 0, count), far = room('far', Int32Array, count, store), reach = room('reach', Float64Array, count, store).fill(-1, 0, count);
  const apart = (u, v) => { const p = (first + u) * 3, q = (first + v) * 3, x = position[p] - position[q], y = position[p + 1] - position[q + 1], z = position[p + 2] - position[q + 2]; return x * x + y * y + z * z; };
  yield [count, (v, end) => {
    for (; v < end; v++) {
      const root = parent[v] = rootOf(parent, v);
      if (near[root] < 0) near[root] = v;
      const d = apart(near[root], v);
      if (d > reach[root]) { reach[root] = d; far[root] = v; }
    }
  }];
  yield [count, (v, end) => { for (; v < end; v++) if (parent[v] === v) { near[v] = far[v]; reach[v] = -1; } }];
  yield [count, (v, end) => { for (; v < end; v++) { const root = parent[v], d = apart(near[root], v); if (d > reach[root]) { reach[root] = d; far[root] = v; } } }];
  const wide = room('wide', Float64Array, count, store).fill(0, 0, count);
  yield [count, (v, end) => {
    for (; v < end; v++) {
      const root = parent[v], length = reach[root];
      if (length <= 0) continue;
      const p = (first + near[root]) * 3, q = (first + far[root]) * 3, r = (first + v) * 3;
      const ax = position[q] - position[p], ay = position[q + 1] - position[p + 1], az = position[q + 2] - position[p + 2];
      const bx = position[r] - position[p], by = position[r + 1] - position[p + 1], bz = position[r + 2] - position[p + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, d = (x * x + y * y + z * z) / length;
      if (d > wide[root]) wide[root] = d;
    }
  }];
  // 방향이 같은 삼각형을 한 면으로 모은다.
  const faceOf = room('faceOf', Int32Array, triangles, store), faces = new Map();
  const area = room('area', Float64Array, triangles, store), start = room('start', Int32Array, triangles, store), long = room('long', Float64Array, triangles, store), owner = room('owner', Int32Array, triangles, store);
  const narrow = room('narrow', Float64Array, count, store).fill(0, 0, count), all = room('all', Float64Array, count, store).fill(0, 0, count);
  let found = 0;
  yield [triangles, (t, end) => {
    for (; t < end; t++) {
      const u = corners[from + t * 3], v = corners[from + t * 3 + 1], w = corners[from + t * 3 + 2], p = u * 3, q = v * 3, r = w * 3;
      const ax = position[q] - position[p], ay = position[q + 1] - position[p + 1], az = position[q + 2] - position[p + 2];
      const bx = position[r] - position[p], by = position[r + 1] - position[p + 1], bz = position[r + 2] - position[p + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, size = Math.sqrt(x * x + y * y + z * z), root = parent[u - first];
      if (!size) { faceOf[t] = -1; continue; }
      const key = root * 4913 + (Math.round(x / size * 8) + 8) * 289 + (Math.round(y / size * 8) + 8) * 17 + Math.round(z / size * 8) + 8;
      let face = faces.get(key);
      if (face === undefined) { faces.set(key, face = found++); area[face] = 0; start[face] = u - first; long[face] = 0; owner[face] = root; }
      faceOf[t] = face;
      area[face] += size / 2;
      long[face] = Math.max(long[face], apart(start[face], u - first), apart(start[face], v - first), apart(start[face], w - first));
    }
  }];
  const width = root => Math.sqrt(wide[root]) * 1.42;
  yield [found, (face, end) => {
    for (; face < end; face++) {
      const root = owner[face];
      long[face] = area[face] / Math.sqrt(long[face] || 1);
      all[root] += area[face];
      if (long[face] < width(root) / 2) narrow[root] += area[face];
    }
  }];
  yield [triangles, (t, end) => {
    for (; t < end; t++) {
      const face = faceOf[t];
      if (face < 0) { kept[t] = 0; continue; }
      const root = owner[face], s = width(root);
      kept[t] = levelFor(sealed || narrow[root] > all[root] / 2 ? s : Math.min(s, long[face]));
    }
  }];
}

/** 삼각형마다 몇 단계까지 남는지 `kept` 에 적는다. 붙어 있는 덩어리의 폭과, 그 안에서 방향이 같은 면의 폭 가운데 작은 쪽으로 정한다.
 * 좁은 면이 넓이의 절반을 넘는 덩어리(원기둥, 공, 기와지붕)와 닫힌 껍질(`sealed`)은 면을 빼면 구멍이 나므로 덩어리의 폭만 본다. */
export function rankTriangles(position, first, count, corners, from, total, kept, sealed = false) {
  for (const [length, run] of rankWork(position, first, count, corners, from, total, kept, sealed)) run(0, length);
}

/** 같은 일을 `chunk` 개마다 쉬어 가며 한다. 삼각형이 수만 개인 덩어리 하나를 한 번에 재면 한 장을 넘긴다. `store` 는 부르는 쪽이 빌린 자리다. */
export function* rankSteps(position, first, count, corners, from, total, kept, sealed, chunk, store) {
  for (const [length, run] of rankWork(position, first, count, corners, from, total, kept, sealed, store)) {
    for (let at = 0; at < length; at += chunk) { run(at, Math.min(length, at + chunk)); yield; }
  }
}
