// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshBasicMaterial } from 'three';
import { GeometryBatch, PaintedBatch } from './world-real/geometry.js';
import { groundIn } from './world-real/shell-geometry.js';

for (const Type of [Uint16Array, Uint32Array]) {
  test('지면이 작업자 배열을 그대로 쓰고 GPU에 보낸 크기를 남긴다 · ' + Type.name, () => {
    const arrays = {
      position: new Float32Array([-5, 0, 1, 3, 0, 1, 3, 8, 1]),
      normal: new Float32Array(9), uv: new Float32Array(6),
      color: new Float32Array(9), index: new Type([0, 1, 2]),
    };
    const slot = { ground: { terrain: new MeshBasicMaterial() } };
    const mesh = groundIn(slot, arrays), geometry = mesh.geometry;
    assert.equal(mesh, slot.groundMeshes[0]);
    assert.equal(mesh.material, slot.ground.terrain);
    assert.equal(mesh.receiveShadow, true);
    assert.equal(geometry.userData.pooled, true);
    assert.deepEqual(geometry.boundingBox.min.toArray(), [-5, 0, 1]);
    assert.deepEqual(geometry.boundingBox.max.toArray(), [3, 8, 1]);
    assert.deepEqual(geometry.boundingSphere.center.toArray(), [-1, 4, 1]);
    assert.deepEqual(geometry.drawRange, { start: 0, count: 3 });
    for (const [key, attr] of Object.entries({ ...geometry.attributes, index: geometry.index })) {
      assert.equal(attr.array, arrays[key]);
      attr.onUploadCallback();
      assert.equal(attr.array, null);
    }
    assert.equal(mesh.userData.bytes, 132 + 3 * Type.BYTES_PER_ELEMENT);
    geometry.dispose();
    mesh.material.dispose();
  });
}

function fill(batch, count) {
  for (let i = 0; i < count; i++) batch.triangle([i, 0, 1], [i, 2, 1], [i, 2, 5]);
}

test('벽을 더 만들어도 먼저 건넨 정점과 모형의 좌표와 색은 그대로다', () => {
  const batch = new PaintedBatch(), wall = batch.in(0x89aabb);
  fill(wall, 650);
  const before = batch.vertices;
  assert.equal(before.length, 5850);
  const first = batch.mesh(new MeshBasicMaterial());
  const values = Object.entries(first.geometry.attributes).map(([name, attr]) => [name, attr.array.slice()]);
  fill(wall, 5200);
  const after = batch.mesh(first.material);
  assert.deepEqual(before, values[0][1]);
  for (const [name, saved] of values) {
    assert.deepEqual(first.geometry.attributes[name].array, saved);
    assert.deepEqual(after.geometry.attributes[name].array.subarray(0, saved.length), saved);
  }
  assert.equal(after.geometry.attributes.position.count, 5850 * 3);
  first.geometry.dispose();
  after.geometry.dispose();
  first.material.dispose();
});

test('배열을 옮길 수 없는 브라우저도 같은 건물 도형을 만든다', () => {
  const make = () => {
    const b = new GeometryBatch();
    fill(b, 4000);
    return Object.fromEntries(Object.entries(b.mesh().geometry.attributes).map(([k, a]) => [k, a.array]));
  };
  const first = make();
  const saved = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'transfer');
  try {
    delete ArrayBuffer.prototype.transfer;
    assert.deepEqual(make(), first);
  } finally {
    if (saved) Object.defineProperty(ArrayBuffer.prototype, 'transfer', saved);
  }
});
