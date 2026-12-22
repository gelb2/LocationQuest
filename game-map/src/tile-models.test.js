// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, BufferAttribute } from 'three';
import { packModels } from './world-real/factory/baked.js';
import { openTileModels } from './world-real/tile-models.js';

function original() {
  const parts = new BufferGeometry();
  const data = new Float32Array(3 * 9000);
  data[0] = 23.75;
  parts.setAttribute('position', new BufferAttribute(data, 3));
  parts.setIndex(new BufferAttribute(Uint16Array.from({ length: 9000 }, (_, i) => i), 1));
  return packModels([{ key: 'school', sign: 'A', made: { parts, triangles: 3000 } }]);
}
function owner() { return { controller: new AbortController(), lifetime: [] }; }

test('건물 파괴용 원본과 표시 배열은 그 조각을 닫을 때만 반환한다', () => {
  const a = owner(), b = owner(), first = original(), next = first.slice();
  const lookup = openTileModels(a, first), reopen = lookup('school', 'A');
  assert.equal(lookup('school', 'wrong'), undefined);
  const drawn = reopen().parts;
  const pos = drawn.attributes.position.array, index = drawn.index.array;
  pos[0] = -1;
  drawn.attributes.position.array = null; // GPU로 올린 뒤 페이지에서 놓은 배열
  const cut = reopen().parts;
  assert.equal(cut.attributes.position.array[0], 23.75);
  const other = openTileModels(b, next)('school', 'A')().parts;
  a.lifetime.forEach(f => f());
  a.lifetime.forEach(f => f());
  assert.equal(reopen(), undefined);
  assert.equal(other.attributes.position.array[0], 23.75);
  assert.equal(other.index.array[8999], 8999);
  if (ArrayBuffer.prototype.transfer && typeof WeakRef === 'function') {
    for (const array of [first, pos, index, cut.attributes.position.array]) assert.equal(array.byteLength, 0);
  }
  b.lifetime.forEach(f => f());
});

test('취소한 조각으로 늦게 온 모형은 열지 않고 반환한다', () => {
  const tile = owner(), bytes = original();
  tile.controller.abort();
  assert.equal(openTileModels(tile, bytes), undefined);
  if (ArrayBuffer.prototype.transfer) assert.equal(bytes.byteLength, 0);
  assert.deepEqual(tile.lifetime, []);
});

test('쓸 모형을 다 꺼내면 묶음 원본을 바로 돌려주고 꺼낸 모형은 남긴다', () => {
  const tile = owner(), bytes = original(), lookup = openTileModels(tile, bytes);
  const { attributes: { position }, index } = lookup('school', 'A')().parts;
  lookup.close();
  assert.equal(bytes.byteLength, 0);
  assert.equal(lookup('school', 'A'), undefined);
  assert.equal(position.array[0], 23.75);
  assert.equal(position.array.length, 27000);
  assert.equal(index.array[8999], 8999);
  tile.lifetime.forEach(f => f());
  assert.equal(position.array.length, 0);
});
