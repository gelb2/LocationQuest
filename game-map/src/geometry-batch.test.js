// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { GeometryBatch, PaintedBatch, ownership } from './world-real/geometry.js';

const face = batch => batch.triangle([0, 0, 0], [1, 0, 0], [1, 1, 0]);

test('비어 있는 묶음은 그릴 때까지 마감 배열을 할당하지 않는다', () => {
  const a = new GeometryBatch(), b = new GeometryBatch();
  assert.equal(a.mesh(), undefined);
  assert.equal(a.vertices.length, 0);
  face(a);
  assert.equal(a.skins.array.byteLength, 0);
  assert.equal(a.rimValues.array.byteLength, 0);
  assert.equal(b.vertices.length, 0);
  assert.equal(a.vertices.length, 9);
});

test('수천 동을 묶어도 같은 목록에 범위를 이어 쓰고, 앞서 넘긴 메쉬는 바꾸지 않는다', t => {
  const was = { ...ownership };
  t.after(() => Object.assign(ownership, was));
  ownership.on = true;
  const batch = new PaintedBatch(), red = batch.in('#ee6666'), blue = batch.in('#3366cc');
  ownership.id = 'first';
  face(red);
  face(blue);
  const ranges = batch.owners, original = batch.mesh();
  ownership.id = undefined;
  face(red);
  for (let i = 0; i < 3400; i++) { ownership.id = i; face(blue); }
  const geometry = batch.mesh().geometry;
  assert.equal(ranges, batch.owners);
  assert.deepEqual(original.geometry.userData.owners, [['first', 0, 6]]);
  assert.equal(original.geometry.attributes.position.count, 6);
  assert.equal(geometry.userData.owners.length, 3401);
  assert.deepEqual(geometry.userData.owners[0], ['first', 0, 6]);
  assert.deepEqual(geometry.userData.owners[1], [0, 9, 3]);
  assert.deepEqual(geometry.userData.owners.at(-1), [3399, 10206, 3]);
  assert.equal(geometry.attributes.color.count, geometry.attributes.position.count);
});
