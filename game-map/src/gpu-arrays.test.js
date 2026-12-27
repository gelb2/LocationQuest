// 정본: design/RENDERING-STRATEGY-CANON.md#메모리와-끊김
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { blank, gpuArrays, onPage, readable } from './gpu-arrays.js';
import { enroll, erase, putBack } from './battle/ruin-merged.js';
import { keepOnGpuOnly } from './webgl-resources.js';
import { smallGpu, strictGpu } from '../../verification/gpu-arrays/small-gpu.mjs';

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

/** 건물 셋의 벽을 한 메시로 묶어 올리고 놓은 조각. */
function street() {
  const gpu = smallGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), tile = {}, { position } = mesh.geometry.attributes;
  mesh.geometry.userData.owners = [['a', 0, 1000], ['b', 1000, 1000], ['c', 2000, 1000]];
  enroll(tile, mesh);
  keepOnGpuOnly(mesh, arrays);
  upload(mesh, gpu);
  const onGpu = at => { gpu.gl.bindBuffer(gpu.gl.COPY_READ_BUFFER, gpu.kept.keys().next().value); const one = new Float32Array(1); gpu.gl.getBufferSubData(gpu.gl.COPY_READ_BUFFER, at * 4, one); return one[0]; };
  return { gpu, arrays, mesh, tile, position, onGpu };
}

test('무너진 건물의 벽은 되읽지 않고 GPU 안에서 지우고 되돌린다', () => {
  const { gpu, arrays, tile, position, onGpu } = street(), saved = [], buffers = gpu.kept.size, { version } = position;
  erase(tile, 'b', () => true, saved);
  assert.deepEqual([2999, 3000, 5999, 6000].map(onGpu), [2999, 0, 0, 6000]);
  erase(tile, 'b', () => true, saved);
  assert.equal(saved.length, 1);
  putBack(saved);
  assert.deepEqual([2999, 3000, 5999, 6000].map(onGpu), [2999, 3000, 5999, 6000]);
  assert.deepEqual([arrays.counts().reads, arrays.counts().awake, onPage(position), position.version, gpu.kept.size], [0, 0, null, version, buffers]);
});

test('GPU 안에서 지운 뒤 읽은 배열에도 되돌린 값이 적힌다', () => {
  const { gpu, tile, position } = street(), saved = [];
  erase(tile, 'b', () => true, saved);
  assert.deepEqual([position.array[2999], position.array[3000]], [2999, 0]);
  putBack(saved);
  assert.deepEqual([position.array[3000], position.array[5999], position.array[6000]], [3000, 5999, 6000]);
  assert.deepEqual(position.updateRanges, [{ start: 3000, count: 3000 }]);
  gpu.draw(position);
  assert.equal(position.array[3000], 3000);
});

test('올리기 전에 지운 것은 페이지의 배열에서 지우고 되돌린다', () => {
  const mesh = wall(), tile = {}, saved = [], { position } = mesh.geometry.attributes;
  mesh.geometry.userData.owners = [['a', 0, 1000]];
  enroll(tile, mesh);
  erase(tile, 'a', () => true, saved);
  assert.deepEqual([position.array[2999], position.array[3000]], [0, 3000]);
  putBack(saved);
  assert.equal(position.array[2999], 2999);
});

test('조각을 닫으면 지우기 전 값을 옮겨 둔 버퍼도 놓는다', () => {
  const { gpu, mesh, tile, position } = street(), saved = [], buffers = gpu.kept.size;
  erase(tile, 'a', () => true, saved);
  assert.equal(gpu.kept.size, buffers + 1);
  mesh.geometry.dispose();
  assert.equal(gpu.kept.size, buffers);
  putBack(saved);
  assert.equal(readable(position), false);
});

test('읽을 구간을 미리 옮기면 GPU가 끝난 뒤에 기다리지 않고 같은 값을 읽는다', () => {
  const gpu = strictGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position, normal } = mesh.geometry.attributes, { index } = mesh.geometry;
  keepOnGpuOnly(mesh, arrays);
  upload(mesh, gpu);
  const buffers = gpu.kept.size, ask = () => [position.ahead(300, 90), normal.ahead(300, 90), index.ahead(600, 30)];
  gpu.watching = true;
  assert.deepEqual(ask(), [false, false, false]);
  assert.deepEqual(ask(), [false, false, false]);
  assert.equal(gpu.syncs.size, 1, '같은 때 부탁한 것은 표시 하나를 함께 쓴다');
  gpu.finish();
  assert.deepEqual(ask(), [true, true, true]);
  assert.deepEqual([...position.read(300, 90)], Array.from({ length: 90 }, (_, i) => 300 + i));
  assert.deepEqual([...normal.read(300, 90)], Array.from({ length: 90 }, (_, i) => i));
  assert.deepEqual([...index.read(600, 30)], Array.from({ length: 30 }, (_, i) => 600 + i));
  assert.deepEqual([gpu.stalls.length, gpu.syncs.size, gpu.kept.size, onPage(position)], [0, 0, buffers, null]);
  assert.equal(gpu.gl.getParameter(gpu.gl.VERTEX_ARRAY_BINDING), 'drawing');
  // 옮겨 두지 않은 구간은 앞처럼 바로 읽는다.
  assert.equal(position.read(0, 3)[2], 2);
  assert.equal(gpu.stalls.length, 1);
});

test('미리 옮긴 뒤 그 자리를 지우면 새 값을 다시 옮기고, 다른 자리를 지우면 그대로 쓴다', () => {
  const gpu = strictGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position } = mesh.geometry.attributes;
  keepOnGpuOnly(mesh, arrays);
  upload(mesh, gpu);
  const settle = () => { position.ahead(300, 90); position.ahead(300, 90); gpu.finish(); return position.ahead(300, 90); };
  assert.equal(settle(), true);
  blank(position, 0, 300);
  blank(position, 390, 30);
  assert.equal(position.ahead(300, 90), true);
  blank(position, 380, 5);
  assert.equal(position.ahead(300, 90), false);
  assert.equal(settle(), true);
  assert.deepEqual([79, 80, 84, 85].map(i => position.read(300, 90)[i]), [379, 0, 0, 385]);
});

test('배열이 페이지에 있으면 옮기지 않고, 읽지 않은 채 닫으면 옮겨 둔 버퍼를 놓는다', () => {
  const gpu = strictGpu(), arrays = gpuArrays(gpu.gl), mesh = wall(), { position, normal } = mesh.geometry.attributes;
  keepOnGpuOnly(mesh, arrays);
  assert.equal(position.ahead(0, 30), true);
  upload(mesh, gpu);
  const buffers = gpu.kept.size;
  assert.equal(normal.array.length, 9000);
  assert.equal(normal.ahead(0, 30), true);
  assert.equal(position.ahead(0, 30), false);
  assert.equal(gpu.kept.size, buffers + 1);
  mesh.geometry.dispose();
  assert.equal(gpu.kept.size, buffers);
});
