// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry, Group, MeshBasicMaterial } from 'three';
import { mapBuffers } from './mapped/buffer-pool.js';
import { sceneLifetime } from './webgl-resources.js';
import { battleWork } from './battle/work.js';
import { poseTable } from './battle/cut-batch.js';
import { cutCounts, giveBack, mountPieces, piece, spare, stock, stockPieces } from './battle/cut.js';
import { joinParts } from './battle/unit-draw-shape.js';
import { rawOf, wreckHeap } from './battle/unit-draw-wrecks.js';

/** 올린 바이트를 그대로 들고 있는 그래픽 연결. */
function graphics() {
  const canvas = new EventTarget(), stored = new Map();
  let bound = null;
  return {
    canvas, stored, ARRAY_BUFFER: 1, STATIC_DRAW: 2, FLOAT: 5126, UNSIGNED_BYTE: 5121, BYTE: 5120, HALF_FLOAT: 5131, UNSIGNED_SHORT: 5123,
    createBuffer() { const buffer = {}; stored.set(buffer, null); return buffer; },
    deleteBuffer(buffer) { assert.equal(stored.delete(buffer), true); },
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

test('페이지 이탈은 모든 칸과 비공유 정점 버퍼를 해제하고 같은 연결에서 다시 만들 수 있다', () => {
  const life = sceneLifetime(), gl = graphics(), group = new Group();
  stockPieces(gl, life);
  const work = battleWork(), pieces = spare();
  const bytes = [...gl.stored.values()].reduce((total, data) => total + data.byteLength, 0);
  // detail 속성을 Int8/Uint8/Float16으로 압축해 데스크톱 초기 stock 바이트를 ~45.9MB -> ~32.2MB(터치 ~23.2MB)로 줄였다.
  assert.ok(bytes > 30_000_000 && bytes < 36_000_000, `unexpected cut stock bytes: ${bytes}`);
  assert.equal(pieces.length, stock.reduce((sum, [,, count]) => sum + count, 0));
  let disposed = 0;
  for (const geometry of pieces) geometry.addEventListener('dispose', () => disposed++);
  mountPieces(group, life, new MeshBasicMaterial(), () => {}, []);
  life.close();
  life.close();
  assert.equal(disposed, pieces.length);
  assert.ok(pieces.every(g => Object.values(g.attributes).every(a => !a.buffer)));
  assert.equal(gl.stored.size, 0);
  assert.deepEqual(cutCounts(), []);
  assert.notEqual(battleWork(), work);
  const next = sceneLifetime();
  stockPieces(gl, next);
  assert.notEqual(spare()[0], pieces[0]);
  assert.ok(gl.stored.size);
  next.close();
  assert.equal(gl.stored.size, 0);
});

test('이전 지도 종료가 뒤에 만든 지도의 버퍼를 지우지 않는다', () => {
  const old = graphics(), current = graphics(), a = sceneLifetime(), b = sceneLifetime();
  stockPieces(old, a);
  stockPieces(current, b);
  const keep = spare()[0];
  a.close();
  assert.equal(old.stored.size, 0);
  assert.equal(spare()[0], keep);
  assert.ok(current.stored.size);
  b.close();
  assert.equal(current.stored.size, 0);
});

test('돌려 쓰는 네 자세 그림 중 마지막 장만 남지 않는다', () => {
  const table = poseTable(1), removed = new Set();
  for (let n = 1; n <= 4; ++n) {
    table.write(0, new Float32Array(16).fill(n));
    table.send();
    const page = table.uniform.value;
    page.addEventListener('dispose', () => removed.add(page));
  }
  table.dispose();
  assert.equal(removed.size, 4);
});

test('joinParts와 wreckHeap.join은 반정밀도 part 속성에 mapBuffers 배열을 복사 없이 감싸 올린 뒤 회수한다', () => {
  mapBuffers.clear();
  const vertices = 2048, src = new BufferGeometry(), life = sceneLifetime();
  src.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  src.setAttribute('normal', new BufferAttribute(new Float32Array(vertices * 3), 3));
  src.setAttribute('part', new BufferAttribute(new Float32Array(vertices * 4).fill(1.5), 4));
  src.setIndex(new BufferAttribute(new Uint16Array(vertices), 1));
  const step = joinParts([{ geometry: src, bone: 0, dark: false, sunless: false }], life);
  let res;
  while (!(res = step.next()).done) {}
  const joined = res.value, joinedPart = joined.attributes.part;
  assert.equal(joinedPart.isFloat16BufferAttribute, true);
  assert.ok(joinedPart.array instanceof Uint16Array);
  assert.equal(mapBuffers.lent.has(joinedPart.array.buffer), true);

  const raw = rawOf(joined), mat = new MeshBasicMaterial();
  const heap = wreckHeap({
    most: 4, paint: () => mat, stand() {}, own: x => x, anchor: { x: 0, y: 0, z: 0 }, pieceView: { trim() {} },
  });
  assert.equal(heap.hold(raw, [mat, mat], false), 0);
  const [entry] = heap.join();
  const heapPart = entry.geometry.attributes.part;
  assert.equal(heapPart.isFloat16BufferAttribute, true);
  assert.ok(heapPart.array instanceof Uint16Array);
  assert.equal(mapBuffers.lent.has(heapPart.array.buffer), true);

  const returnedBefore = mapBuffers.returned;
  const joinedBuf = joinedPart.array, heapBuf = heapPart.array;
  joinedPart.onUploadCallback();
  heapPart.onUploadCallback();
  assert.equal(joinedPart.array, null);
  assert.equal(heapPart.array, null);
  assert.equal(joinedBuf.length, 0);
  assert.equal(heapBuf.length, 0);
  assert.equal(mapBuffers.returned, returnedBefore + 2);
  life.close();
  mapBuffers.clear();
});
