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

/** Numbers of few digits (texture places, finishes) in two bytes each. */
export const halves = (values, size) => new THREE.Float16BufferAttribute(Uint16Array.from(values, THREE.DataUtils.toHalfFloat), size);
