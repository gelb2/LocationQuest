// 정본: [서울 건물 자동 제작기](../../../tools/factory/README.md)
// 빌드 때 미리 세운 명소 모형 묶음(조각마다 파일 하나). 브라우저가 partsModel을 부르는 대신 꼭짓점을 그대로 읽는다.
// 값은 지도가 세워 GPU에 올리는 바이트와 같다(잃는 것 없음). 부품의 방향과 색은 지도가 쓰는 4바이트로 미리 바꾼다(smallParts).
//   [u32 머리 길이][머리 JSON][흐름…]   머리: { v: 3, models: [{ key, sign, triangles, trees, parts?, wall? }], sizes: [흐름마다 항목 수] }
//   지오메트리: { attributes: { 이름: [꼭짓점 수, 폭, 종류, [축마다 새 값의 수]] }, index: [개수, 바이트 폭], userData }
// 한 축에는 같은 값이 되풀이된다. 꼭짓점마다 최근에 쓴 값의 몇 번째인지 1바이트로 적고(1이 바로 앞에 쓴 값), 최근 255개에 없으면 0과 함께 새 값을 적는다.
// 삼각형은 지금까지 나온 가장 큰 번호의 다음에서 몇을 뺀 꼭짓점인지 적는다. 새 값은 앞 새 값과의 차로 적는다.
// 같은 종류의 값은 모형이 달라도 한 흐름에 잇고, 여러 바이트 값은 같은 자리 바이트끼리 모은다. 그래야 gzip이 잘 줄인다.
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

const recent = 255;
/** 4바이트 값의 한 축을 새 값과 순위로 나눈다. */
function channel(words, from, step) {
  const count = words.length / step, ranks = new Uint8Array(count), fresh = [], list = [];
  let last = 0;
  for (let i = 0; i < count; i++) {
    const word = words[from + i * step], at = list.indexOf(word);
    if (at < 0) {
      const change = word - last | 0;
      fresh.push((change << 1 ^ change >> 31) >>> 0);
      last = word;
      if (list.length === recent) list.pop();
    } else { ranks[i] = at + 1; list.splice(at, 1); }
    list.unshift(word);
  }
  return { fresh, ranks };
}
/** 삼각형 번호를 그때까지의 가장 큰 번호 다음에서 뺀 수로 바꾼다. */
function steps(array) {
  let next = 0;
  return Array.from(array, vertex => { const step = next - vertex >>> 0; if (vertex >= next) next = vertex + 1; return step; });
}

/** 종류가 같은 값을 잇는 흐름의 차례와 폭. 머리를 앞에서부터 읽으면 자리가 나오므로 자리는 적지 않는다. */
function streams() {
  const list = [], names = new Map();
  return {
    list,
    /** 흐름에 `count` 개를 더하고 그 앞의 수를 돌려준다. */
    take(name, width, count) {
      let stream = names.get(name);
      if (!stream) { names.set(name, stream = { width, count: 0, parts: [] }); list.push(stream); }
      const at = stream.count;
      stream.count += count;
      return { stream, at };
    },
  };
}
/** 머리에 적힌 지오메트리마다 흐름 안의 자리를 찾는다. 적을 때와 풀 때 같은 차례로 부른다. */
function places(flow, { attributes, index }) {
  return {
    attributes: Object.entries(attributes).map(([name, [count, width, kind, sizes]]) => ({
      name, count, width, kind, axes: sizes.map(size => ({ size, fresh: flow.take(name + ' 새 값', 4, size), ranks: flow.take(name + ' 순위', 1, count) })),
    })),
    index: { count: index[0], unit: index[1], ...flow.take('삼각형 ' + index[1], index[1], index[0]) },
  };
}

/** 새 값을 쌓는 자리. 축마다 새로 만들지 않고 돌려 쓰며, 모자랄 때만 키운다. */
let values = new Uint32Array(8192);
/** `channel` 이 나눈 것을 `out` 의 제자리에 되돌린다. 최근에 쓴 값일수록 `list` 의 뒤에 있다. */
function restore(bytes, out, from, step, { size, fresh, ranks }) {
  if (values.length < size) values = new Uint32Array(Math.ceil(size * 1.5));
  const list = values, plane = fresh.stream.count, end = out.length;
  let last = 0, top = 0, word = 0, a = fresh.stream.from + fresh.at, rank = ranks.stream.from + ranks.at;
  for (let at = from; at < end; at += step) {
    const back = bytes[rank++];
    if (back === 2) {
      // 가장 많은 경우다. 상자의 모서리는 두 값을 번갈아 쓴다.
      const before = list[top - 2];
      list[top - 2] = word;
      list[top - 1] = word = before;
    } else if (back > 2) {
      let i = top - back;
      word = list[i];
      // 뒤쪽의 몇 개는 하나씩 옮기는 편이 빠르고, 많으면 한꺼번에 옮긴다.
      if (back > 24) list.copyWithin(i, i + 1, top);
      else while (++i < top) list[i - 1] = list[i];
      list[top - 1] = word;
    } else if (!back) {
      const change = bytes[a] | bytes[a + plane] << 8 | bytes[a + 2 * plane] << 16 | bytes[a + 3 * plane] << 24;
      a++;
      word = list[top++] = last = last + (change >>> 1 ^ -(change & 1)) | 0;
    }
    out[at] = word;
  }
}
function vertices(bytes, { count, unit, stream, at }) {
  const out = mapBuffers.array(unit === 2 ? Uint16Array : Uint32Array, count), plane = stream.count;
  let next = 0;
  for (let i = 0, a = stream.from + at; i < count; i++, a++) {
    let step = bytes[a] | bytes[a + plane] << 8;
    if (unit === 4) step |= bytes[a + 2 * plane] << 16 | bytes[a + 3 * plane] << 24;
    out[i] = next - step;
    if (out[i] >= next) next = out[i] + 1;
  }
  return out;
}

/** rows: [{ key, sign, made }] (made는 partsModel의 결과) → 바이트 */
export function packModels(rows) {
  const flow = streams();
  function geometry(made, small) {
    if (!made) return;
    const shown = new THREE.BufferGeometry(), attributes = {}, axes = [];
    for (const [name, attribute] of Object.entries(made.attributes)) shown.setAttribute(name, attribute);
    if (small) smallParts(shown);
    for (const [name, { array, itemSize, count }] of Object.entries(shown.attributes)) {
      const kind = kinds.indexOf(array.constructor), width = kind ? 1 : itemSize;
      if (kind < 0 || kind && itemSize !== 4) throw new Error('꼭짓점 값은 Float32Array이거나 4바이트여야 한다: ' + name);
      const words = new Uint32Array(array.buffer, array.byteOffset, count * width), split = Array.from({ length: width }, (_, axis) => channel(words, axis, width));
      axes.push(...split);
      attributes[name] = [count, itemSize, kind, split.map(({ fresh }) => fresh.length)];
    }
    const { array } = made.index, row = { attributes, index: [array.length, array.BYTES_PER_ELEMENT], userData: made.userData }, at = places(flow, row);
    at.attributes.flatMap(each => each.axes).forEach(({ fresh, ranks }, i) => { fresh.stream.parts.push(axes[i].fresh); ranks.stream.parts.push(axes[i].ranks); });
    at.index.stream.parts.push(steps(array));
    return row;
  }
  const models = rows.map(({ key, sign, made }) => ({ key, sign, triangles: made.triangles, trees: made.trees, parts: geometry(made.parts, true), wall: geometry(made.wall) }));
  const head = new TextEncoder().encode(JSON.stringify({ v: 3, models, sizes: flow.list.map(({ count }) => count) }));
  const out = new Uint8Array(4 + head.length + flow.list.reduce((sum, { width, count }) => sum + width * count, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let from = 4 + head.length;
  for (const { width, count, parts } of flow.list) {
    let at = from;
    for (const part of parts) for (const value of part) { for (let byte = 0; byte < width; byte++) out[at + byte * count] = value >>> 8 * byte; at++; }
    from += width * count;
  }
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
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  if (head.v !== 3) throw new Error('미리 세운 모형의 판이 다르다');
  const flow = streams(), rows = new Map(head.models.map(row => [row.key, { ...row, parts: row.parts && { ...row.parts, ...places(flow, row.parts) }, wall: row.wall && { ...row.wall, ...places(flow, row.wall) } }]));
  let end = 4 + length;
  for (const stream of flow.list) { stream.from = end; end += stream.width * stream.count; }
  if (end !== bytes.length || flow.list.some(({ count }, i) => count !== head.sizes[i])) throw new Error('미리 세운 모형의 길이가 다르다');
  const geometry = row => {
    if (!row) return undefined;
    const out = new THREE.BufferGeometry();
    for (const { name, count, width, kind, axes } of row.attributes) {
      const words = mapBuffers.array(Uint32Array, count * axes.length);
      for (const [axis, each] of axes.entries()) restore(bytes, words, axis, axes.length, each);
      out.setAttribute(name, new THREE.BufferAttribute(new kinds[kind](words.buffer, 0, count * width), width, kind > 0));
    }
    out.setIndex(new THREE.BufferAttribute(vertices(bytes, row.index), 1));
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
