// 정본: [GPU에 올리는 것](../../design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, RGFormat } from 'three';
import { glyphCell, roadWordSheet, signPool, signSheet } from './world-real/letters.js';
import { tileResources } from './world-real/tile-resources.js';
import { drain } from './world-real/steps.js';

const context = { clearRect() {}, fillRect() {}, fillText() {}, getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) };
const page = t => {
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });
};

test('a sign material is used again: its picture is replaced and no new texture is made', t => {
  page(t);
  const made = [], pool = signPool(material => made.push(material));
  pool.fill(1);
  assert.equal(made.length, 2);
  const material = pool.take('Shop signs'), { map } = material;
  let freed = 0;
  map.addEventListener('dispose', () => freed++);
  const cell = { width: 4, height: 2, columns: 2 };
  const draw = names => drain(signSheet(8, cell, names, () => {}, () => map));
  assert.equal(draw(['가', '나', '다']), map);
  assert.deepEqual([map.image.height, map.image.data.length], [4, 32]);
  map.onUpdate(map);
  material.emissiveIntensity = 1;
  freed = 0;
  pool.give(material);
  assert.equal(freed, 1);
  const again = pool.take('Shop signs');
  assert.equal(again, material);
  assert.equal(again.emissiveIntensity, 0);
  draw(['가']);
  assert.deepEqual([map.image.height, map.image.data.length], [2, 16]);
  assert.equal(made.length, 2);
});

test('a tile borrows letters of the one road sheet and gives them back', () => {
  const copies = [];
  const renderer = { initTexture() {}, copyTextureToTexture: (source, map, box, at) => copies.push({ at: [at.x, at.y], mipmaps: map.generateMipmaps }) };
  const words = roadWordSheet(renderer), paint = () => new Uint8ClampedArray(glyphCell * glyphCell * 4);
  assert.equal(words.map.format, RGFormat);
  const first = words.take(['학', '교'], paint);
  assert.deepEqual(copies, [{ at: [0, 0], mipmaps: false }, { at: [glyphCell, 0], mipmaps: true }]);
  const second = words.take(['교', '앞'], paint);
  assert.equal(copies.length, 3);
  assert.deepEqual(second.uv.get('교'), first.uv.get('교'));
  first.release();
  first.release();
  // A freed cell keeps its letter until another one needs the room.
  words.take(['학'], paint);
  assert.equal(copies.length, 3);
});

test('when every cell is taken or free in turn, the oldest free one is painted over', () => {
  const renderer = { initTexture() {}, copyTextureToTexture() {} };
  const words = roadWordSheet(renderer), paint = () => new Uint8ClampedArray(glyphCell * glyphCell * 4);
  const all = words.take(Array.from({ length: 256 }, (_, i) => 'a' + i), paint);
  assert.equal(words.take(['b'], paint).uv.size, 0);
  all.release();
  assert.equal(words.take(['b'], paint).uv.size, 1);
});

test('a leaving tile gives its borrowed places back once', () => {
  let released = 0;
  const { release } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  const group = new Group(), mesh = new Mesh();
  mesh.userData.release = () => released++;
  group.add(mesh);
  release(group);
  release(group);
  assert.equal(released, 1);
});
