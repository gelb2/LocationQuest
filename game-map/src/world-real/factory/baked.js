// 정본: [서울 건물 자동 제작기](../../../tools/factory/README.md)
// 빌드 때 미리 세운 명소 모형 묶음(조각마다 파일 하나). 브라우저가 partsModel을 부르는 대신 꼭짓점을 그대로 읽는다.
// 값은 partsModel이 낸 바이트 그대로다(잃는 것 없음). 꼭짓점의 같은 자리 바이트끼리 모아 두어 gzip이 잘 줄인다.
//   [u32 머리 길이][머리 JSON][블록…]   머리: { v: 1, models: [{ key, sign, triangles, trees, parts?, wall? }] }, 지오메트리: { attributes: { 이름: [자리, 개수, 폭] }, index: [자리, 개수, 바이트 폭], userData }
import * as THREE from 'three';
import { mapBuffers } from '../../mapped/buffer-pool.js';
import { smallParts } from '../small-attributes.js';

/** 모형을 세울 때 들어간 값의 지문. 편집 초안이나 남산 교정으로 값이 달라진 건물은 지문이 달라 그 자리에서 다시 세운다. */
export function signOf(hash, { outlines, holes, year, use, heightM, floors }) {
  const text = JSON.stringify([hash, outlines, holes ?? [], year ?? null, use ?? null, heightM ?? null, floors ?? null]);
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) ^ b >>> 15; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const apart = (array, stride) => {
  const from = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), count = from.length / stride, out = new Uint8Array(from.length);
  for (let byte = 0, at = 0; byte < stride; byte++) for (let i = byte; i < from.length; i += stride) out[at++] = from[i];
  return count ? out : from;
};
const together = (from, stride) => {
  const out = mapBuffers.array(Uint8Array, from.length);
  for (let byte = 0, at = 0; byte < stride; byte++) for (let i = byte; i < out.length; i += stride) out[i] = from[at++];
  return out.buffer;
};

/** rows: [{ key, sign, made }] (made는 partsModel의 결과) → 바이트 */
export function packModels(rows) {
  const blocks = []; let size = 0;
  const put = (array, stride) => { const at = size; blocks.push(apart(array, stride)); size += array.byteLength; return at; };
  const geometry = made => made && {
    attributes: Object.fromEntries(Object.entries(made.attributes).map(([name, { array, itemSize }]) => {
      if (!(array instanceof Float32Array)) throw new Error('꼭짓점 값은 Float32Array여야 한다: ' + name);
      return [name, [put(array, 4 * itemSize), array.length, itemSize]];
    })),
    index: [put(made.index.array, made.index.array.BYTES_PER_ELEMENT), made.index.array.length, made.index.array.BYTES_PER_ELEMENT], userData: made.userData };
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, models: rows.map(({ key, sign, made }) => ({ key, sign, triangles: made.triangles, trees: made.trees, parts: geometry(made.parts), wall: geometry(made.wall) })) }));
  const out = new Uint8Array(4 + head.length + size);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const block of blocks) { out.set(block, at); at += block.length; }
  return out;
}

/** 바이트 → 건물 부분의 id와 지문으로 모형을 찾는 함수. 지문이 같으면 모형을 푸는 함수를, 다르면 undefined를 돌려준다. */
export function openModels(bytes) {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))), from = 4 + length;
  if (head.v !== 1) throw new Error('미리 세운 모형의 판이 다르다');
  const rows = new Map(head.models.map(row => [row.key, row]));
  const geometry = row => {
    if (!row) return undefined;
    const out = new THREE.BufferGeometry(), block = (at, count, stride, unit) => together(bytes.subarray(from + at, from + at + count * unit), stride);
    for (const [name, [at, count, width]] of Object.entries(row.attributes)) out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(block(at, count, 4 * width, 4), 0, count), width));
    const [at, count, unit] = row.index;
    out.setIndex(new THREE.BufferAttribute(new (unit === 2 ? Uint16Array : Uint32Array)(block(at, count, unit, unit), 0, count), 1));
    out.userData = row.userData ?? {};
    return out;
  };
  return Object.assign((key, sign) => {
    const row = rows.get(key);
    return row?.sign === sign ? () => ({ parts: geometry(row.parts), wall: geometry(row.wall), triangles: row.triangles, trees: row.trees ?? [] }) : undefined;
  }, { rows: [...rows.values()] });
}

/** 작업 스레드가 묶음의 모형을 모두 풀어 스레드 사이로 넘길 배열로 만든다. 부품의 방향과 색은 지도가 쓰는 바이트로 바꿔 둔다. */
export function modelRows(bytes) {
  const find = openModels(bytes), buffers = new Set();
  const plain = (geometry, small) => {
    if (!geometry) return;
    const wide = Object.values(geometry.attributes).map(({ array }) => array);
    if (small) smallParts(geometry);
    const attributes = Object.entries(geometry.attributes).map(([name, { array, itemSize, normalized }]) => [name, array, itemSize, normalized]);
    const kept = new Set([...attributes.map(([, array]) => array), geometry.index.array]);
    for (const array of wide) if (!kept.has(array)) mapBuffers.give(array.buffer);
    for (const { buffer } of kept) buffers.add(buffer);
    return { attributes, index: geometry.index.array, userData: geometry.userData };
  };
  const rows = find.rows.map(({ key, sign }) => {
    const { parts, wall, triangles, trees } = find(key, sign)();
    return { key, sign, parts: plain(parts, true), wall: plain(wall), triangles, trees };
  });
  return { rows, buffers: [...buffers] };
}

/** `modelRows`의 배열로 도형을 만든다. 배열을 복사하지 않는다. */
export function rowGeometry(row) {
  if (!row) return;
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, width, normalized] of row.attributes) geometry.setAttribute(name, new THREE.BufferAttribute(array, width, normalized));
  geometry.setIndex(new THREE.BufferAttribute(row.index, 1));
  geometry.userData = row.userData;
  return geometry;
}
