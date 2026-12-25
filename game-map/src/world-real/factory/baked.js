// 정본: [서울 건물 자동 제작기](../../../tools/factory/README.md)
// 빌드 때 미리 세운 명소 모형 묶음(조각마다 파일 하나). 브라우저가 partsModel을 부르는 대신 꼭짓점을 그대로 읽는다.
// 값은 지도가 세워 GPU에 올리는 바이트와 같다(잃는 것 없음). 부품의 방향과 색은 지도가 쓰는 4바이트로 미리 바꾼다(smallParts).
//   [u32 머리 길이][머리 JSON][블록…]   머리: { v: 2, models: [{ key, sign, triangles, trees, parts?, wall? }] }
//   지오메트리: { attributes: { 이름: [자리, 꼭짓점 수, 폭, 종류, [축마다 서로 다른 값의 수]] }, index: [자리, 개수, 바이트 폭], userData }
// 한 축에는 같은 값이 되풀이된다. 처음 나온 값만 표에 적고, 꼭짓점마다 표를 거꾸로 세어 몇 번째 값인지 적는다(0은 새 값). 가까운 꼭짓점은 작은 수가 되어 gzip이 잘 줄인다.
// 표는 앞 값과의 차로, 표와 번호는 같은 자리 바이트끼리 모아 적는다.
import * as THREE from 'three';
import { mapBuffers } from '../../mapped/buffer-pool.js';
import { smallParts } from '../small-attributes.js';

const kinds = [Float32Array, Int8Array, Uint8Array];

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

/** 4바이트 값의 한 축을 처음 나온 값의 표와 번호로 나눈다. */
function channel(words, from, step) {
  const seen = new Map(), count = words.length / step, back = new Uint32Array(count), fresh = [];
  let last = 0;
  for (let i = 0; i < count; i++) {
    const word = words[from + i * step], at = seen.get(word);
    if (at !== undefined) { back[i] = seen.size - at; continue; }
    seen.set(word, seen.size);
    const change = word - last | 0;
    fresh.push((change << 1 ^ change >> 31) >>> 0);
    last = word;
  }
  return { fresh: Uint32Array.from(fresh), back: fresh.length > 65535 ? back : Uint16Array.from(back) };
}
/** `channel` 이 나눈 것을 `out` 의 제자리에 되돌린다. 읽은 바이트 수를 돌려준다. */
function restore(bytes, out, from, step, size) {
  const table = mapBuffers.array(Uint32Array, size), count = out.length / step, wide = size > 65535;
  let last = 0, known = 0;
  for (let i = 0; i < size; i++) {
    const change = bytes[i] | bytes[i + size] << 8 | bytes[i + 2 * size] << 16 | bytes[i + 3 * size] << 24;
    table[i] = last = last + (change >>> 1 ^ -(change & 1)) | 0;
  }
  const a = 4 * size, b = a + count, c = b + count, d = c + count;
  for (let i = 0, at = from; i < count; i++, at += step) {
    let back = bytes[a + i] | bytes[b + i] << 8;
    if (wide) back |= bytes[c + i] << 16 | bytes[d + i] << 24;
    out[at] = back ? table[known - back] : table[known++];
  }
  mapBuffers.give(table.buffer);
  return a + count * (wide ? 4 : 2);
}

/** rows: [{ key, sign, made }] (made는 partsModel의 결과) → 바이트 */
export function packModels(rows) {
  const blocks = []; let size = 0;
  const put = (array, stride) => { const at = size; blocks.push(apart(array, stride)); size += array.byteLength; return at; };
  function geometry(made, small) {
    if (!made) return;
    const shown = new THREE.BufferGeometry(), attributes = {};
    for (const [name, attribute] of Object.entries(made.attributes)) shown.setAttribute(name, attribute);
    if (small) smallParts(shown);
    for (const [name, { array, itemSize, count }] of Object.entries(shown.attributes)) {
      const kind = kinds.indexOf(array.constructor), width = kind ? 1 : itemSize;
      if (kind < 0 || kind && itemSize !== 4) throw new Error('꼭짓점 값은 Float32Array이거나 4바이트여야 한다: ' + name);
      const words = new Uint32Array(array.buffer, array.byteOffset, count * width), from = size;
      attributes[name] = [from, count, itemSize, kind, Array.from({ length: width }, (_, axis) => {
        const { fresh, back } = channel(words, axis, width);
        put(fresh, 4); put(back, back.BYTES_PER_ELEMENT);
        return fresh.length;
      })];
    }
    const { array } = made.index;
    return { attributes, index: [put(array, array.BYTES_PER_ELEMENT), array.length, array.BYTES_PER_ELEMENT], userData: made.userData };
  }
  const head = new TextEncoder().encode(JSON.stringify({ v: 2, models: rows.map(({ key, sign, made }) => ({ key, sign, triangles: made.triangles, trees: made.trees, parts: geometry(made.parts, true), wall: geometry(made.wall) })) }));
  const out = new Uint8Array(4 + head.length + size);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const block of blocks) { out.set(block, at); at += block.length; }
  return out;
}

/** 묶음을 풀면 `rows` 의 모형이 바이트까지 그대로 나오는지. 굽는 도구가 저장하기 전에 묻는다. */
export function readsBack(bytes, rows) {
  const find = openModels(bytes), raw = ({ buffer, byteOffset, byteLength }) => new Uint8Array(buffer, byteOffset, byteLength);
  function equal(a, b) {
    const left = raw(a), right = raw(b);
    return a.constructor === b.constructor && left.length === right.length && left.every((value, i) => value === right[i]);
  }
  return find.rows.length === rows.length && rows.every(({ key, sign, made }) => {
    const read = find(key, sign)?.();
    return read && read.triangles === made.triangles && JSON.stringify(read.trees) === JSON.stringify(made.trees ?? []) && ['parts', 'wall'].every(part => {
      if (!made[part] || !read[part]) return !made[part] && !read[part];
      const want = part === 'parts' ? smallParts(made[part]).attributes : made[part].attributes, got = read[part].attributes;
      return Object.keys(want).join() === Object.keys(got).join() && equal(read[part].index.array, made[part].index.array)
        && JSON.stringify(read[part].userData) === JSON.stringify(made[part].userData ?? {})
        && Object.entries(want).every(([name, { array, itemSize, normalized }]) => got[name].itemSize === itemSize && got[name].normalized === normalized && equal(got[name].array, array));
    });
  });
}

/** 바이트 → 건물 부분의 id와 지문으로 모형을 찾는 함수. 지문이 같으면 모형을 푸는 함수를, 다르면 undefined를 돌려준다. */
export function openModels(bytes) {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))), from = 4 + length;
  if (head.v !== 2) throw new Error('미리 세운 모형의 판이 다르다');
  const rows = new Map(head.models.map(row => [row.key, row]));
  const geometry = row => {
    if (!row) return undefined;
    const out = new THREE.BufferGeometry();
    for (const [name, [start, count, width, kind, sizes]] of Object.entries(row.attributes)) {
      const words = mapBuffers.array(Uint32Array, count * sizes.length);
      let at = from + start;
      for (const [axis, size] of sizes.entries()) at += restore(bytes.subarray(at), words, axis, sizes.length, size);
      out.setAttribute(name, new THREE.BufferAttribute(new kinds[kind](words.buffer, 0, count * width), width, kind > 0));
    }
    const [at, count, unit] = row.index;
    out.setIndex(new THREE.BufferAttribute(new (unit === 2 ? Uint16Array : Uint32Array)(together(bytes.subarray(from + at, from + at + count * unit), unit), 0, count), 1));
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
