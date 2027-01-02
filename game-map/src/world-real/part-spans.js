// 정본: [묶음과 단계](../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
// 재질이 같은 건물 모형을 조각마다 메시 하나로 묶는다. 삼각형은 구간(32m 칸)마다 화면에서 큰 것부터 늘어놓아,
// 그릴 때 시야 안 구간의 앞부분만 한 명령으로 보낸다. 터치 기기는 멀어서 조건표의 `narrow` 화소가 안 되는 모서리와 살을 뺀다. 그런 삼각형은 뒤쪽에 있다.
import { drain } from './steps.js';
import * as THREE from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { onPage } from '../gpu-arrays.js';
import { touch } from './picture-size.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { giveRooms, levelFor, rankSteps, rankTriangles, room, steps, takeRooms, widthOf } from './span-ranks.js';
import { unmirrored } from './mirror-cut.js';
import { edgeOf, stageKind, stagesOf } from './stage-paint.js';
import { boxAway, seatAway, seatTurn } from './shadow-seat.js';
import { closeStages, openStages, stageAt, stageEye, stageFrame, stateOf } from './stage-pick.js';
import { ringOn, ringSide } from './stand-ring.js';
import { measurePixels } from './thin-parts.js';
import { farWaterOf, farWaterSteps } from './water-far.js';
import { drawRules, hold, pixelScale } from '../shared/draw-rules.js';

export { levelFor, steps, widthOf } from './span-ranks.js';

/** 구간의 칸(m)과, 한 칸을 낮은 건물과 높은 건물의 두 층으로 가르는 높이(m). 높은 건물 하나가 솟아도 그 옆의 낮은 건물들은 따로 가려진다. */
const cell = 32, storey = 18, alone = 4000;
/** 칸의 번호. 가로세로 네 칸씩 128m 안의 칸이 잇닿은 번호를 갖는다. 그 칸들을 한 무리로 묶어 시야 밖을 한 번에 건너뛴다(`flocksOf`). */
const cellKey = (x, z, size = cell) => { const a = Math.floor(x / size), b = Math.floor(z / size); return ((a >> 2) * 4096 + (b >> 2)) * 16 + (a & 3) * 4 + (b & 3); };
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
const mergeStep = 5e3, sortStep = 5e4;
/** 혼자서 한 걸음을 넘기는 덩어리는 안에서도 이만큼마다 쉰다. 주인이 없는 메시(계단과 옹벽, 옥상 상자)는 통째로 한 덩어리다. */
const bulk = 4500;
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

/** 그리지 않는 여백까지 0으로 두는 네 번째 성분: 방향은 자리 맞춤, 마감은 놓인 높이 + 1, 색은 1. */
const forms = {
  position: { Type: Float32Array, size: 3 }, normal: { Type: Int8Array, size: 4, scale: 127 }, color: { Type: Uint8Array, size: 4, scale: 255, fill: 255 },
  finish: { Type: Uint16Array, size: 4, half: true }, slot: { Type: Uint8Array, size: 4, normalized: true, slotPack: true },
  rim: { Type: Uint16Array, size: 3, half: true },
};
const wallColor = { Type: Uint8Array, size: 4, max: 7, sqrt: true, normalized: true, fill: 255 };
const bright = { Type: Uint16Array, size: 4, half: true, fill: THREE.DataUtils.toHalfFloat(1) };
const halfUv = { Type: Uint16Array, size: 2, half: true };
const halfUvNames = new Set(['Tiled roofs', farRoofs, 'Fortress wall', 'Wet banks', 'Viaduct concrete', 'Footbridges', 'Brook walls', 'Street records']);
const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
const isHalf = attribute => attribute.isFloat16BufferAttribute;

function formOf(name, sources, meshes) {
  if (name === 'color') {
    if (meshes?.some(mesh => (familyOf(mesh.name) ?? mesh.name) === 'Building part walls')) return wallColor;
    for (const { attributes } of sources) {
      const { color } = attributes;
      if (isHalf(color)) return bright;
      if (color.array instanceof Float32Array) for (let i = 0; i < color.array.length; i++) if (color.array[i] > 1) return bright;
    }
  }
  if (name === 'uv' && meshes?.some(mesh => halfUvNames.has(familyOf(mesh.name) ?? mesh.name))) return halfUv;
  const [{ attributes: { [name]: { array, itemSize, normalized } } }] = sources;
  return forms[name] ?? { Type: array.constructor, size: itemSize, normalized };
}

/** `source` 의 꼭짓점 `v` 를 `out` 의 `to` 번째 자리에 옮긴다. */
function carry(form, source, out, v, to, lift) {
  const { array, itemSize, normalized } = source, { size } = form, read = v * itemSize, write = to * size;
  if (form.slotPack) {
    const val = c => isHalf(source) ? fromHalfFloat(array[read + c]) : array[read + c];
    out[write] = Math.round(Math.min(255, Math.max(0, val(0))));
    out[write + 1] = Math.round(Math.min(1, Math.max(0, val(1))) * 255);
    out[write + 2] = Math.round(Math.min(1, Math.max(0, val(2))) * 255);
    out[write + 3] = Math.round(Math.min(25, Math.max(0, val(3))) / 25 * 255);
  } else if (form.max) {
    const half = isHalf(source);
    for (let c = 0; c < size; c++) {
      if (c >= itemSize) { out[write + c] = form.fill; continue; }
      let raw = half ? fromHalfFloat(array[read + c]) : array[read + c];
      if (!half && normalized) { const t = array[read + c] / 255; raw = (form.sqrt ? t * t : t) * form.max; }
      const ratio = Math.min(1, Math.max(0, raw / form.max));
      out[write + c] = Math.round((form.sqrt ? Math.sqrt(ratio) : ratio) * 255);
    }
  } else if (form.half) {
    if (isHalf(source)) for (let c = 0; c < size; c++) out[write + c] = array[read + c];
    else {
      const full = normalized ? 255 : 1;
      for (let c = 0; c < size; c++) out[write + c] = c < itemSize ? toHalfFloat(array[read + c] / full) : form.fill ?? toHalfFloat(1 + lift);
    }
  } else if (form.scale && array instanceof Float32Array) {
    const low = form.Type === Uint8Array ? 0 : -1;
    for (let c = 0; c < size; c++) out[write + c] = c < itemSize ? Math.round(Math.min(1, Math.max(low, array[read + c])) * form.scale) : form.fill ?? 0;
  } else for (let c = 0; c < size; c++) out[write + c] = array[read + c];
}

function carryAll(form, source, out, from, to, first, lift) { for (let v = from; v < to; v++) carry(form, source, out, v, first + v, lift); }

/** 꼭짓점 둘의 값이 모두 같은지. 이미 옮겨 적은 값끼리 견준다. */
function alike(outs, u, v) {
  for (const { out, form: { size } } of outs) for (let c = 0; c < size; c++) if (out[u * size + c] !== out[v * size + c]) return false;
  return true;
}

/** 색인이 없는 덩어리의 꼭짓점 가운데 모든 값이 같은 것을 한 덩어리 안에서 합쳐 `loose` 에 적는다. */
function dedupCorners(outs, bitViews, position, attributes, srcFrom, srcEnd, dstCorner, lift, table, mask, loose, vertex) {
  for (let v = srcFrom, d = dstCorner; v < srcEnd; v++, d++) {
    const to = vertex;
    for (let k = 0; k < outs.length; k++) carry(outs[k].form, attributes[outs[k].name], outs[k].out, v, to, lift);
    if (lift) position[to * 3 + 1] += lift;
    let h = 0x811c9dc5;
    for (let k = 0; k < outs.length; k++) {
      const size = outs[k].form.size, out = outs[k].out, b = bitViews[k], base = to * size;
      if (b) for (let c = 0; c < size; c++) { let val = b[base + c]; if (val === -0x80000000) val = 0; h = Math.imul(h ^ val, 0x01000193); }
      else for (let c = 0; c < size; c++) h = Math.imul(h ^ out[base + c], 0x01000193);
    }
    let slot = (h ^ (h >>> 16)) & mask, hit = -1;
    for (;;) {
      const other = table[slot];
      if (other < 0) { table[slot] = to; break; }
      if (alike(outs, other, to)) { hit = other; break; }
      slot = (slot + 1) & mask;
    }
    if (hit >= 0) loose[d] = hit;
    else { loose[d] = to; vertex++; }
  }
  return vertex;
}

/** 색인이 있어도 꼭짓점을 거의 나누지 않는 덩어리(`Building parts`, `Tiled roofs`)의 같은 꼭짓점을 한 덩어리 안에서 합친다. */
function dedupPiece(outs, bitViews, position, attributes, from, end, lift, table, mask, remap, vertex) {
  for (let v = from; v < end; v++) {
    const to = vertex;
    for (let k = 0; k < outs.length; k++) carry(outs[k].form, attributes[outs[k].name], outs[k].out, v, to, lift);
    if (lift) position[to * 3 + 1] += lift;
    let h = 0x811c9dc5;
    for (let k = 0; k < outs.length; k++) {
      const size = outs[k].form.size, out = outs[k].out, b = bitViews[k], base = to * size;
      if (b) for (let c = 0; c < size; c++) { let val = b[base + c]; if (val === -0x80000000) val = 0; h = Math.imul(h ^ val, 0x01000193); }
      else for (let c = 0; c < size; c++) h = Math.imul(h ^ out[base + c], 0x01000193);
    }
    let slot = (h ^ (h >>> 16)) & mask, hit = -1;
    for (;;) {
      const other = table[slot];
      if (other < 0) { table[slot] = to; break; }
      if (alike(outs, other, to)) { hit = other; break; }
      slot = (slot + 1) & mask;
    }
    if (hit >= 0) remap[v] = hit;
    else { remap[v] = to; vertex++; }
  }
  return vertex;
}

const fit = (array, length) => {
  if (array.length <= length * 1.12) return array.length === length ? array : array.subarray(0, length);
  const small = mapBuffers.array(array.constructor, length);
  small.set(array.subarray(0, length));
  mapBuffers.recycle(array);
  return small;
};

/** 한 덩어리로 들어온 삼각형을 32m 칸 차례로 다시 늘어놓는다. 단계는 덩어리 전체를 보고 정한 것을 그대로 옮긴다. 칸마다 { from, to, box } 를 돌려준다. */
function* scatterSteps(position, corners, kept, from, count, store) {
  const keys = room('keys', Int32Array, count / 3, store), spare = room('spare', Uint32Array, count, store), rank = room('rank', Uint8Array, count / 3, store), lots = new Map();
  const sortOut = (t, end) => { for (; t < end; t++) {
    const a = corners[from + t * 3] * 3, b = corners[from + t * 3 + 1] * 3, c = corners[from + t * 3 + 2] * 3;
    const key = keys[t] = (Math.floor((position[a] + position[b] + position[c]) / 3 / cell) * 4096 + Math.floor((position[a + 2] + position[b + 2] + position[c + 2]) / 3 / cell)) * 32 + Math.floor((position[a + 1] + position[b + 1] + position[c + 1]) / 3 / cell);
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
  } };
  for (let t = 0; t < count / 3; t += bulk) { sortOut(t, Math.min(count / 3, t + bulk)); yield; }
  spare.set(corners.subarray(from, from + count));
  rank.set(kept.subarray(from / 3, (from + count) / 3));
  let at = from;
  for (const lot of lots.values()) { lot.from = lot.next = at; at += lot.size; lot.to = at; }
  const putBack = (t, end) => { for (; t < end; t++) {
    const lot = lots.get(keys[t]), to = lot.next;
    kept[to / 3] = rank[t];
    corners[to] = spare[t * 3]; corners[to + 1] = spare[t * 3 + 1]; corners[to + 2] = spare[t * 3 + 2];
    lot.next += 3;
  } };
  for (let t = 0; t < count / 3; t += bulk * 2) { putBack(t, Math.min(count / 3, t + bulk * 2)); yield; }
  return lots.values();
}

/** 같은 재질의 메시들을 하나로 묶는다. 원래 도형의 배열은 비운다. 정점 2만 5천 개마다 쉬고, 혼자서 1만 2천 개를 넘는 덩어리는 그 안에서도 쉰다.
 * `wide` 면 주인이 없는 덩어리를 칸으로 나눈다: 조각 하나를 덮는 계단·옹벽·물가는 상자가 하나뿐이면 늘 시야에 걸린다.
 * `facing` 이 있으면 구간 안의 삼각형을 바라보는 쪽마다 모아, 카메라를 등진 쪽을 빼고 보낼 수 있게 한다. 옥상이 열린 외벽은 'open', 모두 닫힌 덩어리는 'closed' 다.
 * `sealed` 면 닫힌 껍질이다: 좁은 꺾임 면을 봉합 면으로 남겨, 벽과 벽 사이가 멀리서 벌어지지 않게 한다. */
export function* packSteps(meshes, { wide = false, facing = false, sealed = false } = {}) {
  const borrowed = [], store = takeRooms();
  let mesh;
  try {
    return mesh = yield* packedSteps(meshes, wide, facing, sealed, store, (Type, length) => { const array = mapBuffers.array(Type, length); borrowed.push(array); return array; });
  } finally {
    // 묶다가 조각이 떠나면 빌린 배열을 돌려준다. 다 묶은 배열은 도형이 GPU 에 올린 뒤 돌려준다.
    if (!mesh) for (const array of borrowed) mapBuffers.recycle(array);
    giveRooms(store);
  }
}

// 쉬는 함수 안의 반복은 최적화가 늦다. 꼭짓점을 도는 일은 따로 둔 함수에서 한다.
function boxOf({ geometry: { attributes: { position: { array } }, index }, from, count, y: lift, box: { min, max } }) {
  const order = index?.array;
  let west = Infinity, low = Infinity, north = Infinity, east = -Infinity, high = -Infinity, south = -Infinity;
  for (let i = from; i < from + count; i++) {
    const v = (order ? order[i] : i) * 3, x = array[v], y = array[v + 1] + lift, z = array[v + 2];
    if (x < west) west = x; if (x > east) east = x;
    if (y < low) low = y; if (y > high) high = y;
    if (z < north) north = z; if (z > south) south = z;
  }
  min.set(west, low, north);
  max.set(east, high, south);
}

/** 구간 하나의 삼각형이 드는 칸(방향과 층, 방향이 없으면 단계)을 센다. */
function tallySlots(position, loose, kept, lane, tally, from, to) {
  for (let t = from; t < to; t++) {
    if (lane) lane[t] = bandOf[kept[t]] * turned + wayOf(position, loose[t * 3] * 3, loose[t * 3 + 1] * 3, loose[t * 3 + 2] * 3);
    tally[lane ? lane[t] : steps - 1 - kept[t]]++;
  }
}
/** 센 칸 차례로 삼각형을 늘어놓는다. */
function fillSlots(loose, sorted, kept, lane, next, from, to) {
  for (let t = from; t < to; t++) {
    const slot = lane ? lane[t] : steps - 1 - kept[t], at = next[slot];
    next[slot] += 3;
    sorted[at] = loose[t * 3]; sorted[at + 1] = loose[t * 3 + 1]; sorted[at + 2] = loose[t * 3 + 2];
  }
}

function* packedSteps(meshes, wide, facing, sealed, store, borrow) {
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
  const floors = new Map();
  let done = 0;
  for (const piece of pieces) {
    boxOf(piece);
    const { min, max } = piece.box, key = piece.key = cellKey((min.x + max.x) / 2, (min.z + max.z) / 2);
    if (!(floors.get(key) <= min.y)) floors.set(key, min.y);
    piece.big = piece.count / 3 >= alone;
    if ((done += piece.count) > sortStep) { done = 0; yield; }
  }
  // 칸의 가장 낮은 바닥에서 재어 층을 가른다. 가까운 지붕과 먼 지붕은 상자가 같아 층도 같다.
  for (const piece of pieces) piece.key = piece.key * 2 + (piece.box.max.y - floors.get(piece.key) > storey ? 1 : 0);
  yield;
  pieces.sort((a, b) => a.key - b.key || a.big - b.big);
  const names = Object.keys(sources[0].attributes);
  const outs = names.map(name => { const form = formOf(name, sources, meshes); return { name, form, out: borrow(form.Type, room3 * form.size) }; });
  const bitViews = outs.map(({ form, out }) => form.Type === Float32Array ? new Int32Array(out.buffer, out.byteOffset, out.length) : null);
  // 벽 재질은 땅에서 잰 높이로 흙 튄 자국을 칠한다. 묶으면서 옮긴 높이를 따로 적는다.
  const lifts = names.includes('slot') && pieces.some(({ y }) => y) && borrow(Uint16Array, room3);
  const position = outs.find(({ name }) => name === 'position').out;
  const loose = borrow(Uint32Array, corners), sorted = borrow(Uint32Array, corners), kept = room('kept', Uint8Array, corners / 3, store);
  const groups = [], owners = [], ownerBoxes = [], homes = [];
  // 육교의 이음매를 지나는 면만 서 있는 모양과 끊긴 모양이 다르다. 예비 구간은 서 있을 때 셈에서 뺀다.
  const reserve = pieces.length === 1 && pieces[0].geometry.userData.reserve;
  let vertex = 0, corner = 0;
  done = 0;
  for (const piece of pieces) {
    const { geometry, y: lift, from, count, id, box } = piece, { attributes } = geometry, index = geometry.index?.array, first = vertex;
    if (index) {
      const size = attributes.position.count;
      if (!reserve && !from && size > count * 0.45) {
        let tableSize = 16;
        while (tableSize < size * 2) tableSize *= 2;
        const table = room('dedupTable', Int32Array, tableSize, store).fill(-1, 0, tableSize), mask = tableSize - 1;
        const remap = room('dedupMap', Int32Array, size, store);
        for (let at = 0; at < size; at += bulk) {
          vertex = dedupPiece(outs, bitViews, position, attributes, at, Math.min(size, at + bulk), lift, table, mask, remap, vertex);
          if (size > bulk) yield;
        }
        for (let i = 0; i < count; i++) loose[corner + i] = remap[index[i]];
      } else {
        for (const { name, form, out } of outs) for (let at = 0; at < size; at += mergeStep) {
          carryAll(form, attributes[name], out, at, Math.min(size, at + mergeStep), first, lift);
          if (size > bulk) yield;
        }
        if (lift) for (let v = first; v < first + size; v++) position[v * 3 + 1] += lift;
        for (let i = 0; i < count; i++) loose[corner + i] = first + index[from + i];
        vertex += size;
      }
    } else {
      // 삼각형마다 따로 적은 꼭짓점 가운데 모든 값이 같은 것을 한 덩어리 안에서 합친다.
      let tableSize = 16;
      while (tableSize < count * 2) tableSize *= 2;
      const table = room('dedupTable', Int32Array, tableSize, store).fill(-1, 0, tableSize), mask = tableSize - 1;
      for (let t = 0; t < count; t += bulk) {
        vertex = dedupCorners(outs, bitViews, position, attributes, from + t, from + Math.min(count, t + bulk), corner + t, lift, table, mask, loose, vertex);
        if (count > bulk) yield;
      }
    }
    if (lifts) lifts.fill(toHalfFloat(lift), first, vertex);
    const still = reserve?.[0]?.from ?? count, size = reserve?.[0]?.first ?? vertex - first;
    if (still > bulk) yield* rankSteps(position, first, size, loose, corner, still, kept.subarray(corner / 3), sealed, bulk, store);
    else rankTriangles(position, first, size, loose, corner, still, kept.subarray(corner / 3), sealed);
    const home = groups.length;
    if (piece.big || wide && id === undefined) {
      for (const lot of yield* scatterSteps(position, loose, kept, corner, still, store)) groups.push({ ...lot, big: true, first, low: box.max.y });
      if (reserve?.length) for (const [i, cut] of reserve.entries()) {
        const size = (reserve[i + 1]?.first ?? vertex) - cut.first;
        rankTriangles(position, cut.first, size, loose, cut.from, cut.to - cut.from, kept.subarray(cut.from / 3), sealed);
        cut.begin = groups.length;
        for (const lot of yield* scatterSteps(position, loose, kept, cut.from, cut.to - cut.from, store)) groups.push({ ...lot, big: true, first: cut.first });
        cut.end = groups.length;
      }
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
  const lane = facing ? room('lane', Uint8Array, corners / 3, store) : undefined;
  for (const [g, { from, to, first, box }] of groups.entries()) {
    tally.fill(0);
    tallySlots(position, loose, kept, lane, tally, from / 3, to / 3);
    let begin = from;
    for (let slot = 0; slot < slots; slot++) {
      const count = tally[slot] * 3;
      next[slot] = begin;
      if (turns) { turns.start[g * slots + slot] = begin; turns.sizes[g * slots + slot] = count; }
      begin += count;
      if (!turns) spans.sizes[g * steps + steps - 1 - slot] = begin - from;
      else if (slot % turned === turned - 1) { const band = (slot - turned + 1) / turned; for (let level = bands[band]; level < (bands[band - 1] ?? steps); level++) spans.sizes[g * steps + level] = begin - from; }
    }
    fillSlots(loose, sorted, kept, lane, next, from / 3, to / 3);
    spans.start[g] = from; spans.first[g] = first;
    if (facing === 'open') turns.low[g] = groups[g].low;
    spans.boxes.set([...box.min.toArray(), ...box.max.toArray()], g * 6);
    done += to - from;
    if (done > sortStep) { done = 0; yield; }
  }
  spans.first[n] = vertex;
  if (turns) spans.turns = turns;
  if (reserve?.length) {
    spans.count = reserve[0].begin;
    spans.asleep = new Uint8Array(n).fill(1, spans.count);
  } else spans.flocks = flocksOf(spans);
  mapBuffers.recycle(loose);
  const packed = new THREE.BufferGeometry();
  for (const { name, form, out } of outs) packed.setAttribute(name, attributeOf(name, form, fit(out, vertex * form.size)));
  if (lifts) packed.setAttribute('lift', attributeOf('lift', { size: 1, half: true }, fit(lifts, vertex)));
  const indexArray = vertex <= 65535 ? mapBuffers.array(Uint16Array, corners) : fit(sorted, corners);
  if (vertex <= 65535) { indexArray.set(sorted.subarray(0, corners)); mapBuffers.recycle(sorted); }
  packed.setIndex(new THREE.BufferAttribute(indexArray, 1));
  packed.boundingBox = groups.reduce((all, { box }) => all.union(box), new THREE.Box3());
  packed.boundingSphere = packed.boundingBox.getBoundingSphere(new THREE.Sphere());
  packed.userData.spans = spans;
  if (outs.some(({ form }) => form === wallColor)) packed.userData.wallColor = true;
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

/** 잇닿은 구간 넷 이상이 가로세로 160m 안에 들면 한 무리로 묶는다. 무리의 상자가 시야나 그리는 끝의 밖이면 `chooseSpans` 가 그 구간들을 하나씩 보지 않는다. */
function flocksOf({ count, boxes }) {
  const from = [], to = [], around = [];
  for (let i = 0, next; i < count; i = next) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (next = i; next < count; next++) {
      const b = next * 6, wide = Math.max(box[3], boxes[b + 3]) - Math.min(box[0], boxes[b]), deep = Math.max(box[5], boxes[b + 5]) - Math.min(box[2], boxes[b + 2]);
      if (next > i && Math.max(wide, deep) > cell * 5) break;
      for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], boxes[b + k]); box[k + 3] = Math.max(box[k + 3], boxes[b + k + 3]); }
    }
    if (next - i > 3) { from.push(i); to.push(next); around.push(...box); }
  }
  return from.length ? { from: Uint32Array.from(from), to: Uint32Array.from(to), boxes: Float32Array.from(around) } : undefined;
}

/** 땅의 색인을 `cell` m 칸(보통 32m)으로 다시 늘어놓고 칸마다 상자를 적는다. 단계는 없다. 높이를 셰이더가 정하는 땅은 `heights` 로 가장 낮은 곳과 높은 곳을 준다.
 * `laid` 는 메시를 눕혀 두는 물이다. 도형의 (x, y, z)가 지도의 (x, -z, 높이)이고, 상자는 눕힌 뒤의 자리로 적는다. */
export const cellSpans = (...args) => drain(cellSpanSteps(...args));

export function* cellSpanSteps({ index, attributes: { position: { array: at } } }, size = cell, heights, laid = false) {
  const { array, count } = index, lots = new Map(), keys = new Int32Array(count / 3), axes = laid ? [0, 2, 1] : [0, 1, 2], south = laid ? -1 : 1;
  const sortOut = (i, end) => { for (; i < end; i += 3) {
    const a = array[i] * 3, key = keys[i / 3] = cellKey(at[a], south * at[a + axes[2]], size);
    let lot = lots.get(key);
    if (!lot) lots.set(key, lot = { size: 0, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
    lot.size += 3;
    for (let k = 0; k < 3; k++) for (let axis = 0; axis < 3; axis++) { const value = (axis === 2 ? south : 1) * at[array[i + k] * 3 + axes[axis]]; if (value < lot.box[axis]) lot.box[axis] = value; if (value > lot.box[axis + 3]) lot.box[axis + 3] = value; }
  } };
  for (let i = 0; i < count; i += mergeStep * 3) { sortOut(i, Math.min(count, i + mergeStep * 3)); yield; }
  const spans = { count: lots.size, start: new Uint32Array(lots.size), sizes: new Uint32Array(lots.size * steps), boxes: new Float32Array(lots.size * 6), whole: true, ...laid && { laid, kind: 'water' } }, sorted = new array.constructor(count);
  let from = 0, n = 0;
  const order = [...lots].sort(([a], [b]) => a - b);
  if (heights) for (const { box } of lots.values()) [box[1], box[4]] = heights;
  for (const [, lot] of order) { spans.start[n] = lot.next = from; spans.sizes[n * steps] = lot.size; spans.boxes.set(lot.box, n++ * 6); from += lot.size; }
  const lay = (i, end) => { for (; i < end; i += 3) { const lot = lots.get(keys[i / 3]); for (let k = 0; k < 3; k++) sorted[lot.next++] = array[i + k]; } };
  for (let i = 0; i < count; i += sortStep * 3) { lay(i, Math.min(count, i + sortStep * 3)); yield; }
  index.array = sorted;
  spans.flocks = flocksOf(spans);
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
const families = [['Parts model', 'Building parts'], ['Parts wall', 'Building part walls'], ['Jongno named buildings', 'Named buildings'], ['Seoul civic buildings', 'Named buildings'], ['Facade civic', 'Facade civic'], ['Timber halls', 'Timber halls'], ['Tiled roofs', 'Tiled roofs'], [farRoofs, farRoofs], ['Fortress wall', 'Fortress wall'],
  ['Street records', 'Street records'], ['Brook walls', 'Brook walls'], ['Viaduct concrete', 'Viaduct concrete'], ['Tunnel steel', 'Tunnel steel'], ['Footbridges', 'Footbridges']];
/** 건물이 아니라 조각을 가로질러 선 것. 주인이 없는 삼각형은 32m 칸으로 나눈다. */
const across = new Set(['Street records', 'Brook walls', 'Viaduct concrete', 'Tunnel steel', 'Footbridges', 'Timber halls', 'Tiled roofs', farRoofs, 'Fortress wall']);
/** 닫힌 벽만 담은 묶음(tile-shapes.js 의 재질 열쇠나 묶음 이름). 등진 면은 앞면이나 지붕에 가려 있다. */
const facingOf = key => /^facade\b/.test(key) ? 'open' : /^(tile|foundation|Timber halls|Fortress wall)\b/.test(key) && 'closed';
/** 건물의 닫힌 껍질: 벽, 지붕, 기와, 기단과 성벽. 창틀과 난간, 장식은 다른 묶음이라 좁으면 뺀다. */
const sealedOf = key => /^(facade|roof|tile|foundation|Building part walls|Tiled roofs|Far tiled roofs|Fortress wall)\b/.test(key);
/** 다리와 땅처럼 이어져 있어 좁아도 빼면 틈이 보이는 것. 꼭짓점과 재질은 그대로 두고 색인만 칸으로 나눈다. */
const flat = new Set(['Bridge decks', 'Bridge paths', 'Bridge sides', 'Bridge footways', 'Bridge columns', 'Bridge abutments', 'Bridge superstructures', 'Viaduct decks', 'Rail bridge piers', 'Wet banks', 'Rail bed', 'Rail contacts', 'Road words', 'River shore', 'Site earth', 'Tunnel earth']);
/** 그림자를 던지는 땅. 본 카메라에서 땅의 끝보다 먼 칸은 그림자에도 넣지 않는다. */
const earthen = new Set(['Site earth', 'Tunnel earth', 'Street records']);
/** `spans.asleep` 에 적는 값. 그림자의 끝 밖이라 뺀 구간이다. 다른 까닭으로 쉬는 구간은 1 이다. */
export const tooFar = 2;
/** 그림자 지도는 눈이 조금 움직이는 동안 그대로 쓰므로 여유(`hold`)를 둔다. `anchor` 는 지도의 기준 눈(shadow-seat.js)이고, 없으면 지금 보는 카메라에서 잰다. */
function castNear(mesh) {
  const { spans } = mesh.geometry.userData, { boxes, count } = spans, asleep = spans.asleep = new Uint8Array(count);
  let some = false;
  spans.pick = (camera, viewer, anchor) => {
    if (some) { asleep.fill(0); some = false; }
    if (camera || !anchor && !viewer?.isPerspectiveCamera || viewer?.userData.flightPreparation) return;
    const eye = viewer?.matrixWorld.elements, { elements: place } = mesh.matrixWorld, { m, cast = m } = ruleOf('ground').end, end = cast * (1 + hold);
    spans.castEnd = cast;
    for (let i = 0; i < count; i++) {
      const out = anchor ? seatTurn(anchor, boxes, i * 6, place[12], place[13], place[14], end) : Number(boxAway(boxes, i * 6, eye[12] - place[12], eye[13] - place[13], eye[14] - place[14]) > end);
      if (out) { asleep[i] = out < 0 ? 1 : tooFar; some = true; }
    }
  };
}
export const familyOf = name => families.find(([head]) => name.startsWith(head))?.[1];

function splitMesh(mesh, limit = 60000) {
  const { geometry, parent } = mesh, { index, attributes } = geometry, vertCount = attributes.position.count;
  const idx = index.array, tag = new Int32Array(vertCount).fill(-1), local = new Int32Array(vertCount), remap = new Int32Array(vertCount), out = [];
  let gen = 0, used = 0, tris = [];
  const flush = () => {
    if (!tris.length) return;
    const g = new THREE.BufferGeometry();
    for (const [key, attr] of Object.entries(attributes)) {
      const { itemSize, array, normalized } = attr;
      const dst = new array.constructor(used * itemSize);
      for (let v = 0; v < used; v++) dst.set(array.subarray(remap[v] * itemSize, (remap[v] + 1) * itemSize), v * itemSize);
      if (isHalf(attr)) {
        const half = new THREE.Float16BufferAttribute([], itemSize);
        half.array = dst;
        half.count = used;
        g.setAttribute(key, half);
      } else g.setAttribute(key, new THREE.BufferAttribute(dst, itemSize, normalized));
    }
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(tris), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    for (const flag of ['whole', 'kept']) if (geometry.userData[flag]) g.userData[flag] = true;
    const sub = new THREE.Mesh(g, mesh.material);
    Object.assign(sub, { name: mesh.name, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, renderOrder: mesh.renderOrder });
    sub.layers.mask = mesh.layers.mask;
    if (mesh.userData.ringed) sub.userData.ringed = true;
    parent?.add(sub);
    out.push(sub);
    gen++; used = 0; tris = [];
  };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const add = (tag[a] !== gen ? 1 : 0) + (b !== a && tag[b] !== gen ? 1 : 0) + (c !== a && c !== b && tag[c] !== gen ? 1 : 0);
    if (tris.length && used + add > limit) flush();
    for (const v of [a, b, c]) if (tag[v] !== gen) { tag[v] = gen; local[v] = used; remap[used++] = v; }
    tris.push(local[a], local[b], local[c]);
  }
  flush();
  mesh.removeFromParent();
  geometry.dispose();
  return out;
}

const chunkable = new Set([farRoofs, 'Building parts', 'Named buildings', 'Fortress wall', 'Timber halls']);
function chunkLot(meshes, name) {
  if (!chunkable.has(name)) return [meshes];
  const ready = meshes.flatMap(m => m.geometry.index && m.geometry.attributes.position.count > 65535 && !m.geometry.userData.owners && m.userData.house === undefined ? splitMesh(m) : [m]);
  if (ready.length <= 1) return [ready];
  const est = ({ geometry: { attributes: { position }, index } }) => name === 'Building parts' && index && position.count > index.count * .45 ? Math.ceil(position.count * .67) : !index && name === 'Timber halls' ? Math.ceil(position.count * .68) : !index && name === farRoofs ? Math.ceil(position.count * .72) : position.count;
  let total = 0;
  for (const mesh of ready) total += est(mesh);
  const limit = 65535;
  if (total <= limit) return [ready];
  const ordered = ready.map(mesh => {
    const { geometry } = mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2;
    return { mesh, count: est(mesh), cx, cz, key: cellKey(cx, cz) };
  }).sort((a, b) => a.key - b.key);
  const bins = [];
  for (const { mesh, count, cx, cz } of ordered) {
    let best, bestDist = Infinity;
    for (const bin of bins) {
      if (bin.sum + count > limit) continue;
      const d = (bin.cx - cx) ** 2 + (bin.cz - cz) ** 2;
      if (d < bestDist) { bestDist = d; best = bin; }
    }
    if (best) {
      const n = best.meshes.length;
      best.cx = (best.cx * n + cx) / (n + 1);
      best.cz = (best.cz * n + cz) / (n + 1);
      best.meshes.push(mesh);
      best.sum += count;
    } else bins.push({ meshes: [mesh], sum: count, cx, cz });
  }
  return bins.map(bin => bin.meshes);
}

/** `group` 안에서 묶을 수 있는 메시를 재질마다 하나로 바꾼다. */
export function* packGroupSteps(group, nameOf = mesh => familyOf(mesh.name)) {
  const lots = new Map(), grounds = [];
  group.traverse(mesh => {
    if (mesh.isMesh && (flat.has(mesh.name) || mesh.userData.laid) && !mesh.geometry.userData.spans && onPage(mesh.geometry.attributes.position)) grounds.push(mesh);
    const { geometry, material, position: { x, z }, rotation, scale, castShadow, receiveShadow, renderOrder, layers, parent } = mesh, family = mesh.isMesh && nameOf(mesh);
    if (!family || mesh.isInstancedMesh || mesh.isBatchedMesh || Array.isArray(material) || material.transparent || geometry.userData.spans || geometry.userData.pooled || !onPage(geometry.attributes.position)
      || x || z || rotation.x || rotation.y || rotation.z || scale.x !== 1 || scale.y !== 1 || scale.z !== 1 || geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    const key = [family, material.uuid, castShadow, receiveShadow, renderOrder, layers.mask, parent.uuid, Boolean(mesh.userData.ringed), Boolean(geometry.index), Object.keys(geometry.attributes).sort()].join('|');
    if (!lots.has(key)) lots.set(key, []);
    lots.get(key).push(mesh);
  });
  for (const mesh of grounds) {
    const { geometry, userData: { laid } } = mesh;
    if (!geometry.index) {
      const { count } = geometry.attributes.position, array = new (count < 65535 ? Uint16Array : Uint32Array)(count);
      for (let i = 0; i < count; i++) array[i] = i;
      geometry.setIndex(new THREE.BufferAttribute(array, 1));
    }
    const spans = yield* cellSpanSteps(geometry, cell, undefined, laid);
    if (laid) yield* farWaterSteps(geometry, spans);
    geometry.userData.spans = spans;
    if (mesh.castShadow && earthen.has(mesh.name)) castNear(mesh);
    yield;
  }
  for (const raw of lots.values()) for (const meshes of chunkLot(raw, familyOf(raw[0].name) ?? nameOf(raw[0]))) {
    const [first] = meshes, { parent, userData: { house } } = first, mesh = yield* packSteps(meshes, { wide: across.has(first.name), facing: facingOf(nameOf(first)), sealed: sealedOf(nameOf(first)) });
    mesh.name = familyOf(first.name) ?? first.name;
    // 가는 선은 1화소보다 좁아도 색으로 보인다. 시야만 거르고 단계는 쓰지 않는다.
    if (nameOf(first) === 'lanes') mesh.geometry.userData.spans = yield* cellSpanSteps(mesh.geometry);
    // 주인이 없는 지붕은 삼각형마다 칸이 정해져 두 지붕의 칸이 어긋난다. 이때는 늘 가까운 지붕을 보낸다.
    if (rough.has(mesh.name)) { const { far, error } = rough.get(mesh.name); mesh.geometry.userData.spans.rough = { far, error: mesh.geometry.userData.owners ? error : Infinity }; }
    if (house !== undefined) mesh.userData.houses = true;
    if (first.userData.ringed) mesh.userData.ringed = true;
    if (mesh.castShadow && earthen.has(mesh.name)) castNear(mesh);
    parent.add(mesh);
    for (const old of meshes) old.removeFromParent();
    yield;
  }
}


/** 구간의 자리와 개수를 담는 목록. 단계마다 머무는 것, 나가는 것, 들어오는 것을 따로 담는다. */
const listOf = () => ({ starts: undefined, counts: undefined, drawn: 0, total: 0, end: -1 });
const single = [listOf()];
function put(list, from, some, bytes) {
  if (list.end === from) list.counts[list.drawn - 1] += some;
  else { list.starts[list.drawn] = from * bytes; list.counts[list.drawn++] = some; }
  list.end = from + some;
  list.total += some;
}

/** 상자가 시야 밖이거나 그리는 끝 밖이거나 원(stand-ring.js) 밖인가. `planes` 는 `chooseSpans` 가 채운다. */
function apart(boxes, b, sides, place, within, ring) {
  if (within || ring) {
    square[0] = boxes[b] + place[12]; square[1] = boxes[b + 2] + place[14]; square[2] = boxes[b + 3] + place[12]; square[3] = boxes[b + 5] + place[14];
    if (within && !within(square) || ring && ringSide(square[0], square[1], square[2], square[3]) === 2) return true;
  }
  for (let p = 0; p < sides; p += 4) if (planes[p] * boxes[planes[p] > 0 ? b + 3 : b] + planes[p + 1] * boxes[planes[p + 1] > 0 ? b + 4 : b + 1] + planes[p + 2] * boxes[planes[p + 2] > 0 ? b + 5 : b + 2] + planes[p + 3] < 0) return true;
  return false;
}
/** 그림자의 끝 밖이라 뺀 구간 가운데 해의 지도에 드는 것까지의 여유(m)를 기준 눈에 적는다. 눈이 이만큼 움직이기 전에는 그 구간이 끝 안에 들지 않는다. `missing` 이 거짓이면 이 메시에서 그런 구간을 아직 보지 못한 것이다. */
function crop(anchor, metres, boxes, b, sides, place) {
  if (metres >= anchor.room && anchor.missing !== false || apart(boxes, b, sides, place)) return;
  anchor.room = Math.min(anchor.room, metres);
  anchor.missing = true;
}
/** 원이나 먼 상자에 넘겨주지 않고 조건표의 끝에서 멈추는 종류. 끝이 `reach.draw` 인 다리와 철길은 위에서 볼 때 그 화면의 그리는 끝(`within`)까지 그린다. */
const ended = new Set(['bridge', 'rail', 'fence']);
/** 원에서 먼 상자에 넘겨주는 종류. 그림자는 원으로 자르지 않으므로 본 카메라에서 끝까지만 드리운다. 위에서 볼 때는 원이 없어 그대로 둔다. */
const handed = new Set(['wall', 'roof']);
const coverFirstKinds = new Set(['wall', 'roof', 'landmark', 'ruin']);
/** 원에 걸친 구간의 목록 번호. */
const rim = 3;
const planes = new Float64Array(24), facingMost = new Float64Array(ways), square = new Float64Array(4), around = new THREE.Matrix4();
/** 화면에서 이보다 좁은 것은 빼고 보낸다(화소). 닫힌 껍질의 좁은 꺾임 면은 남긴다(`sealedOf`). */
export const spanPixels = drawRules().reach.narrow;
/** 그림자 지도에서 이보다 좁은 것은 빼고 보낸다(텍셀). 모든 기기가 같다. */
export const shadowPixels = drawRules().reach.narrow;
/** 데스크톱의 화면에서 빼는 폭(화소). 0이면 빼지 않는다. 그림자 지도에는 쓰지 않는다. */
export const desk = { pixels: 0 };
/** 데스크톱은 모든 삼각형을 보낸다. 묶는 방법은 기기마다 같고 빼는 폭만 다르다.
 * 위에서 내려다볼 때는 벽 전체가 화면에 들어 창의 줄이 건물의 모습을 정하므로 더 좁은 것까지 보낸다. 값은 그 장에 묶인 모드의 조건표에서 읽는다. */
export const narrowest = (camera, handheld = touch) => camera.userData.mirror ? camera.userData.mirror.narrow : !handheld ? camera.isPerspectiveCamera ? desk.pixels : 0 : camera.userData.mapAerial ? stageEye().rules.reach.narrowAbove : stageEye().rules.reach.narrow;

const everyWay = (1 << turned) - 1;
/** 해의 그림자에 담을 방향. 해는 모든 구간에서 한 방향이므로 메시마다 한 번 정한다. `lit` 은 그림자 지도에 그리는 면이다(three.js 가 깊이 재질의 `side` 에 적는다).
 * 앞면만 그리는 재질은 해를 등진 쪽을, 뒷면만 그리는 재질은 해를 보는 쪽을 GPU 가 버린다. 그 쪽을 먼저 빼므로 옥상이 열린 외벽도 그림이 그대로다.
 * 두 면을 다 그리는 재질은 닫힌 덩어리에서만 등진 쪽을 뺀다. 해를 보는 면이 늘 더 가까워 깊이가 같다. */
function sunlitWays(sun, lit, open) {
  if (lit === THREE.DoubleSide && open) return everyWay;
  const sign = lit === THREE.BackSide ? -1 : 1, x = sun[8] * sign, z = sun[10] * sign;
  let faced = 1 << sloping | (sun[9] * sign < .05 ? 1 << below : 0);
  for (let w = 0; w < ways; w++) facingMost[w] = compass[w * 2] * x + compass[w * 2 + 1] * z;
  for (let w = 0; w < ways; w++) if (facingMost[w] > -.003 || facingMost[(w + 1) % ways] > -.003) faced |= 1 << w;
  return faced;
}

/** 구간마다 시야 안인지와 몇 단계까지 그릴지 정해 `starts` 와 `counts` 에 담는다. 담은 구간 수를 돌려주고 삼각형 꼭짓점 수는 `spans.total` 에 적는다.
 * `within` 은 세계 좌표의 네모가 그리는 끝 안에 걸치는지 답한다. 끝 밖의 꼭짓점은 셰이더가 버리므로 빼도 그림이 같다.
 * 그 끝 밖을 그리는 먼 땅은 `spans.beyond` 를 켠다.
 * `side` 가 1 이면 `region` 에 걸친 구간을 빼고, 2 면 걸친 구간만 담는다(cover-split.js).
 * `staged` 는 { rule, lists } 다. 조건표의 한 줄 `rule` 로 구간마다 단계를 정해 `lists` 의 그 단계 번째에 담는다.
 * `rule` 이 없으면 모두 0번에 담는다.
 * `part` 는 땅의 메시가 맡은 칸이다: `wet` 이 참이면 물 칸, 거짓이면 마른 칸(wet-cells.js), `far` 가 참이면 통째로 LOD 경계보다 먼 칸, 거짓이면 나머지다. 직교 카메라에는 먼 칸이 없다.
 * `line` 은 이 메시의 조건표 한 줄이다. 땅의 LOD 경계를 여기서 읽고, `spans.beyond` 를 켠 것과 `ended` 의 종류는 눈에서 이 줄의 끝까지만 그린다. 그림자도 본 카메라의 눈에서 잰 같은 끝까지만 드리운다. 안개는 보는 곳에서 재므로 눈이 떨어져 선 만큼 끝이 어긋나는 먼 땅과 먼 강은 `spans.room` 의 몫만큼 더 그린다.
 * `ring` 이 참이면 조각의 벽과 땅이 서는 원(stand-ring.js) 밖의 구간을 빼고, 원에 걸친 구간은 `lists` 의 3번에 담는다.
 * 그림자 지도의 네모 하나만 다시 그릴 때는(battle/shadow-patch.js) 카메라가 `userData.patch` 에 그 네 변을 적는다. 단계와 방향은 지도 전체의 카메라로 고르고 시야만 네모로 좁힌다.
 * 벽, 지붕, 흙, 나무의 그림자 끝은 지도의 기준 눈과 거기에 더한 눈(`userData.eye`, shadow-seat.js)에서 잰다. 통째로 굽거나, 네모만 다시 그리거나, 네 조각으로 나눠 그려도 같은 칸을 고른다. 그 눈이 없는 지도와 `ended` 의 종류는 지금 보는 카메라에서 잰다.
 * `lit` 은 해의 그림자를 그릴 때만 준다: 그림자 지도에 그리는 면(three.js 의 `FrontSide`·`BackSide`·`DoubleSide`)이다.
 * 전송 경로에서 `bytes` 를 주면 시작점만 바이트로 적는다. 기본값은 색인 단위다. */
export function chooseSpans(spans, matrixWorld, camera, height, starts, counts, within, side = 0, region, pixels = spanPixels, staged, part, line, ring = false, lit, bytes = 1) {
  const m = around.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrixWorld).elements;
  const { patch } = camera.userData;
  for (let i = 0; i < 6; i++) {
    const axis = i >> 1, sign = i % 2 ? -1 : 1, edge = patch && i < 4 ? patch[i] : 1;
    for (let k = 0; k < 4; k++) planes[i * 4 + k] = edge * m[k * 4 + 3] + sign * m[k * 4 + axis];
  }
  const scale = height / 2 * camera.projectionMatrix.elements[5], eye = camera.matrixWorld.elements, place = matrixWorld.elements;
  const ex = eye[12] - place[12], ey = eye[13] - place[13], ez = eye[14] - place[14], { count: many, boxes, sizes, start, asleep, rough, whole, turns, flocks } = spans, flat = camera.isPerspectiveCamera !== true;
  // 눈 쪽으로 당겨 그리는 산줄기는 카메라가 보는 끝보다 멀어도 보인다.
  const sides = spans.squeezed ? 20 : 24, lists = staged?.lists ?? single, { mirror } = camera.userData, kind = staged?.rule?.kind, landmark = kind === 'landmark';
  const coverFirst = side === 2 && coverFirstKinds.has(kind ?? spans.kind), coverAfter = coverFirst ? 0 : side;
  if (!staged) { single[0].starts = starts; single[0].counts = counts; }
  for (const list of lists) { list.drawn = list.total = 0; list.end = -1; }
  const plainFrom = part ? line.lod.m[0] : 0, stops = line && ended.has(line.kind), end = line && (spans.beyond || stops && !(camera.userData.mapAerial && line.end.m === stageEye().rules.reach.draw)) ? line.end.m * (1 + (spans.room ?? 0)) : Infinity;
  const viewer = flat && lit !== undefined ? stageEye().camera : undefined, anchor = flat && lit !== undefined ? camera.userData.eye : undefined;
  const casts = (anchor || viewer?.isPerspectiveCamera && !viewer.userData.mapAerial && !viewer.userData.flightPreparation) && handed.has(line?.kind);
  // 그림자 지도는 눈이 조금 움직이는 동안 그대로 쓰므로 벽에는 여유(`hold`)를 둔다. 여유가 없는 `ended` 의 종류는 기준 눈을 쓰지 않고 지금 보는 카메라에서 제 끝까지만 잰다.
  const fixed = casts ? anchor : undefined, seen = !fixed && (stops || casts) ? viewer?.matrixWorld.elements : undefined, furthest = casts ? line.end.m * (1 + hold) : end;
  const sx = seen ? seen[12] - place[12] : 0, sy = seen ? seen[13] - place[13] : 0, sz = seen ? seen[14] - place[14] : 0;
  if (spans.beyond) within = undefined;
  // 물은 64m 칸마다 가까운 도형과 먼 도형(water-far.js) 가운데 하나만 보낸다. 위에서 볼 때 조각의 물은 임포스터 자리 안이라 늘 가까운 도형이다.
  const { far } = spans, swaps = Boolean(far && staged?.rule && !flat && !mirror && !camera.userData.mapAerial);
  if (swaps) for (let i = far.from; i < many; i++) far.on[i - far.from] = stageAt(spans, staged.rule, i, boxAway(boxes, i * 6, ex, ey, ez), camera, scale, 0) === staged.rule.picture ? 1 : 0;
  const sunlit = lit === undefined || !turns ? everyWay : sunlitWays(eye, lit, turns.low[0] < Infinity);
  for (let i = 0, flock = 0; i < many; i++) {
    if (flocks?.from[flock] === i && apart(flocks.boxes, flock++ * 6, sides, place, within, ring)) { i = flocks.to[flock - 1] - 1; continue; }
    if (far && (i < far.from ? swaps && far.on[far.of[i]] : !swaps || !far.on[i - far.from])) continue;
    const b = i * 6;
    if (asleep?.[i]) {
      if (anchor && asleep[i] === tooFar) crop(anchor, seatAway(anchor, boxes, b, place[12], place[13], place[14]) - spans.castEnd, boxes, b, sides, place);
      continue;
    }
    if (fixed) {
      const metres = seatTurn(fixed, boxes, b, place[12], place[13], place[14], furthest);
      if (metres > 0) crop(fixed, metres - line.end.m, boxes, b, sides, place);
      if (metres) continue;
    } else if (seen && boxAway(boxes, b, sx, sy, sz) > furthest) continue;
    if (part) {
      if (Boolean(spans.wet?.[i]) !== part.wet) continue;
      const dx = Math.max(boxes[b] - ex, 0, ex - boxes[b + 3]), dy = Math.max(boxes[b + 1] - ey, 0, ey - boxes[b + 4]), dz = Math.max(boxes[b + 2] - ez, 0, ez - boxes[b + 5]);
      if ((!flat && dx * dx + dy * dy + dz * dz >= plainFrom * plainFrom) !== part.far) continue;
    }
    // 거르는 차례는 거리의 끝, 화면 밖, 건물에 가린 것이다. 앞의 것일수록 셈이 적다.
    if (within) {
      square[0] = boxes[b] + place[12]; square[1] = boxes[b + 2] + place[14]; square[2] = boxes[b + 3] + place[12]; square[3] = boxes[b + 5] + place[14];
      if (!within(square)) continue;
    }
    if (mirror && unmirrored(camera, landmark, boxes[b] + place[12], boxes[b + 1] + place[13], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 4] + place[13], boxes[b + 5] + place[14])) continue;
    const where = ring ? ringSide(boxes[b] + place[12], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 5] + place[14]) : 0;
    if (where === 2) continue;
    let out = false;
    for (let p = 0; p < sides && !out; p += 4) {
      out = planes[p] * boxes[planes[p] > 0 ? b + 3 : b] + planes[p + 1] * boxes[planes[p + 1] > 0 ? b + 4 : b + 1] + planes[p + 2] * boxes[planes[p + 2] > 0 ? b + 5 : b + 2] + planes[p + 3] < 0;
    }
    if (out) continue;
    if (coverFirst && !region.touches(boxes[b] + place[12], boxes[b + 1] + place[13], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 4] + place[13], boxes[b + 5] + place[14])) continue;
    if (!flat && coveredByBuildings(camera, boxes[b] + place[12], boxes[b + 1] + place[13], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 4] + place[13], boxes[b + 5] + place[14])) continue;
    if (coverAfter && region.touches(boxes[b] + place[12], boxes[b + 1] + place[13], boxes[b + 2] + place[14], boxes[b + 3] + place[12], boxes[b + 4] + place[13], boxes[b + 5] + place[14]) !== (coverAfter === 2)) continue;
    let away = 1;
    if (!flat) {
      const dx = Math.max(boxes[b] - ex, 0, ex - boxes[b + 3]), dy = Math.max(boxes[b + 1] - ey, 0, ey - boxes[b + 4]), dz = Math.max(boxes[b + 2] - ez, 0, ez - boxes[b + 5]);
      away = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (away > end) continue;
    }
    // 위에서 내려다보는 직교 카메라는 늘 자세한 지붕을 고른다. 그림자는 차이가 한 텍셀보다 작은 범위부터 먼 지붕을 쓴다.
    if (rough && rough.far !== (pixels > 0 && (!flat || lit !== undefined) && rough.error * scale < away)) continue;
    const level = whole ? 0 : levelFor(pixels * away / scale);
    const count = sizes[i * steps + level];
    if (!count) continue;
    const at = where ? rim : far ? i < far.from ? 0 : staged.rule.picture : staged?.rule ? stageAt(spans, staged.rule, i, away, camera, scale, Math.max(boxes[b + 3] - boxes[b], boxes[b + 4] - boxes[b + 1], boxes[b + 5] - boxes[b + 2])) : 0;
    const list = lists[at];
    if (turns && count >= few * 3 && (flat ? sunlit !== everyWay : away >= turnFrom && (ey - turns.low[i]) * roofSpan * scale < away * away)) {
      let faced = sunlit;
      if (!flat) {
        // 방위마다 상자에서 가장 앞을 보는 점의 값. 이웃한 두 방위가 모두 0보다 작으면 그 사이를 보는 벽은 모두 등지고 있다.
        for (let w = 0; w < ways; w++) { const x = compass[w * 2], z = compass[w * 2 + 1]; facingMost[w] = x * (ex - boxes[x > 0 ? b : b + 3]) + z * (ez - boxes[z > 0 ? b + 2 : b + 5]); }
        faced = 1 << sloping | (ey <= boxes[b + 4] ? 1 << below : 0);
        for (let w = 0; w < ways; w++) if (facingMost[w] >= 0 || facingMost[(w + 1) % ways] >= 0) faced |= 1 << w;
      }
      for (let band = 0, at = i * bands.length * turned; band <= bandOf[level]; band++) for (let w = 0; w < turned; w++, at++) {
        const some = turns.sizes[at];
        if (!some || !(faced >> w & 1)) continue;
        put(list, turns.start[at], some, bytes);
      }
      continue;
    }
    put(list, start[i], count, bytes);
  }
  spans.total = 0;
  for (const { total } of lists) spans.total += total;
  return lists[0].drawn;
}

/** 종류마다 읽는 조건표의 줄. 벽은 재질의 종류로, 땅은 맡은 칸(`groundPart`)으로, 나머지는 구간 목록의 `spans.kind` 나 재질의 종류로 찾는다. 화면(전투, 일반모드, 터치)이 바뀌면 다시 적는다. */
const own = { from: undefined, lines: undefined };
const endOf = (material, lit) => { const kind = stageKind(material); return ended.has(kind) || lit !== undefined && handed.has(kind) ? kind : undefined; };
export function ruleOf(kind) {
  const { rules } = stageEye();
  if (rules !== own.from) { own.from = rules; own.lines = { wall: rules.wall, roof: rules.roof, trim: rules.trim, landmark: rules.landmark, ruin: rules.ruin, ground: rules.ground, water: rules.water, ridge: rules.ridge, bridge: rules.bridge, rail: rules.rail, deck: rules.deck, lamp: rules.lamp, fence: rules.fence }; }
  return own.lines[kind];
}

/** 묶음 메시를 그릴 때 three.js 가 부르는 `drawElements` 한 번을 고른 구간들의 명령 하나로 바꾼다. 재질과 셰이더는 그대로다. `within` 은 화면에만 쓴다. 그림자의 끝은 `chooseSpans` 가 조건표에서 읽는다.
 * 단계가 있는 재질(stage-paint.js)이면 단계마다 한 번씩 그 단계의 재질로 보낸다. 메시를 늘리지 않고, 고르기는 메시마다 한 번이다. */
export function spanSender(renderer, within, region) {
  const gl = renderer.getContext(), { info } = renderer, multi = gl.getExtension('WEBGL_multi_draw'), draw = gl.drawElements, plain = gl.drawArrays, update = info.update, size = new THREE.Vector2();
  const lists = Array.from({ length: rim + 1 }, listOf), staged = { rule: undefined, lists };
  /** 목록 하나에 담을 수 있는 구간 수. */
  let most = 0;
  function widen(count) {
    if (count <= most) return;
    most = count * 2;
    for (const list of lists) { list.starts = new Int32Array(most); list.counts = new Int32Array(most); }
  }
  widen(128);
  // `now` 는 보내는 목록이다. 비어 있으면(`undefined`) 구간이 없는 메시라 three.js 의 명령을 그대로 보낸다. `set` 은 지금 메시의 단계별 재질, `edge` 는 원에 걸친 칸의 재질이다.
  const hidden = listOf();
  let now, set, edge, cut = false, alone = 0;
  gl.drawElements = function(mode, count, type, offset) {
    if (!now) return draw.call(gl, mode, count, type, offset);
    const { drawn, starts, counts } = now;
    if (!drawn) return;
    if (multi) multi.multiDrawElementsWEBGL(mode, counts, 0, type, starts, 0, drawn);
    else for (let i = 0; i < drawn; i++) draw.call(gl, mode, counts[i], type, starts[i]);
  };
  gl.drawArrays = function(...args) {
    if (now?.loose) loose(args[0], now); else if (!now || now.drawn) plain.apply(gl, args);
  };
  /** 색인 없는 목록 하나. 구간의 시작과 길이는 꼭짓점의 수다. */
  function loose(mode, { from, drawn, starts, counts }) {
    if (multi) multi.multiDrawArraysWEBGL(mode, starts, from, counts, from, drawn);
    else for (let i = from; i < from + drawn; i++) plain.call(gl, mode, starts[i], counts[i]);
  }
  info.update = (count, mode, instances) => {
    if (!now) update(count, mode, instances);
    else if (now.drawn) update(now.total, mode, 1);
  };
  // 고른 구간이 없는 메시는 재질과 빛 값도 올리지 않는다. 재질을 처음 쓰는 그림은 그대로 두어 텍스처와 셰이더를 준비한다.
  const send = renderer.renderBufferDirect, upright = new THREE.Matrix4(), owned = new WeakMap();
  const ready = material => renderer.properties.get(material).__version === material.version;
  if (send) renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    // 무너진 조각의 묶음(battle/cut-batch.js)은 재질과 단계마다 목록을 하나씩 들고 온다.
    if (object.sheaves) {
      for (let i = 0; i < object.sheaves.length; i++) if (object.sheaves[i].drawn) { now = object.sheaves[i]; send(camera, scene, geometry, now.material, object, group); }
      now = undefined;
      return;
    }
    // 재질을 여럿 든 메시(남은 벽)는 묶음(group)마다 단계를 적어 둔다.
    if (group?.stage) {
      const stages = stagesOf(material);
      stages.refresh(stageFrame());
      material = stages.pick(group.stage, true);
    }
    // 칸으로 나누지 않은 모형은 통째로 한 단계다.
    if (alone < 0) { send(camera, scene, geometry, edge, object, group); return; }
    if (alone) { send(camera, scene, geometry, set.pick(alone, cut), object, group); return; }
    const empty = now && !now.drawn || geometry.drawRange.count === 0 || object.isInstancedMesh && object.count === 0;
    if (!empty || !ready(material)) send(camera, scene, geometry, material, object, group);
    if (!set && !edge) return;
    // 가까운 단계는 위에서 메시의 재질로 보냈다. 나머지 단계와 원에 걸친 칸을 보낸다.
    const first = now, stages = set, last = edge;
    for (let at = 1; at < lists.length; at++) if (lists[at].drawn) {
      now = lists[at];
      send(camera, scene, geometry, at === rim ? last : stages.pick(at, cut), object, group);
    }
    now = first;
  };
  const choose = (mesh, camera, height, near, side, lit) => {
    const { geometry: { userData: { spans }, drawRange }, material } = mesh;
    // 셰이더를 준비하는 첫 그림은 삼각형 하나만 그린다. 도형을 바꿔 든 메시는 구간이 없을 때도 있다. 달리며 색인을 다시 모으는 먼 땅은 모은 만큼(`spans.drawn`)을 그린다.
    if (!spans || drawRange.count !== (spans.drawn ?? Infinity)) return;
    // 그림자는 색을 내지 않아 단계가 없다. 그림자는 원으로 자르지도 않는다.
    set = camera.isPerspectiveCamera ? stagesOf(material) ?? (spans.far && farWaterOf(material)) : undefined;
    const ringed = mesh.userData.ringed && ringOn(camera), frame = set || ringed ? stageFrame() : undefined;
    if (set) { set.refresh(frame); cut = !camera.userData.mirror && (side === 2 || side !== 1 && set.fades(material)); }
    staged.rule = set && ruleOf(set.kind);
    edge = ringed ? set?.edge ?? edgeOf(material, frame) : undefined;
    chooseSpans(spans, spans.laid ? upright.copyPosition(mesh.matrixWorld) : mesh.matrixWorld, camera, height, undefined, undefined, near, side, region, lit === undefined ? narrowest(camera) : shadowPixels, staged, mesh.userData.groundPart, ruleOf(mesh.userData.groundPart ? 'ground' : spans.kind ?? endOf(material, lit)), Boolean(edge), lit, spans.indexBytes);
    now = lists[0];
  };
  /** 구간이 없는 메시는 통째로 그리는 끝 밖이거나 건물에 가렸을 때 보내지 않는다. 자른 조각(battle/cut.js)은 화면 밖을 거를 때 끝과 가림까지 보고, 여기서는 단계만 고른다. */
  const ball = new THREE.Sphere(), reached = new Float64Array(4), boxOf = geometry => { geometry.computeBoundingBox(); return geometry.boundingBox; }, sphereOf = geometry => { geometry.computeBoundingSphere(); return geometry.boundingSphere; };
  const tallOf = geometry => { const { min, max } = geometry.boundingBox ?? boxOf(geometry); return max.y - min.y; };
  function shorten(mesh, far) {
    const { geometry, material } = mesh, { picked } = geometry?.userData ?? {};
    if (!mesh.isMesh || mesh.isBatchedMesh || Object.hasOwn(mesh, 'onBeforeRender') || Object.hasOwn(mesh, 'onAfterRender')) return;
    if (mesh.isInstancedMesh) { if (stagesOf(material)) flock(mesh); return; }
    if (!geometry.boundingSphere || [material].flat().some(each => each.isShaderMaterial)) return;
    // 돌려 쓰는 조각의 단계는 도형에 적는다. 조각을 내줄 때 cut.js 가 앞 단계를 지운다.
    const state = picked ? geometry.userData : { count: 1 };
    if (picked) stateOf(state);
    mesh.onBeforeRender = (_, scene, camera) => {
      const { center: { x, y, z }, radius } = ball.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
      reached[0] = x - radius; reached[1] = z - radius; reached[2] = x + radius; reached[3] = z + radius;
      if (picked ? !(geometry.drawRange.count > 3) : geometry.drawRange.count !== Infinity) return;
      if (!picked && within && !far && !within(reached)) { now = hidden; return; }
      if (!camera.isPerspectiveCamera) return;
      if (!picked && coveredByBuildings(camera, x - radius, y - radius, z - radius, x + radius, y + radius, z + radius)) { now = hidden; return; }
      const where = mesh.userData.ringed && ringOn(camera) ? ringSide(reached[0], reached[1], reached[2], reached[3]) : 0;
      if (where === 2) { now = hidden; return; }
      if (where) { edge = edgeOf(mesh.material, stageFrame()); alone = -1; return; }
      const found = stagesOf(mesh.material);
      if (camera.userData.mirror && unmirrored(camera, found?.kind === 'landmark', x - radius, y + radius - tallOf(geometry), z - radius, x + radius, y + radius, z + radius)) { now = hidden; return; }
      if (!found) return;
      // 한 채로 된 것은 이끄는 메시(`lead`)의 거리로 함께 바뀐다.
      const { elements: eye } = camera.matrixWorld, { lead = mesh } = mesh.userData;
      if (lead !== mesh) ball.copy(lead.geometry.boundingSphere).applyMatrix4(lead.matrixWorld);
      standAlone(mesh, state, found, Math.hypot(ball.center.x - eye[12], ball.center.y - eye[13], ball.center.z - eye[14]) - ball.radius, camera);
    };
    mesh.onAfterRender = after;
  }
  const sight = new THREE.Frustum();
  /** 바닥판 여러 장을 구운 메시(battle/ruin-mounts.js). 판마다 제 공으로 화면 밖, 끝, 가림, 원, 거울을 차례로 거르고 이끄는 기둥의 거리로 단계를 고른다. 같은 단계의 판은 명령 하나로 나가고, 다르면 단계마다 따로 나간다. */
  function layered(mesh, far) {
    if (Object.hasOwn(mesh, 'onBeforeRender') || Object.hasOwn(mesh, 'onAfterRender')) return;
    const { geometry } = mesh, { slabs } = geometry.userData, { heights, corners } = slabs, state = { count: heights.length }, bytes = geometry.index.array.BYTES_PER_ELEMENT;
    stateOf(state);
    mesh.onBeforeRender = (_, scene, camera) => {
      const many = geometry.drawRange.count / corners;
      // 셰이더를 준비하는 그림은 삼각형 하나만 그린다. 판의 수로 나누어떨어지는 구간만 고른다.
      if (!Number.isInteger(many)) return;
      const found = stagesOf(mesh.material), flat = !camera.isPerspectiveCamera, ringed = mesh.userData.ringed && ringOn(camera), { elements: eye } = camera.matrixWorld, { lead } = mesh.userData;
      sight.setFromProjectionMatrix(around.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      for (const list of lists) { list.drawn = list.total = 0; list.end = -1; }
      ball.copy(lead.geometry.boundingSphere).applyMatrix4(lead.matrixWorld);
      const metres = Math.max(0, Math.hypot(ball.center.x - eye[12], ball.center.y - eye[13], ball.center.z - eye[14]) - ball.radius), scale = flat || !found ? 1 : pixelScale(camera, target());
      for (let i = 0; i < many; i++) {
        ball.center.set(0, heights[i], 0); ball.radius = slabs.radius;
        const { center: { x, y, z }, radius } = ball.applyMatrix4(mesh.matrixWorld);
        if (!sight.intersectsSphere(ball)) continue;
        reached[0] = x - radius; reached[1] = z - radius; reached[2] = x + radius; reached[3] = z + radius;
        if (within && !far && !within(reached)) continue;
        let at = 0;
        if (!flat) {
          if (coveredByBuildings(camera, x - radius, y - radius, z - radius, x + radius, y + radius, z + radius)) continue;
          const where = ringed ? ringSide(reached[0], reached[1], reached[2], reached[3]) : 0;
          if (where === 2) continue;
          // 거울과 단계는 낱장일 때처럼 키우기 전 상자의 길이 1m로 잰다.
          if (!where && camera.userData.mirror && unmirrored(camera, found?.kind === 'landmark', x - radius, y + radius - 1, z - radius, x + radius, y + radius, z + radius)) continue;
          at = where ? rim : found ? stageAt(state, ruleOf(found.kind), i, metres, camera, scale, 1) : 0;
        }
        put(lists[at], i * corners, corners, bytes);
      }
      let only = -1, kinds = 0;
      for (let at = 0; at < lists.length; at++) {
        if (!lists[at].drawn) continue;
        only = at; kinds++;
      }
      if (!kinds) { now = hidden; return; }
      if (lists[1].drawn || lists[2].drawn) { set = found; set.refresh(stageFrame()); cut = !camera.userData.mirror && set.fades(mesh.material); }
      if (lists[rim].drawn) edge = edgeOf(mesh.material, stageFrame());
      now = lists[kinds === 1 ? only : 0];
      alone = kinds > 1 ? 0 : only === rim ? -1 : only;
    };
    mesh.onAfterRender = after;
  }
  /** 칸으로 나누지 않은 메시의 단계를 정한다. `metres` 는 눈에서 가장 가까운 곳까지다. */
  function standAlone({ geometry, material }, state, found, metres, camera) {
    const { min, max } = geometry.boundingBox ?? boxOf(geometry);
    alone = stageAt(state, ruleOf(found.kind), 0, Math.max(0, metres), camera, pixelScale(camera, target()), Math.max(max.x - min.x, max.y - min.y, max.z - min.z));
    if (!alone) return;
    set = found; set.refresh(stageFrame()); cut = !camera.userData.mirror && set.fades(material);
  }
  /** 여럿 세운 전용 모형은 가장 가까운 것의 단계를 함께 쓴다. 화면 밖과 가린 것은 묶음을 채우는 곳(detail-range)이 하나씩 고른다. 원에서 넘겨주는 온실은 한데 모여 있어 통째로 가른다. */
  function flock(mesh) {
    const state = { count: 1 };
    mesh.onBeforeRender = (_, scene, camera) => {
      if (mesh.userData.ringed && ringOn(camera)) {
        const { center: { x, z }, radius } = ball.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld), where = ringSide(x - radius, z - radius, x + radius, z + radius);
        if (where === 2) { now = hidden; return; }
        if (where) { edge = edgeOf(mesh.material, stageFrame()); alone = -1; return; }
      }
      const { geometry, count, instanceMatrix: { array } } = mesh, { elements: eye } = camera.matrixWorld, { elements: place } = mesh.matrixWorld;
      if (!camera.isPerspectiveCamera || !count || geometry.drawRange.count !== Infinity || !geometry.attributes.position) return;
      const { radius, center } = geometry.boundingSphere ?? sphereOf(geometry), wide = center.length() + radius;
      let least = Infinity;
      for (let i = 0; i < count * 16; i += 16) least = Math.min(least, Math.hypot(array[i + 12] + place[12] - eye[12], array[i + 13] + place[13] - eye[13], array[i + 14] + place[14] - eye[14]));
      standAlone(mesh, state, stagesOf(mesh.material), least - wide, camera);
    };
    mesh.onAfterRender = after;
  }
  let seat;
  const target = () => renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).height;
  const after = () => { now = set = edge = undefined; alone = 0; };
  /** 거리와 가림을 스스로 가리는 묶음(tree-patches.js)이 이번 카메라에 쓰지 않을 구간을 `spans.asleep` 에 적는다. 그림자에는 화면을 보는 카메라(`viewer`)와 지도의 기준 눈(`anchor`)만 주어 그 끝까지만 고른다. */
  const settle = (mesh, camera, viewer, anchor) => mesh.geometry.userData.spans?.pick?.(camera, viewer, anchor);
  /** 물은 거울의 행렬과 보인 화소를 세는 일(river-sight.js)을 이미 걸어 두었다. 그 일을 먼저 하고 고른다. */
  function hang(mesh) {
    if (!owned.has(mesh)) owned.set(mesh, ['onBeforeRender', 'onAfterRender'].map(key => Object.hasOwn(mesh, key) ? mesh[key] : undefined));
    const [ready, done] = owned.get(mesh);
    mesh.onBeforeRender = (_, scene, camera) => { ready?.(_, scene, camera); settle(mesh, camera); choose(mesh, camera, target(), within, mesh.userData.coverSide); };
    mesh.onBeforeShadow = (_, object, camera, shadowCamera, geometry, depth) => {
      // 해의 지도를 굽는 동안, 끝 밖의 칸을 뺀 메시를 기준 눈에 적는다. 눈이 다가가면 그 메시의 새 칸만 덧붙인다(shadow-append.js).
      const anchor = shadowCamera?.userData.eye, notes = Boolean(anchor?.meshes) && !anchor.adding && !shadowCamera.userData.patch;
      if (notes) anchor.missing = false;
      settle(mesh, undefined, camera, anchor);
      choose(mesh, shadowCamera, target(), undefined, undefined, depth?.side ?? THREE.DoubleSide);
      if (notes && anchor.missing && !anchor.meshes.includes(mesh)) anchor.meshes.push(mesh);
    };
    mesh.onAfterRender = done ? () => { done(); after(); } : after;
    mesh.onAfterShadow = after;
  }
  return {
    hang,
    /** 한 장의 시작에 부른다. 화면을 그릴 카메라와 전투인지, 터치 기기인지를 받아 단계를 고를 준비를 한다. 전투가 멈춰 있어도 넘어가던 칸이 마치도록 실제 시각을 쓴다. 상자와 차, 간판도 같은 그림의 화소로 단계를 고른다. 카메라나 모드가 앞 장과 다르면 참을 준다. `owner` 와 `release` 는 화면을 맡은 지도와, 그 지도가 단계의 이력과 함께 놓을 것이다(stage-pick.js). */
    stand(camera, options, owner, release) { const high = target(); measurePixels(high); seat = owner; return openStages(camera, high, options, owner, release); },
    /** `far` 는 그리는 끝 밖에서도 보이는 것(먼 땅, 먼 명소)이다. */
    attach(root, far = false) {
      root.traverse(mesh => {
        const { spans, slabs } = mesh.geometry?.userData ?? {};
        if (slabs) { layered(mesh, far); return; }
        if (!spans) { shorten(mesh, far); return; }
        spans.indexBytes ??= mesh.geometry.index.array.BYTES_PER_ELEMENT;
        // 무너질 장식(detail-range/fallen.js)은 처음 붙는 그래픽 연결에서만 색인을 고친다.
        spans.connect?.(gl, Boolean(multi));
        widen(spans.start.length * (spans.turns ? turned * bands.length : 1));
        hang(mesh);
      });
    },
    /** 지도를 닫는다. 이 지도가 화면을 맡고 있었으면 그 단계와 가림도 놓는다. */
    close() { if (seat) closeStages(seat, { touch }); if (send) renderer.renderBufferDirect = send; gl.drawElements = draw; gl.drawArrays = plain; info.update = update; },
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

/** 떼어 낼 때 읽지 않는 속성. */
const unread = name => name === 'coverOwner' || name === 'lift';

/** 묶음에서 꼭짓점 `[first, first + count)` 를 쓰는 삼각형만 따로 떼어 낸다. 색인은 떼어 낸 꼭짓점 기준이고 마감은 세 성분으로 푼다. `wanted` 로 삼각형을 더 고른다. */
export function cutOut(mesh, home, first, count, wanted) {
  const { geometry } = mesh, { spans } = geometry.userData, from = spans.start[home], last = homeEnd(spans, home) - 1, total = spans.start[last] + spans.sizes[last * steps] - from, index = part(geometry.index, from, total), attributes = {}, corners = [];
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (unread(name)) continue;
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

/** `cutOut` 이 읽는 값을 작업 스레드에 넘길 사본으로 뜬다. 풀지 않고 묶음의 형식 그대로다. `half` 는 반정밀도 실수다. */
export function spanCopy({ geometry }, home, first, count) {
  const { spans } = geometry.userData, from = spans.start[home], last = homeEnd(spans, home) - 1, total = spans.start[last] + spans.sizes[last * steps] - from;
  const own = (attribute, at, length) => attribute.resting ? attribute.read(at, length) : attribute.array.slice(at, at + length);
  const attributes = Object.entries(geometry.attributes).filter(([name]) => !unread(name))
    .map(([name, attribute]) => ({
      name, array: own(attribute, first * attribute.itemSize, count * attribute.itemSize), size: attribute.itemSize, normalized: attribute.normalized, half: Boolean(isHalf(attribute)),
      ...name === 'slot' && attribute.normalized && attribute.array instanceof Uint8Array ? { slotScale: [255, 1, 1, 25] } : {},
      ...name === 'color' && geometry.userData.wallColor && attribute.normalized && attribute.array instanceof Uint8Array ? { colorGamma: 7 } : {},
    }));
  return { first, count, index: own(geometry.index, from, total), attributes };
}
