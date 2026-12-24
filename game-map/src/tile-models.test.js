// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, BufferAttribute } from 'three';
import { modelRows, packModels, rowGeometry } from './world-real/factory/baked.js';
import { smallParts } from './world-real/small-attributes.js';
import { openTileModels } from './world-real/tile-models.js';

function shape(count = 9000) {
  const geometry = new BufferGeometry(), data = new Float32Array(3 * count), normal = new Float32Array(3 * count).fill(-1);
  data[0] = 23.75;
  geometry.setAttribute('position', new BufferAttribute(data, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(3 * count).fill(.5), 3));
  geometry.setIndex(new BufferAttribute(Uint16Array.from({ length: count }, (_, i) => i), 1));
  return geometry;
}
const packed = () => packModels([{ key: 'school', sign: 'A', made: { parts: shape(), wall: shape(3000), triangles: 3000, trees: [{ x: 1, y: 2, z: 3 }] } }]);
const original = () => modelRows(packed()).rows;
const owner = () => ({ controller: new AbortController(), lifetime: [] });
const all = rows => rows.flatMap(row => [row.parts, row.wall]).filter(Boolean).flatMap(({ attributes, index }) => [...attributes.map(([, array]) => array), index]);

test('작업 스레드가 푼 모형은 그 자리에서 풀던 모형과 바이트까지 같다', () => {
  const { rows: [row], buffers } = modelRows(packed()), parts = smallParts(shape()), wall = shape(3000);
  for (const [made, expected] of [[rowGeometry(row.parts), parts], [rowGeometry(row.wall), wall]]) {
    assert.deepEqual(Object.keys(made.attributes).sort(), Object.keys(expected.attributes).sort());
    for (const [name, { array, itemSize, normalized }] of Object.entries(expected.attributes)) {
      const read = made.attributes[name];
      assert.deepEqual([read.array, read.itemSize, read.normalized, read.count], [array, itemSize, normalized, array.length / itemSize], name);
    }
    assert.deepEqual(made.index.array, expected.index.array);
  }
  assert.deepEqual([row.triangles, row.trees], [3000, [{ x: 1, y: 2, z: 3 }]]);
  // 스레드를 건널 때 넘길 버퍼가 빠지면 복사가 생긴다.
  assert.deepEqual(new Set(all([row]).map(array => array.buffer)), new Set(buffers));
  assert.equal(rowGeometry(undefined), undefined);
});

test('스레드를 건너온 배열도 도형을 만든다', () => {
  const { rows, buffers } = modelRows(packed()), sent = structuredClone(rows, { transfer: buffers });
  assert.ok(all(rows).every(array => array.byteLength === 0));
  assert.equal(openTileModels(owner(), sent)('school', 'A')().parts.attributes.position.array[0], 23.75);
});

test('건물 파괴용 원본과 표시 배열은 그 조각을 닫을 때만 반환한다', () => {
  const a = owner(), b = owner(), lookup = openTileModels(a, original());
  assert.equal(lookup('school', 'wrong'), undefined);
  const open = lookup('school', 'A'), drawn = open().parts;
  const pos = drawn.attributes.position.array, index = drawn.index.array;
  assert.equal(open(), undefined, '배열을 넘긴 모형을 두 번 꺼내지 않는다');
  assert.equal(lookup('school', 'A'), undefined);
  drawn.attributes.position.array = null; // GPU로 올린 뒤 페이지에서 놓은 배열
  const other = openTileModels(b, original())('school', 'A')().parts;
  assert.equal(pos.length, 27000);
  a.lifetime.forEach(f => f());
  a.lifetime.forEach(f => f());
  assert.equal(other.attributes.position.array[0], 23.75);
  assert.equal(other.index.array[8999], 8999);
  if (ArrayBuffer.prototype.transfer) for (const array of [pos, index]) assert.equal(array.byteLength, 0);
  b.lifetime.forEach(f => f());
});

test('취소한 조각으로 늦게 온 모형은 열지 않고 반환한다', () => {
  const tile = owner(), rows = original();
  tile.controller.abort();
  assert.equal(openTileModels(tile, rows), undefined);
  if (ArrayBuffer.prototype.transfer) assert.ok(all(rows).every(array => array.byteLength === 0));
  assert.deepEqual(tile.lifetime, []);
});

test('쓸 모형을 다 꺼내면 남은 모형을 바로 돌려주고 꺼낸 모형은 남긴다', () => {
  const rest = packModels([{ key: 'school', sign: 'A', made: { parts: shape(), triangles: 3000 } }, { key: 'draft', sign: 'B', made: { parts: shape(), triangles: 3000 } }]);
  const tile = owner(), { rows } = modelRows(rest), lookup = openTileModels(tile, rows);
  const { attributes: { position }, index } = lookup('school', 'A')().parts;
  lookup.close();
  assert.ok(all([rows[1]]).every(array => array.byteLength === 0));
  assert.equal(lookup('draft', 'B'), undefined);
  assert.equal(position.array[0], 23.75);
  assert.equal(position.array.length, 27000);
  assert.equal(index.array[8999], 8999);
  tile.lifetime.forEach(f => f());
  assert.equal(position.array.length, 0);
});
