// 정본: design/RENDERING-STRATEGY-CANON.md#메모리와-끊김
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { gpuArrays, onPage, readable } from './gpu-arrays.js';
import { keepOnGpuOnly } from './webgl-resources.js';

/** three의 버퍼 올리기와 같은 순서로 부르는 작은 GPU. */
function smallGpu() {
  const kept = new Map(), bound = {}, sent = new Map();
  const gl = { ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, COPY_READ_BUFFER: 3, ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, getParameter: target => bound[target], bindBuffer(target, buffer) { bound[target] = buffer; },
    getBufferSubData(target, from, into) { into.set(kept.get(bound[target])); } };
  const draw = (attribute, target = gl.ARRAY_BUFFER) => {
    const at = sent.get(attribute);
    if (at?.version === attribute.version) return;
    const { array } = attribute, buffer = at?.buffer ?? {};
    gl.bindBuffer(target, buffer);
    kept.set(buffer, array.slice());
    attribute.onUploadCallback();
    sent.set(attribute, { buffer, version: attribute.version });
  };
  return { gl, draw };
}

function wall() {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9000).map((_, i) => i), 3)).setAttribute('normal', new BufferAttribute(new Int8Array(9000).map((_, i) => i % 100), 3, true));
  geometry.setIndex(new BufferAttribute(new Uint16Array(3000).map((_, i) => i), 1));
  geometry.userData.whole = true;
  return new Mesh(geometry, new MeshBasicMaterial());
}
const upload = ({ geometry }, { gl, draw }) => { for (const each of Object.values(geometry.attributes)) draw(each); draw(geometry.index, gl.ELEMENT_ARRAY_BUFFER); };

test('자를 도형은 올린 뒤 페이지에서 비우고, 읽는 순간 같은 값으로 돌아온다', () => {
  const gpu = smallGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position, normal } = mesh.geometry.attributes, { index } = mesh.geometry;
  keepOnGpuOnly(mesh, arrays);
  assert.equal(onPage(position).length, 9000);
  upload(mesh, gpu);
  for (const each of [position, normal, index]) {
    assert.equal(onPage(each), null);
    assert.equal(readable(each), true);
  }
  assert.equal(arrays.counts().reads, 0);
  assert.equal(position.array[8999], 8999);
  assert.ok(normal.array instanceof Int8Array);
  assert.equal(normal.array[250], 50);
  assert.equal(index.array[2999], 2999);
  assert.equal(position.array, position.array);
  assert.equal(arrays.counts().reads, 3);
});

test('고친 값은 다시 올라간 뒤에만 놓고, 한동안 쓰지 않은 배열을 놓는다', () => {
  const gpu = smallGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position } = mesh.geometry.attributes;
  keepOnGpuOnly(mesh, arrays);
  upload(mesh, gpu);
  position.array.fill(0, 0, 30);
  position.needsUpdate = true;
  for (let i = 0; i < 40; i++) arrays.settle();
  assert.ok(onPage(position));
  gpu.draw(position);
  for (let i = 0; i < 11; i++) arrays.settle();
  assert.equal(arrays.counts().awake, 1);
  arrays.settle();
  assert.equal(onPage(position), null);
  assert.deepEqual([position.array[29], position.array[30]], [0, 30]);
  arrays.settle();
  assert.ok(onPage(position));
  assert.equal(arrays.counts().awake, 1);
});

test('도형을 버리면 빌린 배열도 놓고, 그 뒤에는 읽지 못한다', () => {
  const gpu = smallGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position } = mesh.geometry.attributes;
  keepOnGpuOnly(mesh, arrays);
  upload(mesh, gpu);
  assert.equal(position.array[3], 3);
  mesh.geometry.dispose();
  assert.equal(readable(position), false);
  assert.equal(arrays.counts().awake, 0);
});
