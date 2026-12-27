// 정본: [묶음과 단계](../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
// 재질이 같은 건물 모형을 조각마다 메시 하나로 묶는다. 삼각형은 구간(64m 칸)마다 화면에서 큰 것부터 늘어놓아,
// 그릴 때 시야 안 구간의 앞부분만 한 명령으로 보낸다. 터치 기기는 멀어서 2화소(위에서 볼 때는 1화소)가 안 되는 모서리와 살을 뺀다. 그런 삼각형은 뒤쪽에 있다.
import * as THREE from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { onPage } from '../gpu-arrays.js';
import { touch } from './picture-size.js';

const cell = 64, alone = 4000;
/** 단계마다 빼는 폭(m)과 단계 수. 0단계는 모두 그린다. */
export const steps = 16;
const least = .008, ratio = 1.45;
export const widthOf = level => level ? least * ratio ** level : 0;
/** 화면에서 `width` m 보다 좁은 것을 빼는 단계. */
export const levelFor = width => width <= least ? 0 : Math.min(steps - 1, Math.floor(Math.log(width / least) / Math.log(ratio)));

// 벽은 바라보는 쪽으로도 나눈다. 수직인 면은 방위 열둘, 그 밖의 기운 면과 바닥, 아래를 보는 면이 하나씩이다.
const ways = 12, turned = ways + 2, sloping = ways, below = ways + 1, compass = Float64Array.from({ length: ways * 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)((i >> 1) / ways * Math.PI * 2));
/** 이보다 가까운 구간은 등진 면도 보낸다(m). 탱크를 가리는 가까운 건물은 옅어져 안쪽이 보인다. */
const turnFrom = 60;
/** 옥상 난간벽의 안쪽은 눈이 지붕보다 높으면 지붕 너머로 보인다. 건물의 폭을 이만큼으로 보고 그 띠가 1화소보다 얇을 때만 등진 벽을 뺀다(m). */
const roofSpan = 20;
/** 방향을 나눈 구간은 넓은 삼각형부터 여섯 층으로 담고, 층 안에서 방향별로 모은다. 층의 첫 단계다. 앞에서부터 자르면 어느 단계에서나 모든 방향이 남는다. */
const bands = [13, 11, 9, 7, 4, 0], bandOf = Uint8Array.from({ length: steps }, (_, level) => bands.findIndex(low => level >= low));
/** 삼각형이 이보다 적은 구간은 방향을 따지지 않는다. 홍대·강남에서 방향을 따지던 구간의 42%이고 덜어 내던 삼각형의 9~11%다. */
const few = 60;
/** 한 걸음에 다루는 꼭짓점 수. 달리는 동안 조각을 짓는 일이 한 장의 남은 시간을 넘기지 않게 끊는다. 칸과 방향을 나누는 일이 붙어 앞의 4만과 20만에서 줄였다. */
const mergeStep = 2.5e4, sortStep = 1e5;
/** 삼각형의 방향이 드는 칸. */
function wayOf(position, a, b, c) {
  const ax = position[b] - position[a], ay = position[b + 1] - position[a + 1], az = position[b + 2] - position[a + 2];
  const bx = position[c] - position[a], by = position[c + 1] - position[a + 1], bz = position[c + 2] - position[a + 2];
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, size = Math.sqrt(x * x + y * y + z * z);
  if (y < -.999 * size) return below;
  if (!size || Math.abs(y) > .002 * size) return sloping;
  return Math.min(ways - 1, Math.floor((Math.atan2(z, x) / Math.PI / 2 + 1) % 1 * ways));
}

/** 먼 기와지붕의 이름과, 가까운 지붕과 다른 만큼(m). 지붕 곡면과 추녀 끝을 성글게 나눈 데서 생긴다. 그 차이가 화면에서 1화소보다 작은 구간은 먼 지붕을 보낸다. 가까운 지붕과 먼 지붕은 상자가 같아 한 구간에서 하나만 나온다. */
export const farRoofs = 'Far tiled roofs', farRoofError = .22;
const rough = new Map([['Tiled roofs', { error: farRoofError, far: false }], [farRoofs, { error: farRoofError, far: true }]]);

// 묶는 동안만 쓰는 자리. 조각마다 새로 잡지 않는다.
const scratch = {};
function room(name, Type, length) {
  if (!scratch[name] || scratch[name].length < length) scratch[name] = new Type(Math.ceil(length * 1.25));
  return scratch[name];
}
let bits, bitsOf;
const asBits = array => { if (bitsOf !== array) { bitsOf = array; bits = new Int32Array(array.buffer, array.byteOffset, array.length); } return bits; };

/** 자리가 같은 꼭짓점의 대표 번호를 `same` 에 적는다. */
function meet(position, first, count, same) {
  const whole = asBits(position);
  let size = 1024;
  while (size < count * 2) size *= 2;
  const table = room('table', Int32Array, size).fill(-1, 0, size), mask = size - 1;
  for (let v = first; v < first + count; v++) {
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
}

function rootOf(parent, i) {
  while (parent[i] !== i) i = parent[i] = parent[parent[i]];
  return i;
}

/** 삼각형마다 몇 단계까지 남는지 `kept` 에 적는다. 붙어 있는 덩어리의 폭과, 그 안에서 방향이 같은 면의 폭 가운데 작은 쪽으로 정한다.
 * 좁은 면이 넓이의 절반을 넘는 덩어리(원기둥, 공, 기와지붕)는 면을 빼면 구멍이 나므로 덩어리의 폭만 본다. */
export function rankTriangles(position, first, count, corners, from, total, kept) {
  const parent = room('parent', Int32Array, count);
  meet(position, first, count, parent);
  for (let i = from; i < from + total; i += 3) {
    const a = rootOf(parent, corners[i] - first), b = rootOf(parent, corners[i + 1] - first), c = rootOf(parent, corners[i + 2] - first), low = Math.min(a, b, c);
    parent[a] = parent[b] = parent[c] = low;
  }
  // 덩어리마다 가장 먼 두 점을 잇는 축과, 그 축에서 가장 먼 점까지의 거리.
  const near = room('near', Int32Array, count).fill(-1, 0, count), far = room('far', Int32Array, count), reach = room('reach', Float64Array, count).fill(-1, 0, count);
  const apart = (u, v) => { const p = (first + u) * 3, q = (first + v) * 3, x = position[p] - position[q], y = position[p + 1] - position[q + 1], z = position[p + 2] - position[q + 2]; return x * x + y * y + z * z; };
  for (let v = 0; v < count; v++) {
    const root = parent[v] = rootOf(parent, v);
    if (near[root] < 0) near[root] = v;
    const d = apart(near[root], v);
    if (d > reach[root]) { reach[root] = d; far[root] = v; }
  }
  for (let v = 0; v < count; v++) if (parent[v] === v) { near[v] = far[v]; reach[v] = -1; }
  for (let v = 0; v < count; v++) { const root = parent[v], d = apart(near[root], v); if (d > reach[root]) { reach[root] = d; far[root] = v; } }
  const wide = room('wide', Float64Array, count).fill(0, 0, count);
  for (let v = 0; v < count; v++) {
    const root = parent[v], length = reach[root];
    if (length <= 0) continue;
    const p = (first + near[root]) * 3, q = (first + far[root]) * 3, r = (first + v) * 3;
    const ax = position[q] - position[p], ay = position[q + 1] - position[p + 1], az = position[q + 2] - position[p + 2];
    const bx = position[r] - position[p], by = position[r + 1] - position[p + 1], bz = position[r + 2] - position[p + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, d = (x * x + y * y + z * z) / length;
    if (d > wide[root]) wide[root] = d;
  }
  // 방향이 같은 삼각형을 한 면으로 모은다.
  const triangles = total / 3, faceOf = room('faceOf', Int32Array, triangles), faces = new Map();
  const area = room('area', Float64Array, triangles), start = room('start', Int32Array, triangles), long = room('long', Float64Array, triangles), owner = room('owner', Int32Array, triangles);
  const narrow = room('narrow', Float64Array, count).fill(0, 0, count), all = room('all', Float64Array, count).fill(0, 0, count);
  let found = 0;
  for (let t = 0; t < triangles; t++) {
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
  const width = root => Math.sqrt(wide[root]) * 1.42;
  for (let face = 0; face < found; face++) {
    const root = owner[face];
    long[face] = area[face] / Math.sqrt(long[face] || 1);
    all[root] += area[face];
    if (long[face] < width(root) / 2) narrow[root] += area[face];
  }
  for (let t = 0; t < triangles; t++) {
    const face = faceOf[t];
    if (face < 0) { kept[t] = 0; continue; }
    const root = owner[face], s = width(root);
    kept[t] = levelFor(narrow[root] > all[root] / 2 ? s : Math.min(s, long[face]));
  }
}

/** 그리지 않는 여백까지 0으로 두는 네 번째 성분: 방향은 자리 맞춤, 마감은 놓인 높이 + 1, 색은 1. */
const forms = {
  position: { Type: Float32Array, size: 3 }, normal: { Type: Int8Array, size: 4, scale: 127 }, color: { Type: Uint8Array, size: 4, scale: 255, fill: 255 },
  finish: { Type: Uint16Array, size: 4, half: true }, slot: { Type: Uint16Array, size: 4, half: true },
};
const bright = { Type: Uint16Array, size: 4, half: true, fill: THREE.DataUtils.toHalfFloat(1) };
const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
const isHalf = attribute => attribute.isFloat16BufferAttribute;

function formOf(name, sources) {
  if (name === 'color') {
    for (const { attributes } of sources) {
      const { color } = attributes;
      if (isHalf(color)) return bright;
      if (color.array instanceof Float32Array && color.array.some(value => value > 1)) return bright;
    }
  }
  const [{ attributes: { [name]: { array, itemSize, normalized } } }] = sources;
  return forms[name] ?? { Type: array.constructor, size: itemSize, normalized };
}

/** `source` 의 꼭짓점 `v` 를 `out` 의 `to` 번째 자리에 옮긴다. */
function carry(form, source, out, v, to, lift) {
  const { array, itemSize, normalized } = source, { size } = form, read = v * itemSize, write = to * size;
  if (form.half) {
    if (isHalf(source)) for (let c = 0; c < size; c++) out[write + c] = array[read + c];
    else {
      const full = normalized ? 255 : 1;
      for (let c = 0; c < size; c++) out[write + c] = c < itemSize ? toHalfFloat(array[read + c] / full) : form.fill ?? toHalfFloat(1 + lift);
    }
  } else if (form.scale && array instanceof Float32Array) {
    for (let c = 0; c < size; c++) out[write + c] = c < itemSize ? Math.round(Math.min(1, array[read + c]) * form.scale) : form.fill ?? 0;
  } else for (let c = 0; c < size; c++) out[write + c] = array[read + c];
}

/** 꼭짓점 둘의 값이 모두 같은지. 이미 옮겨 적은 값끼리 견준다. */
function alike(outs, u, v) {
  for (const { out, form: { size } } of outs) for (let c = 0; c < size; c++) if (out[u * size + c] !== out[v * size + c]) return false;
  return true;
}

const fit = (array, length) => {
  if (array.length <= length * 1.12) return array.length === length ? array : array.subarray(0, length);
  const small = mapBuffers.array(array.constructor, length);
  small.set(array.subarray(0, length));
  mapBuffers.recycle(array);
  return small;
};

/** 한 덩어리로 들어온 삼각형을 64m 칸 차례로 다시 늘어놓는다. 단계는 덩어리 전체를 보고 정한 것을 그대로 옮긴다. 칸마다 { from, to, box } 를 돌려준다. */
function scatter(position, corners, kept, from, count) {
  const keys = room('keys', Int32Array, count / 3), spare = room('spare', Uint32Array, count), rank = room('rank', Uint8Array, count / 3), lots = new Map();
  for (let t = 0; t < count / 3; t++) {
    const a = corners[from + t * 3] * 3, b = corners[from + t * 3 + 1] * 3, c = corners[from + t * 3 + 2] * 3;
    const key = keys[t] = (Math.floor((position[a] + position[b] + position[c]) / 3 / cell) * 4096 + Math.floor((position[a + 2] + position[b + 2] + position[c + 2]) / 3 / cell)) * 16 + Math.floor((position[a + 1] + position[b + 1] + position[c + 1]) / 3 / cell);
    let lot = lots.get(key);
    if (!lot) lots.set(key, lot = { size: 0, next: 0, box: new THREE.Box3() });
    lot.size += 3;
    const { min, max } = lot.box;
    for (const v of [a, b, c]) {
      const x = position[v], y = position[v + 1], z = position[v + 2];
      if (x < min.x) min.x = x; if (x > max.x) max.x = x;
      if (y < min.y) min.y = y; if (y > max.y) max.y = y;
      if (z < min.z) min.z = z; if (z > max.z) max.z = z;
    }
  }
  spare.set(corners.subarray(from, from + count));
  rank.set(kept.subarray(from / 3, (from + count) / 3));
  let at = from;
  for (const lot of lots.values()) { lot.from = lot.next = at; at += lot.size; lot.to = at; }
  for (let t = 0; t < count / 3; t++) {
    const lot = lots.get(keys[t]), to = lot.next;
    kept[to / 3] = rank[t];
    corners[to] = spare[t * 3]; corners[to + 1] = spare[t * 3 + 1]; corners[to + 2] = spare[t * 3 + 2];
    lot.next += 3;
  }
  return lots.values();
}

/** 같은 재질의 메시들을 하나로 묶는다. 원래 도형의 배열은 비운다. 정점 4만 개마다 쉰다.
 * `wide` 면 주인이 없는 덩어리를 칸으로 나눈다: 조각 하나를 덮는 계단·옹벽·물가는 상자가 하나뿐이면 늘 시야에 걸린다.
 * `facing` 이 있으면 구간 안의 삼각형을 바라보는 쪽마다 모아, 카메라를 등진 쪽을 빼고 보낼 수 있게 한다. 옥상이 열린 외벽은 'open', 모두 닫힌 덩어리는 'closed' 다. */
export function* packSteps(meshes, { wide = false, facing = false } = {}) {
  const borrowed = [];
  let mesh;
  try {
    return mesh = yield* packedSteps(meshes, wide, facing, (Type, length) => { const array = mapBuffers.array(Type, length); borrowed.push(array); return array; });
  } finally {
    // 묶다가 조각이 떠나면 빌린 배열을 돌려준다. 다 묶은 배열은 도형이 GPU 에 올린 뒤 돌려준다.
    if (!mesh) for (const array of borrowed) mapBuffers.recycle(array);
  }
}

function* packedSteps(meshes, wide, facing, borrow) {
  const sources = meshes.map(mesh => mesh.geometry), pieces = [];
  let room3 = 0, corners = 0;
  for (const mesh of meshes) {
    const { geometry, position: { y } } = mesh, { index, attributes, userData } = geometry, total = index ? index.count : attributes.position.count;
    const add = (id, from, count) => { if (count) pieces.push({ geometry, y, id, from, count, box: new THREE.Box3(), named: mesh.userData.house !== undefined || id !== undefined }); };
    corners += total;
    room3 += attributes.position.count;
    if (index) { add(mesh.userData.house, 0, total); continue; }
    let at = 0;
    for (const [id, from, count] of userData.owners ?? []) { add(undefined, at, from - at); add(id, from, count); at = from + count; }
    add(userData.owners ? undefined : mesh.userData.house, at, total - at);
  }
  for (const piece of pieces) {
    const { array } = piece.geometry.attributes.position, index = piece.geometry.index?.array, { min, max } = piece.box;
    for (let i = piece.from; i < piece.from + piece.count; i++) {
      const v = (index ? index[i] : i) * 3, x = array[v], y = array[v + 1] + piece.y, z = array[v + 2];
      if (x < min.x) min.x = x; if (x > max.x) max.x = x;
      if (y < min.y) min.y = y; if (y > max.y) max.y = y;
      if (z < min.z) min.z = z; if (z > max.z) max.z = z;
    }
    piece.key = Math.floor((min.x + max.x) / 2 / cell) * 4096 + Math.floor((min.z + max.z) / 2 / cell);
    piece.big = piece.count / 3 >= alone;
  }
  yield;
  pieces.sort((a, b) => a.key - b.key || a.big - b.big);
  const names = Object.keys(sources[0].attributes);
  const outs = names.map(name => { const form = formOf(name, sources); return { name, form, out: borrow(form.Type, room3 * form.size) }; });
  // 벽 재질은 땅에서 잰 높이로 흙 튄 자국을 칠한다. 묶으면서 옮긴 높이를 따로 적는다.
  const lifts = names.includes('slot') && pieces.some(({ y }) => y) && borrow(Float32Array, room3);
  const position = outs.find(({ name }) => name === 'position').out;
  const loose = borrow(Uint32Array, corners), sorted = borrow(Uint32Array, corners), kept = room('kept', Uint8Array, corners / 3);
  const groups = [], owners = [], ownerBoxes = [], homes = [];
  let vertex = 0, corner = 0, done = 0;
  for (const piece of pieces) {
    const { geometry, y: lift, from, count, id, box } = piece, { attributes } = geometry, index = geometry.index?.array, first = vertex;
    if (index) {
      const size = attributes.position.count;
      for (const { name, form, out } of outs) for (let v = 0; v < size; v++) carry(form, attributes[name], out, v, first + v, lift);
      if (lift) for (let v = first; v < first + size; v++) position[v * 3 + 1] += lift;
      for (let i = 0; i < count; i++) loose[corner + i] = first + index[from + i];
      vertex += size;
    } else {
      // 삼각형마다 따로 적은 꼭짓점 가운데 모든 값이 같은 것을 하나로 합친다. 네모 하나가 여섯에서 넷이 된다.
      for (let t = 0; t < count; t++) {
        const to = vertex;
        for (const { name, form, out } of outs) carry(form, attributes[name], out, from + t, to, lift);
        if (lift) position[to * 3 + 1] += lift;
        let twin = -1;
        for (let back = Math.max(first, to - 4); back < to; back++) if (alike(outs, back, to)) { twin = back; break; }
        if (twin < 0) { twin = to; vertex++; }
        loose[corner + t] = twin;
      }
    }
    if (lifts) lifts.fill(lift, first, vertex);
    rankTriangles(position, first, vertex - first, loose, corner, count, kept.subarray(corner / 3));
    const home = groups.length;
    if (piece.big || wide && id === undefined) {
      for (const lot of scatter(position, loose, kept, corner, count)) groups.push({ ...lot, big: true, first, low: box.max.y });
      corner += count;
    } else {
      let group = groups.at(-1);
      if (!group || group.key !== piece.key || piece.big || group.big) groups.push(group = { key: piece.key, big: piece.big, from: corner, first, box: new THREE.Box3(), low: Infinity });
      group.box.union(box);
      group.low = Math.min(group.low, box.max.y);
      corner += count;
      group.to = corner;
    }
    if (id !== undefined) { owners.push([id, first, vertex - first]); ownerBoxes.push(...box.min.toArray(), ...box.max.toArray()); homes.push(piece.big ? home : groups.length - 1); }
    done += count;
    if (done > mergeStep) { done = 0; yield; }
  }
  const n = groups.length, spans = { count: n, start: new Uint32Array(n), first: new Uint32Array(n + 1), sizes: new Uint32Array(n * steps), boxes: new Float32Array(n * 6),
    ownerBoxes: Float32Array.from(ownerBoxes), homes: Uint16Array.from(homes) };
  // 넓은 것이 먼저다. 방향을 나누면 층(`bands`)이 먼저고 그 안에서 방향 차례다.
  const slots = facing ? bands.length * turned : steps, tally = new Uint32Array(slots), next = new Uint32Array(slots), turns = facing && { low: new Float32Array(n).fill(Infinity), start: new Uint32Array(n * slots), sizes: new Uint32Array(n * slots) };
  const lane = facing ? room('lane', Uint8Array, corners / 3) : undefined;
  for (const [g, { from, to, first, box }] of groups.entries()) {
    tally.fill(0);
    for (let t = from / 3; t < to / 3; t++) {
      if (lane) lane[t] = bandOf[kept[t]] * turned + wayOf(position, loose[t * 3] * 3, loose[t * 3 + 1] * 3, loose[t * 3 + 2] * 3);
      tally[lane ? lane[t] : steps - 1 - kept[t]]++;
    }
    let begin = from;
    for (let slot = 0; slot < slots; slot++) {
      const count = tally[slot] * 3;
      next[slot] = begin;
      if (turns) { turns.start[g * slots + slot] = begin; turns.sizes[g * slots + slot] = count; }
      begin += count;
      if (!turns) spans.sizes[g * steps + steps - 1 - slot] = begin - from;
      else if (slot % turned === turned - 1) { const band = (slot - turned + 1) / turned; for (let level = bands[band]; level < (bands[band - 1] ?? steps); level++) spans.sizes[g * steps + level] = begin - from; }
    }
    for (let t = from / 3; t < to / 3; t++) { const slot = lane ? lane[t] : steps - 1 - kept[t], at = next[slot]; next[slot] += 3; sorted[at] = loose[t * 3]; sorted[at + 1] = loose[t * 3 + 1]; sorted[at + 2] = loose[t * 3 + 2]; }
    spans.start[g] = from; spans.first[g] = first;
    if (facing === 'open') turns.low[g] = groups[g].low;
    spans.boxes.set([...box.min.toArray(), ...box.max.toArray()], g * 6);
    done += to - from;
    if (done > sortStep) { done = 0; yield; }
  }
  spans.first[n] = vertex;
  if (turns) spans.turns = turns;
  mapBuffers.recycle(loose);
  const packed = new THREE.BufferGeometry();
  for (const { name, form, out } of outs) packed.setAttribute(name, attributeOf(name, form, fit(out, vertex * form.size)));
  if (lifts) packed.setAttribute('lift', new THREE.BufferAttribute(fit(lifts, vertex), 1));
  packed.setIndex(new THREE.BufferAttribute(fit(sorted, corners), 1));
  packed.boundingBox = groups.reduce((all, { box }) => all.union(box), new THREE.Box3());
  packed.boundingSphere = packed.boundingBox.getBoundingSphere(new THREE.Sphere());
  packed.userData.spans = spans;
  if (owners.length) packed.userData.owners = owners;
  for (const flag of ['whole', 'kept']) if (sources.some(source => source.userData[flag])) packed.userData[flag] = true;
  if (owners.length) delete packed.userData.kept;
  for (const source of new Set(sources)) {
    for (const attribute of [...Object.values(source.attributes), source.index]) if (attribute?.array) { mapBuffers.recycle(attribute.array); attribute.array = null; }
    source.dispose();
  }
  const [{ material, castShadow, receiveShadow, renderOrder, layers }] = meshes, mesh = new THREE.Mesh(packed, material);
  Object.assign(mesh, { castShadow, receiveShadow, renderOrder });
  mesh.layers.mask = layers.mask;
  return mesh;
}

/** 땅의 색인을 `cell` m 칸(보통 64m)으로 다시 늘어놓고 칸마다 상자를 적는다. 단계는 없다. 높이를 셰이더가 정하는 땅은 `heights` 로 가장 낮은 곳과 높은 곳을 준다. */
export function cellSpans({ index, attributes: { position: { array: at } } }, size = cell, heights) {
  const { array, count } = index, lots = new Map(), keys = new Int32Array(count / 3);
  for (let i = 0; i < count; i += 3) {
    const a = array[i] * 3, key = keys[i / 3] = Math.floor(at[a] / size) * 4096 + Math.floor(at[a + 2] / size);
    let lot = lots.get(key);
    if (!lot) lots.set(key, lot = { size: 0, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
    lot.size += 3;
    for (let k = 0; k < 3; k++) for (let axis = 0; axis < 3; axis++) { const value = at[array[i + k] * 3 + axis]; if (value < lot.box[axis]) lot.box[axis] = value; if (value > lot.box[axis + 3]) lot.box[axis + 3] = value; }
  }
  const spans = { count: lots.size, start: new Uint32Array(lots.size), sizes: new Uint32Array(lots.size * steps), boxes: new Float32Array(lots.size * 6), whole: true }, sorted = new array.constructor(count);
  let from = 0, n = 0;
  if (heights) for (const { box } of lots.values()) [box[1], box[4]] = heights;
  for (const lot of lots.values()) { spans.start[n] = lot.next = from; spans.sizes[n * steps] = lot.size; spans.boxes.set(lot.box, n++ * 6); from += lot.size; }
  for (let i = 0; i < count; i += 3) { const lot = lots.get(keys[i / 3]); for (let k = 0; k < 3; k++) sorted[lot.next++] = array[i + k]; }
  index.array = sorted;
  return spans;
}

function attributeOf(name, form, array) {
  if (form.half) {
    const attribute = new THREE.Float16BufferAttribute([], form.size);
    attribute.array = array;
    attribute.count = array.length / form.size;
    return attribute;
  }
  return new THREE.BufferAttribute(array, form.size, form.normalized ?? Boolean(form.scale));
}

/** 묶음 이름. 이 이름의 메시만 묶는다. 이름이 재질을 정한다. */
const families = [['Parts model', 'Building parts'], ['Parts wall', 'Building part walls'], ['Jongno named buildings', 'Named buildings'], ['Seoul civic buildings', 'Named buildings'], ['Timber halls', 'Timber halls'], ['Tiled roofs', 'Tiled roofs'], [farRoofs, farRoofs], ['Fortress wall', 'Fortress wall'],
  ['Street records', 'Street records'], ['Brook walls', 'Brook walls'], ['Viaduct concrete', 'Viaduct concrete'], ['Tunnel steel', 'Tunnel steel'], ['Footbridges', 'Footbridges']];
/** 건물이 아니라 조각을 가로질러 선 것. 주인이 없는 삼각형은 64m 칸으로 나눈다. */
const across = new Set(['Street records', 'Brook walls', 'Viaduct concrete', 'Tunnel steel', 'Footbridges', 'Timber halls', 'Tiled roofs', farRoofs, 'Fortress wall']);
/** 닫힌 벽만 담은 묶음(tile-shapes.js 의 재질 열쇠나 묶음 이름). 등진 면은 앞면이나 지붕에 가려 있다. */
const facingOf = key => /^facade\b/.test(key) ? 'open' : /^(tile|foundation|Timber halls|Fortress wall)\b/.test(key) && 'closed';
/** 땅에 붙어 있어 좁아도 빼면 틈이 보이는 것. 꼭짓점과 재질은 그대로 두고 색인만 칸으로 나눈다. */
const flat = new Set(['Wet banks', 'Rail bed', 'Rail contacts']);
export const familyOf = name => families.find(([head]) => name.startsWith(head))?.[1];

/** `group` 안에서 묶을 수 있는 메시를 재질마다 하나로 바꾼다. */
export function* packGroupSteps(group, nameOf = mesh => familyOf(mesh.name)) {
  const lots = new Map(), grounds = [];
  group.traverse(mesh => {
    if (mesh.isMesh && flat.has(mesh.name) && !mesh.geometry.userData.spans && onPage(mesh.geometry.attributes.position)) grounds.push(mesh.geometry);
    const { geometry, material, position: { x, z }, rotation, scale, castShadow, receiveShadow, renderOrder, layers, parent } = mesh, family = mesh.isMesh && nameOf(mesh);
    if (!family || mesh.isInstancedMesh || mesh.isBatchedMesh || Array.isArray(material) || material.transparent || geometry.userData.spans || geometry.userData.pooled || !onPage(geometry.attributes.position)
      || x || z || rotation.x || rotation.y || rotation.z || scale.x !== 1 || scale.y !== 1 || scale.z !== 1 || geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    const key = [family, material.uuid, castShadow, receiveShadow, renderOrder, layers.mask, parent.uuid, Boolean(geometry.index), Object.keys(geometry.attributes).sort()].join('|');
    if (!lots.has(key)) lots.set(key, []);
    lots.get(key).push(mesh);
  });
  for (const geometry of grounds) {
    if (!geometry.index) geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: geometry.attributes.position.count }, (_, i) => i), 1));
    geometry.userData.spans = cellSpans(geometry);
    yield;
  }
  for (const meshes of lots.values()) {
    const [first] = meshes, { parent, userData: { house } } = first, mesh = yield* packSteps(meshes, { wide: across.has(first.name), facing: facingOf(nameOf(first)) });
    mesh.name = familyOf(first.name) ?? first.name;
    // 가는 선은 1화소보다 좁아도 색으로 보인다. 시야만 거르고 단계는 쓰지 않는다.
    if (nameOf(first) === 'lanes') mesh.geometry.userData.spans = cellSpans(mesh.geometry);
    // 주인이 없는 지붕은 삼각형마다 칸이 정해져 두 지붕의 칸이 어긋난다. 이때는 늘 가까운 지붕을 보낸다.
    if (rough.has(mesh.name)) { const { far, error } = rough.get(mesh.name); mesh.geometry.userData.spans.rough = { far, error: mesh.geometry.userData.owners ? error : Infinity }; }
    if (house !== undefined) mesh.userData.houses = true;
    parent.add(mesh);
    for (const old of meshes) old.removeFromParent();
    yield;
  }
}


const planes = new Float64Array(24), facingMost = new Float64Array(ways), square = new Float64Array(4), around = new THREE.Matrix4();
const spanViews = new WeakMap();

/** 전투를 준비할 때 본 카메라에만 붙인다. 보이는 구간과 가림 여부는 저장하지 않는다. */
export function spanView(camera) {
  const stats = { reads: 0, views: 0, shifted: 0, faces: 0 };
  const view = {
    enabled: true, stats, ready: false,
    projection: new THREE.Matrix4(), inverse: new THREE.Matrix4(), product: new THREE.Matrix4(),
    planes: new Float64Array(24), corner: new Uint8Array(24),
    from: new Uint8Array(turned), to: new Uint8Array(turned),
    reset() { stats.reads = stats.views = stats.shifted = stats.faces = 0; },
    dispose() { if (spanViews.get(camera) === view) spanViews.delete(camera); },
  };
  spanViews.set(camera, view);
  return view;
}

/** 위치만 다른 지도 조각은 시야 경계면의 방향과 그 방향에서 가장 먼 상자 모서리가 같다.
 * 마지막 열은 원래 행렬 곱의 순서를 그대로 지켜 잘림면에 걸친 삼각형까지 일치시킨다. */
function shifted(view, camera, m) {
  view.stats.reads++;
  if (m[0] !== 1 || m[5] !== 1 || m[10] !== 1 || m[15] !== 1 ||
      m[1] || m[2] || m[3] || m[4] || m[6] || m[7] || m[8] || m[9] || m[11]) return false;
  const { projection, inverse, product, planes, corner } = view, v = product.elements;
  if (!view.ready || !projection.equals(camera.projectionMatrix) || !inverse.equals(camera.matrixWorldInverse)) {
    projection.copy(camera.projectionMatrix);
    inverse.copy(camera.matrixWorldInverse);
    product.multiplyMatrices(projection, inverse);
    for (let i = 0; i < 6; i++) {
      const axis = i >> 1, sign = i % 2 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        const p = i * 4 + k;
        planes[p] = v[k * 4 + 3] + sign * v[k * 4 + axis];
        corner[p] = planes[p] > 0 ? k + 3 : k;
      }
    }
    view.ready = true;
    view.stats.views++;
  }
  const last = around.elements;
  for (let i = 0; i < 4; i++) last[12 + i] = v[i] * m[12] + v[i + 4] * m[13] + v[i + 8] * m[14] + v[i + 12];
  planes[3] = last[15] + last[12]; planes[7] = last[15] - last[12];
  planes[11] = last[15] + last[13]; planes[15] = last[15] - last[13];
  planes[19] = last[15] + last[14]; planes[23] = last[15] - last[14];
  view.stats.shifted++;
  return true;
}

/** 방위별로 붙은 면을 한 번 찾아 모든 층에 쓴다. 끝 두 방위도 이웃한다. */
function facingRuns(view, boxes, b, ex, ey, ez) {
  let faced = 0;
  for (let w = 0; w < ways; w++) {
    const x = compass[w * 2], z = compass[w * 2 + 1];
    if (x * (ex - boxes[x > 0 ? b : b + 3]) + z * (ez - boxes[z > 0 ? b + 2 : b + 5]) >= 0) faced |= 1 << w;
  }
  faced |= faced >> 1 | (faced & 1) << (ways - 1);
  faced |= 1 << sloping | (ey <= boxes[b + 4] ? 1 << below : 0);
  let runs = 0;
  for (let w = 0; w < turned;) {
    if (!(faced >> w & 1)) { w++; continue; }
    view.from[runs] = w++;
    while (w < turned && (faced >> w & 1)) w++;
    view.to[runs++] = w - 1;
  }
  view.stats.faces++;
  return runs;
}
/** 화면에서 이보다 좁은 것은 빼고 보낸다(화소). 그림자 지도에서는 텍셀이다. 1과 2를 같은 구도로 찍어 견줬을 때 차이가 보이지 않았다. */
export const spanPixels = 2;
/** 데스크톱은 모든 삼각형을 보낸다. 묶는 방법은 기기마다 같고 빼는 폭만 다르다.
 * 위에서 내려다볼 때는 벽 전체가 화면에 들어 창의 줄이 건물의 모습을 정한다. 1화소까지 보내야 첫 화면에서 1km 밖의 건물이 맨벽으로 보이지 않는다. */
export const narrowest = (camera, handheld = touch) => !handheld ? 0 : camera.userData.mapAerial ? 1 : spanPixels;

/** 구간마다 시야 안인지와 몇 단계까지 그릴지 정해 `starts` 와 `counts` 에 담는다. 담은 구간 수를 돌려주고 삼각형 꼭짓점 수는 `spans.total` 에 적는다.
 * `within` 은 세계 좌표의 네모가 그리는 끝 안에 걸치는지 답한다. 끝 밖의 꼭짓점은 셰이더가 버리므로 빼도 그림이 같다.
 * 그 끝 밖을 그리는 먼 땅은 `spans.beyond` 를 켠다.
 * `side` 가 1 이면 `region` 에 걸친 구간을 빼고, 2 면 걸친 구간만 담는다(cover-split.js). */
export function chooseSpans(spans, matrixWorld, camera, height, starts, counts, within, side = 0, region, pixels = spanPixels) {
  const view = spanViews.get(camera);
  const reuse = view?.enabled && shifted(view, camera, matrixWorld.elements);
  if (!reuse) {
    const m = around.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrixWorld).elements;
    for (let i = 0; i < 6; i++) {
      const axis = i >> 1, sign = i % 2 ? -1 : 1;
      for (let k = 0; k < 4; k++) planes[i * 4 + k] = m[k * 4 + 3] + sign * m[k * 4 + axis];
    }
  }
  const scale = height / 2 * camera.projectionMatrix.elements[5], eye = camera.matrixWorld.elements, place = matrixWorld.elements;
  const ex = eye[12] - place[12], ey = eye[13] - place[13], ez = eye[14] - place[14], { boxes, sizes, start } = spans;
  // 눈 쪽으로 당겨 그리는 산줄기는 카메라가 보는 끝보다 멀어도 보인다.
  const sides = spans.squeezed ? 20 : 24;
  let drawn = 0, total = 0, end = -1;
  for (let i = 0; i < spans.count; i++) {
    if (spans.asleep?.[i]) continue;
    const b = i * 6;
    let out = false;
    if (reuse) {
      const { planes: edge, corner } = view;
      for (let p = 0; p < sides && !out; p += 4) {
        out = edge[p] * boxes[b + corner[p]] + edge[p + 1] * boxes[b + corner[p + 1]] + edge[p + 2] * boxes[b + corner[p + 2]] + edge[p + 3] < 0;
      }
    } else for (let p = 0; p < sides && !out; p += 4) {
      out = planes[p] * boxes[planes[p] > 0 ? b + 3 : b] + planes[p + 1] * boxes[planes[p + 1] > 0 ? b + 4 : b + 1] + planes[p + 2] * boxes[planes[p + 2] > 0 ? b + 5 : b + 2] + planes[p + 3] < 0;
    }
    if (out) continue;
    if (within && !spans.beyond) {
      square[0] = boxes[b] + place[12]; square[1] = boxes[b + 2] + place[14]; square[2] = boxes[b + 3] + place[12]; square[3] = boxes[b + 5] + place[14];
      if (!within(square)) continue;
    }
    if (side && region.touches(boxes[b] + place[12], boxes[b + 1] + place[13], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 4] + place[13], boxes[b + 5] + place[14]) !== (side === 2)) continue;
    let away = 1;
    if (camera.isPerspectiveCamera) {
      const dx = Math.max(boxes[b] - ex, 0, ex - boxes[b + 3]), dy = Math.max(boxes[b + 1] - ey, 0, ey - boxes[b + 4]), dz = Math.max(boxes[b + 2] - ez, 0, ez - boxes[b + 5]);
      away = Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    // 그림자 카메라(직교)에는 `isPerspectiveCamera` 가 없다. 참·거짓으로 바꾸지 않고 견주면 두 지붕이 모두 빠진다.
    if (spans.rough && spans.rough.far !== Boolean(pixels > 0 && camera.isPerspectiveCamera && spans.rough.error * scale < away)) continue;
    const level = spans.whole ? 0 : levelFor(pixels * away / scale);
    const count = sizes[i * steps + level], { turns } = spans;
    if (turns && count >= few * 3 && camera.isPerspectiveCamera && away >= turnFrom && (ey - turns.low[i]) * roofSpan * scale < away * away) {
      if (view?.enabled) {
        const runs = facingRuns(view, boxes, b, ex, ey, ez);
        // packedSteps가 빈 면까지 차례대로 적으므로 양 끝만 읽어 사이의 삼각형 수를 알 수 있다.
        for (let band = 0, at = i * bands.length * turned; band <= bandOf[level]; band++, at += turned) for (let r = 0; r < runs; r++) {
          const from = turns.start[at + view.from[r]], last = at + view.to[r], to = turns.start[last] + turns.sizes[last];
          if (to <= from) continue;
          if (end === from) counts[drawn - 1] += to - from;
          else { starts[drawn] = from; counts[drawn++] = to - from; }
          end = to;
          total += to - from;
        }
        continue;
      }
      // 방위마다 상자에서 가장 앞을 보는 점의 값. 이웃한 두 방위가 모두 0보다 작으면 그 사이를 보는 벽은 모두 등지고 있다.
      for (let w = 0; w < ways; w++) { const x = compass[w * 2], z = compass[w * 2 + 1]; facingMost[w] = x * (ex - boxes[x > 0 ? b : b + 3]) + z * (ez - boxes[z > 0 ? b + 2 : b + 5]); }
      let faced = 1 << sloping | (ey <= boxes[b + 4] ? 1 << below : 0);
      for (let w = 0; w < ways; w++) if (facingMost[w] >= 0 || facingMost[(w + 1) % ways] >= 0) faced |= 1 << w;
      for (let band = 0, at = i * bands.length * turned; band <= bandOf[level]; band++) for (let w = 0; w < turned; w++, at++) {
        const some = turns.sizes[at];
        if (!some || !(faced >> w & 1)) continue;
        if (end === turns.start[at]) counts[drawn - 1] += some;
        else { starts[drawn] = turns.start[at]; counts[drawn++] = some; }
        end = turns.start[at] + some;
        total += some;
      }
      continue;
    }
    if (!count) continue;
    if (end === start[i]) counts[drawn - 1] += count;
    else { starts[drawn] = start[i]; counts[drawn++] = count; }
    end = start[i] + count;
    total += count;
  }
  spans.total = total;
  return drawn;
}

/** 묶음 메시를 그릴 때 three.js 가 부르는 `drawElements` 한 번을 고른 구간들의 명령 하나로 바꾼다. 재질과 셰이더는 그대로다. `within` 은 화면에만 쓴다: 그림자는 그리는 끝을 보지 않는다. */
export function spanSender(renderer, within, region) {
  const gl = renderer.getContext(), { info } = renderer, multi = gl.getExtension('WEBGL_multi_draw'), draw = gl.drawElements, plain = gl.drawArrays, update = info.update, size = new THREE.Vector2();
  let starts = new Int32Array(256), counts = new Int32Array(256), drawn = -1, total = 0;
  gl.drawElements = function(mode, count, type, offset) {
    if (drawn < 0) return draw.call(gl, mode, count, type, offset);
    if (!drawn) return;
    if (multi) multi.multiDrawElementsWEBGL(mode, counts, 0, type, starts, 0, drawn);
    else for (let i = 0; i < drawn; i++) draw.call(gl, mode, counts[i], type, starts[i]);
  };
  gl.drawArrays = function(...args) { if (drawn !== 0) plain.apply(gl, args); };
  info.update = (count, mode, instances) => {
    if (drawn < 0) update(count, mode, instances);
    else if (drawn) update(total, mode, 1);
  };
  // 고른 구간이 없는 메시는 재질과 빛 값도 올리지 않는다. 재질을 처음 쓰는 그림은 그대로 두어 텍스처와 셰이더를 준비한다.
  const send = renderer.renderBufferDirect;
  const ready = material => renderer.properties.get(material).__version === material.version;
  if (send) renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const empty = drawn === 0 || geometry.drawRange.count === 0 || object.isInstancedMesh && object.count === 0;
    if (!empty || !ready(material)) send(camera, scene, geometry, material, object, group);
  };
  const choose = (mesh, camera, height, near, side) => {
    const { userData: { spans }, drawRange } = mesh.geometry;
    // 셰이더를 준비하는 첫 그림은 삼각형 하나만 그린다. 도형을 바꿔 든 메시는 구간이 없을 때도 있다.
    if (!spans || drawRange.count !== Infinity) return;
    drawn = chooseSpans(spans, mesh.matrixWorld, camera, height, starts, counts, near, side, region, narrowest(camera));
    for (let i = 0; i < drawn; i++) starts[i] *= spans.indexBytes;
    total = spans.total;
  };
  /** 구간이 없는 메시는 통째로 그리는 끝 밖일 때만 보내지 않는다. */
  const ball = new THREE.Sphere(), reached = new Float64Array(4);
  function shorten(mesh) {
    const { geometry, material } = mesh;
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || !geometry.boundingSphere || [material].flat().some(each => each.isShaderMaterial) || Object.hasOwn(mesh, 'onBeforeRender') || Object.hasOwn(mesh, 'onAfterRender')) return;
    mesh.onBeforeRender = () => {
      const { center: { x, z }, radius } = ball.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
      reached[0] = x - radius; reached[1] = z - radius; reached[2] = x + radius; reached[3] = z + radius;
      if (geometry.drawRange.count === Infinity && !within(reached)) drawn = 0;
    };
    mesh.onAfterRender = after;
  }
  const target = () => renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).height;
  const after = () => { drawn = -1; };
  function hang(mesh) {
    mesh.onBeforeRender = (_, scene, camera) => choose(mesh, camera, target(), within, mesh.userData.coverSide);
    mesh.onBeforeShadow = (_, object, camera, shadowCamera) => choose(mesh, shadowCamera, target());
    mesh.onAfterRender = mesh.onAfterShadow = after;
  }
  return {
    hang,
    /** `far` 면 구간이 있는 메시만 건다. 먼 땅의 나머지는 그리는 끝 밖에서도 보인다. */
    attach(root, far = false) {
      root.traverse(mesh => {
        const spans = mesh.geometry?.userData.spans;
        if (!spans) { if (within && !far) shorten(mesh); return; }
        spans.indexBytes ??= mesh.geometry.index.array.BYTES_PER_ELEMENT;
        const most = spans.count * (spans.turns ? turned * bands.length : 1);
        if (most > counts.length) { starts = new Int32Array(most * 2); counts = new Int32Array(most * 2); }
        hang(mesh);
      });
    },
    close() { if (send) renderer.renderBufferDirect = send; gl.drawElements = draw; gl.drawArrays = plain; info.update = update; },
  };
}

// ── 파괴가 읽는 자리 ──────────────────────────────

/** 배열의 `from` 부터 `count` 개. 놓은 배열은 그 구간만 GPU에서 되읽는다. */
const part = (attribute, from, count) => attribute.read ? attribute.read(from, count) : attribute.array.subarray(from, from + count);

/** 구간 `home` 과 같은 꼭짓점을 쓰는 구간들의 끝. 큰 건물 한 채는 여러 칸에 걸치고, 그 칸들은 잇달아 있다. */
export function homeEnd({ first, count }, home) {
  let end = home + 1;
  while (end < count && first[end] === first[home]) end++;
  return end;
}

/** 묶음에서 꼭짓점 `[first, first + count)` 를 쓰는 삼각형만 따로 떼어 낸다. 색인은 떼어 낸 꼭짓점 기준이고 마감은 세 성분으로 푼다. `wanted` 로 삼각형을 더 고른다. */
export function cutOut(mesh, home, first, count, wanted) {
  const { geometry } = mesh, { spans } = geometry.userData, from = spans.start[home], last = homeEnd(spans, home) - 1, total = spans.start[last] + spans.sizes[last * steps] - from, index = part(geometry.index, from, total), attributes = {}, corners = [];
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name === 'coverOwner' || name === 'lift') continue;
    const { itemSize, normalized } = attribute, array = part(attribute, first * itemSize, count * itemSize);
    if (isHalf(attribute)) {
      const width = name === 'finish' ? 3 : itemSize, plain = new Float32Array(count * width);
      for (let v = 0; v < count; v++) for (let c = 0; c < width; c++) plain[v * width + c] = fromHalfFloat(array[v * itemSize + c]);
      attributes[name] = { array: plain, itemSize: width, normalized: false, count };
    } else attributes[name] = { array, itemSize, normalized, count };
  }
  const { array } = attributes.position;
  for (let i = 0; i < total; i += 3) {
    const a = index[i] - first, b = index[i + 1] - first, c = index[i + 2] - first;
    if (a < 0 || a >= count || a === b || wanted && !wanted(array, a * 3, b * 3, c * 3)) continue;
    corners.push(a, b, c);
  }
  return { material: mesh.material, geometry: { attributes, index: { array: corners, count: corners.length } }, triangles: corners.length / 3 };
}
