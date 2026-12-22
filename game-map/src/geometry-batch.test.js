// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color } from 'three';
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

test('칠한 묶음은 색을 꼭짓점마다 4바이트로 담고 읽을 때는 고른 색이 나온다', () => {
  const batch = new PaintedBatch(), tone = new Color('#8a5a3c');
  face(batch.in(tone));
  const { color } = batch.mesh().geometry.attributes;
  assert.ok(color.array instanceof Uint8Array);
  assert.equal(color.itemSize, 4);
  for (const [i, key] of ['r', 'g', 'b'].entries()) assert.ok(Math.abs(color.getComponent(2, i) - tone[key]) <= .5 / 255 + 1e-9);
  assert.equal(color.getW(2), 1);
});

test('1을 넘는 지붕 색이 섞이면 묶음 전체를 반정밀도로 담고 색을 자르지 않는다', async () => {
  const { shellGeometry } = await import('./world-real/shell-geometry.js');
  const batch = new PaintedBatch(), dull = new Color('#4a545c'), bright = new Color().setRGB(.4, .9, 2.3);
  const first = batch.in(dull);
  first.triangle([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  batch.in(bright).triangle([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  first.triangle([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  const { geometry } = batch.mesh(undefined), { color } = geometry.attributes;
  const sent = shellGeometry({ position: geometry.attributes.position.array, color: color.array }, [0, 0, 0, 1, 1, 1]).attributes.color;
  for (const attribute of [color, sent, color.clone()]) {
    assert.equal(attribute.count, 9);
    assert.equal(attribute.isFloat16BufferAttribute, true);
    for (const [corner, tone] of [[0, dull], [3, bright], [8, dull]]) {
      assert.ok(Math.abs(attribute.getX(corner) - tone.r) < 1 / 255);
      assert.ok(Math.abs(attribute.getY(corner) - tone.g) < 1 / 255);
      assert.ok(Math.abs(attribute.getZ(corner) - tone.b) < 1 / 255);
    }
  }
});
