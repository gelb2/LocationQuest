// 정본: [담장과 옹벽](../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
import * as THREE from 'three';

/** Three numbers a corner, between -1 and 1 or 0 and 1, as whole bytes with a fourth that keeps each corner on four. */
export function bytes(values, Type = Int8Array, full = 127) {
  const out = new Type(values.length / 3 * 4).fill(Type === Uint8Array ? full : 0);
  for (let at = 0; at < values.length / 3; at++) for (let axis = 0; axis < 3; axis++) out[at * 4 + axis] = Math.round(Math.min(1, values[at * 3 + axis]) * full);
  return new THREE.BufferAttribute(out, 4, true);
}

/** Colours in four bytes a corner. Linear light under 1 loses nothing that shows. */
export const colorBytes = values => bytes(values, Uint8Array, 255);

/** 도형의 방향과 색을 꼭짓점마다 4바이트씩으로 바꾼다. 마감 값은 그대로 둔다: 건물을 자르는 코드가 성분을 하나씩 읽는다. */
export function smallParts(geometry) {
  const { normal, color } = geometry?.attributes ?? {};
  if (normal?.array instanceof Float32Array) geometry.setAttribute('normal', bytes(normal.array));
  if (color?.array instanceof Float32Array) geometry.setAttribute('color', colorBytes(color.array));
  return geometry;
}

/** Numbers of few digits (texture places, finishes) in two bytes each. */
export const halves = (values, size) => new THREE.Float16BufferAttribute(Uint16Array.from(values, THREE.DataUtils.toHalfFloat), size);
