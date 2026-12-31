// 정본: [담장과 옹벽](../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
import * as THREE from 'three';
import { drain } from './steps.js';

/** Three numbers a corner, between -1 and 1 or 0 and 1, as whole bytes with a fourth that keeps each corner on four. */
export function bytes(values, Type = Int8Array, full = 127) {
  const out = new Type(values.length / 3 * 4).fill(Type === Uint8Array ? full : 0), low = Type === Uint8Array ? 0 : -1;
  for (let at = 0; at < values.length / 3; at++) for (let axis = 0; axis < 3; axis++) out[at * 4 + axis] = Math.round(Math.min(1, Math.max(low, values[at * 3 + axis])) * full);
  return new THREE.BufferAttribute(out, 4, true);
}

/** Colours in four bytes a corner. Linear light under 1 loses nothing that shows. */
export const colorBytes = values => bytes(values, Uint8Array, 255);

/** 칠한 묶음의 색 배열. 바이트는 0~1, 16비트는 1을 넘는 색까지 담은 반정밀도 실수다. 배열을 복사하지 않는다. */
export function paintedColors(array) {
  if (array instanceof Uint8Array) return new THREE.BufferAttribute(array, 4, true);
  const attribute = new THREE.Float16BufferAttribute([], 4);
  attribute.array = array;
  attribute.count = array.length / 4;
  return attribute;
}

/** 도형의 방향과 색을 꼭짓점마다 4바이트씩으로 바꾼다. 마감 값은 그대로 둔다: 건물을 자르는 코드가 성분을 하나씩 읽는다. */
export function smallParts(geometry) {
  const { normal, color } = geometry?.attributes ?? {};
  if (normal?.array instanceof Float32Array) geometry.setAttribute('normal', bytes(normal.array));
  if (color?.array instanceof Float32Array) geometry.setAttribute('color', colorBytes(color.array));
  return geometry;
}

/** 방향·색(각 4바이트)에 더해 3성분 마감도 4성분 반정밀도 실수(8바이트, 끝값 1.0)로 줄인다. */
export function* compactPartSteps(geometry) {
  smallParts(geometry);
  const { finish } = geometry?.attributes ?? {};
  if (finish?.array instanceof Float32Array) {
    geometry.setAttribute('finish', finish.itemSize === 3 ? yield* halfFinishSteps(finish.array) : yield* halfSteps(finish.array, finish.itemSize));
  }
  return geometry;
}
export const compactParts = geometry => drain(compactPartSteps(geometry));

/** Numbers of few digits (texture places, finishes) in two bytes each. */
export const halves = (values, size) => drain(halfSteps(values, size));

const halfStep = 6e4;
/** 한 번에 `halfStep` 개씩 바꾸고 쉰다. 비탈의 격자 옹벽이 많은 조각은 무늬 자리만 50만 개다. */
export function* halfSteps(values, size) {
  const out = new Uint16Array(values.length);
  for (let from = 0; from < out.length; from += halfStep) {
    if (from) yield;
    halve(values, out, from, Math.min(out.length, from + halfStep));
  }
  const attribute = new THREE.Float16BufferAttribute([], size);
  attribute.array = out;
  attribute.count = out.length / size;
  return attribute;
}
const halfOne = THREE.DataUtils.toHalfFloat(1);
function* halfFinishSteps(values) {
  const count = values.length / 3, out = new Uint16Array(count * 4), step = halfStep / 4;
  for (let from = 0; from < count; from += step) {
    if (from) yield;
    for (let i = from, end = Math.min(count, from + step); i < end; i++) {
      out[i * 4] = THREE.DataUtils.toHalfFloat(values[i * 3]);
      out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(values[i * 3 + 1]);
      out[i * 4 + 2] = THREE.DataUtils.toHalfFloat(values[i * 3 + 2]);
      out[i * 4 + 3] = halfOne;
    }
  }
  const attribute = new THREE.Float16BufferAttribute([], 4);
  attribute.array = out;
  attribute.count = count;
  return attribute;
}
function halve(values, out, from, to) {
  for (let at = from; at < to; at++) out[at] = THREE.DataUtils.toHalfFloat(values[at]);
}
