// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshBasicMaterial } from 'three';
import { giveBack, piece, spare, stock, stockPieces } from './battle/cut.js';

/** 올린 바이트를 그대로 들고 있는 그래픽 연결. */
function graphics() {
  const canvas = new EventTarget(), stored = new Map();
  let bound = null;
  return {
    canvas, stored, ARRAY_BUFFER: 1, STATIC_DRAW: 2, FLOAT: 5126, UNSIGNED_BYTE: 5121, BYTE: 5120, HALF_FLOAT: 5131, UNSIGNED_SHORT: 5123,
    createBuffer() { const buffer = {}; stored.set(buffer, null); return buffer; },
    bindBuffer(_, buffer) { bound = buffer; },
    bufferData(_, bytes) { stored.set(bound, ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) : new Uint8Array(bytes)); },
    bufferSubData(_, at, array, from, count) {
      const size = array.BYTES_PER_ELEMENT, bytes = new Uint8Array(array.buffer, array.byteOffset + from * size, count * size);
      assert.ok(at + bytes.length <= stored.get(bound).length);
      stored.get(bound).set(bytes, at);
    },
  };
}

let seed = 7;
const value = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * 20;
const list = (count, size, scale = 1) => Float32Array.from({ length: count * size }, () => value() * scale);
function parts() {
  const base = (count, first = 0) => ({ count, first, position: list(count + first, 3), normal: list(count + first, 3, .1), uv: list(count + first, 2) });
  const skins = count => ({ skin: list(count, 4, 10).map(Math.abs), tint: list(count, 4, 10).map(Math.abs), trim: list(count, 4, 10).map(Math.abs) });
  const seen = [];
  for (const count of [3, 300, 1200, 4200]) {
    seen.push(['plain', base(count)], ['plain', base(count, 12)], ['painted', { ...base(count), color: list(count, 3, .05) }]);
    seen.push(['wall', { ...base(count), rim: list(count, 3), ...skins(count) }], ['wall', { ...base(count), rim: list(count, 3) }]);
    seen.push(['detail', { ...base(count), color: list(count, 3), finish: list(count, 3), ...skins(count) }], ['detail', { ...base(count, 6), color: list(count, 3) }]);
  }
  return seen;
}

const material = new MeshBasicMaterial(), skip = new Set(['coverOwner', 'slot']);
/** 조각마다 속성의 바이트. 앞 조각이 남긴 값이 섞이지 않는지 보려고 모두 채운 뒤에 읽는다. */
function filled(samples, bytesOf) {
  const meshes = samples.map(([kind, part]) => piece(part, material, [1, 2, 3], false, kind));
  const read = meshes.map(({ geometry }) => Object.fromEntries(Object.entries(geometry.attributes).filter(([name]) => !skip.has(name))
    .map(([name, attribute]) => [name, [attribute.itemSize, attribute.normalized, attribute.count, Buffer.from(bytesOf(attribute, geometry.drawRange)).toString('base64')]])));
  const bounds = meshes.map(({ geometry }) => [geometry.boundingBox.clone(), geometry.boundingSphere.clone()]);
  for (const mesh of meshes) giveBack(mesh);
  return { read, bounds };
}
const onPageBytes = ({ array, itemSize }, { start, count }, width = itemSize * array.BYTES_PER_ELEMENT) => new Uint8Array(array.buffer, array.byteOffset + start * width, count * width);

test('GPU에만 둔 조각 칸은 배열을 들던 칸과 한 바이트도 다르지 않고, 페이지에는 되읽는 벽의 자리만 남는다', () => {
  const samples = parts();
  stockPieces();
  const before = filled(samples, onPageBytes), gl = graphics();
  stockPieces(gl);
  const after = filled(samples, (attribute, range) => {
    const width = attribute.itemSize * attribute.elementSize;
    return attribute.array ? onPageBytes(attribute, range) : gl.stored.get(attribute.buffer).subarray(range.start * width, (range.start + range.count) * width);
  });
  assert.deepEqual(after.read, before.read);
  assert.deepEqual(after.bounds, before.bounds);
  const total = stock.reduce((sum, [, , count]) => sum + count, 0), geometries = spare();
  assert.equal(geometries.length, total);
  let page = 0;
  // 칸은 종류마다 하나인 버퍼를 나눠 쓴다. 같은 속성은 한 번만 센다.
  for (const attribute of new Set(geometries.flatMap(({ attributes }) => Object.values(attributes)))) page += attribute.array?.byteLength ?? 0;
  assert.ok(page < 5 * 2 ** 20, `${page / 2 ** 20}MB`);
  const kept = geometries;
  stockPieces(gl);
  assert.equal(spare()[0], kept[0], '같은 연결에서는 만든 칸을 다시 쓴다');
});

test('그래픽 연결이 닫히면 버퍼를 놓고 다음 연결에서 칸을 새로 만든다', () => {
  const first = graphics(), next = graphics();
  stockPieces(first);
  const old = spare()[0];
  first.canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.ok(Object.values(old.attributes).every(attribute => !attribute.buffer));
  const [[kind, part]] = parts();
  assert.doesNotThrow(() => giveBack(piece(part, material, undefined, false, kind)), '닫는 사이에 온 조각은 올리지 않고 지나간다');
  stockPieces(next);
  assert.notEqual(spare()[0], old);
  const mesh = piece(part, material, undefined, false, kind), { position } = mesh.geometry.attributes;
  assert.ok(next.stored.get(position.buffer).some(byte => byte));
  giveBack(mesh);
});
