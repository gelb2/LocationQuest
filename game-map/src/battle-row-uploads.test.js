import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Frustum, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, SphereGeometry } from 'three';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { makeBatches } from './battle/batch.js';
import { renew } from './battle/row-uploads.js';
import { openShadowDirty } from './cheat/gate/shadow-dirty.js';
import { view } from './render/effect-view.js';

const bytes = array => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const asFloats = (...rows) => bytes(Float32Array.from(rows.flat()));
const matrices = (...roots) => asFloats(...roots.map(root => root.matrixWorld.elements));
const colors = (...roots) => asFloats(...roots.map(root => root.userData.color));

/** Three.js가 보낸 실제 범위만 GPU 버퍼를 대신하는 바이트 배열에 복사한다. */
function uploads() {
  const changes = [];
  let bound, total = 0;
  const gl = {
    FLOAT: 0x1406,
    createBuffer: () => ({}),
    bindBuffer: (_target, buffer) => { bound = buffer; },
    bufferData(_target, array) {
      total += array.byteLength;
      bound.bytes = Buffer.from(bytes(array));
    },
    bufferSubData(_target, start, array, from = 0, count = array.length) {
      const size = count * array.BYTES_PER_ELEMENT;
      changes.push(size);
      total += size;
      bytes(array.subarray(from, from + count)).copy(bound.bytes, start);
    },
  };
  const buffers = WebGLAttributes(gl);
  return {
    changes,
    get total() { return total; },
    put: (...attributes) => { for (const attr of attributes) buffers.update(attr, 0x8892); },
    read: (attr, rows) => buffers.get(attr).buffer.bytes.subarray(0, rows * attr.itemSize * 4),
  };
}

function cameraAt(x, width = 12) {
  const camera = new OrthographicCamera(-width, width, 12, -12, 1, 120);
  camera.position.x = x;
  camera.updateMatrixWorld();
  const from = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    camera.coordinateSystem, camera.reversedDepth,
  );
  return { camera, from };
}

function fixture(cast = false) {
  const batches = makeBatches({ draw() {} }), shape = new SphereGeometry(1, 8, 6), material = new MeshStandardMaterial();
  const disused = new MeshStandardMaterial();
  batches.reserve(shape, material, 12, cast, true, 12);
  batches.reserve(shape, disused, 12, cast, true, 0);
  const [mesh, rest, empty] = batches.meshes();
  function add(x, color, still = false) {
    const root = new Mesh(shape, material);
    root.position.set(x, .123456789, -25);
    root.userData.color = color;
    root.userData.still = still;
    root.castShadow = cast;
    batches.add(root);
    return root;
  }
  return { batches, mesh, rest, empty, add };
}

test('그대로인 프레임은 0바이트를 올리고 정지 묶음과 빈 묶음을 건너뛴다', t => {
  t.after(() => view.rest());
  const { camera, from } = cameraAt(0);
  view.look(camera, 663);
  const { batches, mesh, rest, empty, add } = fixture();
  const a = add(-4, [.123456789, .6, .9]), b = add(2, [.9, .5, -0]), c = add(6, [.2, .6, .9], true);
  const first = add(-2, [.9, 0, .7], true);
  const { instanceMatrix: places, instanceColor: tint } = mesh, gpu = uploads();
  let resting = 0;
  const sent = rest.sent;
  rest.sent = n => { resting++; sent(n); };
  empty.sent = () => assert.fail('빈 묶음을 보냈습니다');
  batches.finishPreparation();
  batches.sync();
  assert.equal(resting, 1);
  assert.ok(mesh.intersectsFrustum(from));
  gpu.put(places, tint);
  assert.deepEqual(gpu.read(places, 2), matrices(a, b));
  assert.deepEqual(gpu.read(tint, 2), colors(a, b));
  assert.deepEqual(bytes(rest.instanceMatrix.array.subarray(0, 32)), matrices(c, first));

  batches.sync();
  assert.ok(mesh.intersectsFrustum(from));
  gpu.put(places, tint);
  assert.deepEqual(gpu.changes, []);
  assert.equal(resting, 1);

  b.position.y += .75;
  b.userData.color[2] = 0;
  batches.sync();
  assert.ok(mesh.intersectsFrustum(from));
  gpu.put(places, tint);
  assert.deepEqual(gpu.changes, [64, 12]);
  assert.deepEqual(gpu.read(places, 2), matrices(a, b));
  assert.deepEqual(gpu.read(tint, 2), colors(a, b));

  batches.beginPreparation();
  a.userData.still = true;
  batches.settle();
  batches.finishPreparation();
  batches.sync();
  assert.equal(resting, 2);
  assert.deepEqual(bytes(rest.instanceMatrix.array.subarray(0, 48)), matrices(c, first, a));
  assert.equal(mesh.count, 1);
  batches.remove(b);
  batches.sync();
  assert.equal(mesh.visible, false);
  assert.equal(mesh.count, 0);
});

test('업로드를 거른 프레임 뒤에도 포신·거울·그림자 카메라가 읽는 행의 바이트가 같다', t => {
  t.after(() => view.rest());
  const main = cameraAt(0), gun = cameraAt(47), mirror = cameraAt(42), shadow = cameraAt(0, 70);
  view.look(main.camera, 663);
  const { batches, mesh, add } = fixture(true);
  const a = add(45, [.1, .2, .3]), b = add(-3, [.4, .5, .6]), c = add(5, [.7, .8, .9]);
  const { instanceMatrix: places, instanceColor: tint, shade } = mesh, gpu = uploads();
  batches.finishPreparation();
  batches.sync();
  gpu.put(places, tint, shade.instanceMatrix);
  const draw = ({ camera, from }, count) => {
    assert.ok(mesh.intersectsFrustum(from));
    mesh.onBeforeRender(null, null, camera);
    assert.equal(mesh.count, count);
  };
  draw(main, 2);
  gpu.put(places, tint);
  assert.deepEqual(gpu.read(places, 3), matrices(b, c, a));
  assert.deepEqual(gpu.read(tint, 3), colors(b, c, a));

  // 준비한 순서로 복귀한 뒤 여러 프레임 화면 밖에 두어 전송을 보류한다.
  const absent = cameraAt(200);
  view.look(absent.camera, 663);
  assert.equal(mesh.intersectsFrustum(absent.from), false);
  b.position.y += 1;
  b.userData.color[0] = .21;
  batches.sync();
  a.position.x += 2;
  a.userData.color[2] = .987654321;
  batches.sync();

  view.look(main.camera, 663);
  draw(main, 2);
  draw(gun, 3);
  draw(mirror, 3);
  gpu.put(places, tint);
  assert.deepEqual(gpu.read(places, 3), matrices(b, c, a));
  assert.deepEqual(gpu.read(tint, 3), colors(b, c, a));

  assert.ok(shade.intersectsFrustum(shadow.from));
  assert.equal(shade.count, 3);
  gpu.put(shade.instanceMatrix);
  assert.deepEqual(gpu.read(shade.instanceMatrix, 3), matrices(b, c, a));
  gpu.changes.length = 0;
  assert.ok(shade.intersectsFrustum(shadow.from));
  gpu.put(shade.instanceMatrix);
  assert.deepEqual(gpu.changes, []);
  assert.equal(mesh.frustumCulled, true);
  assert.equal(shade.frustumCulled, true);
});

test('A만 화면 밖인 A, B, C 묶음은 같은 프레임을 다시 그릴 때 0바이트를 올린다', t => {
  t.after(() => view.rest());
  const main = cameraAt(0), gun = cameraAt(47), mirror = cameraAt(42), shadow = cameraAt(0, 70);
  const { batches, mesh, add } = fixture(true), gpu = uploads();
  const a = add(45, [.123456789, .2, .3]), b = add(-3, [.4, .5, -0]), c = add(5, [.7, .8, .9]);
  const { instanceMatrix: places, instanceColor: tint, shade } = mesh;
  const depth = shade.instanceMatrix;
  batches.finishPreparation();

  function draw({ camera, from }, count, ...rows) {
    assert.ok(mesh.intersectsFrustum(from));
    gpu.put(places, tint);
    mesh.onBeforeRender(null, null, camera);
    assert.equal(mesh.count, count);
    assert.deepEqual(gpu.read(places, rows.length), matrices(...rows));
    assert.deepEqual(gpu.read(tint, rows.length), colors(...rows));
  }
  function drawShadow(...rows) {
    assert.ok(shade.intersectsFrustum(shadow.from));
    gpu.put(depth);
    assert.equal(shade.count, rows.length);
    assert.deepEqual(gpu.read(depth, rows.length), matrices(...rows));
  }

  for (let frame = 0; frame < 4; frame++) {
    const before = gpu.total;
    view.look(main.camera, 663);
    batches.sync();
    assert.deepEqual(bytes(places.array.subarray(0, 48)), matrices(a, b, c));
    draw(main, 2, b, c, a);
    draw(gun, 3, b, c, a);
    draw(mirror, 3, b, c, a);
    drawShadow(b, c, a);
    if (frame) assert.equal(gpu.total - before, 0);
  }

  // 다른 카메라가 본 화면보다 먼저 그리면 등록 순서의 실제 바이트 차이는 보낸다.
  batches.sync();
  draw(mirror, 3, a, b, c);
  drawShadow(a, b, c);
  draw(main, 2, b, c, a);
  assert.deepEqual(gpu.changes, [192, 36, 192, 192, 36]);
});

test('떨어진 두 전송 구간은 GPU가 읽을 때까지 함께 남는다', () => {
  const { batches, mesh, add } = fixture(), gpu = uploads();
  const { from } = cameraAt(0);
  const a = add(2, [.1, .2, .3]), b = add(3, [.4, .5, .6]), c = add(4, [.7, .8, .9]);
  const { instanceMatrix: places, instanceColor: tint } = mesh;
  batches.sync();
  assert.ok(mesh.intersectsFrustum(from));
  gpu.put(places, tint);
  a.position.y += 1;
  a.userData.color[1] = .11;
  batches.sync();
  c.position.y += 2;
  c.userData.color[1] = .23;
  batches.sync();
  assert.ok(mesh.intersectsFrustum(from));
  gpu.put(places, tint);
  assert.deepEqual(gpu.changes, [3 * 64, 3 * 12]);
  assert.deepEqual(gpu.read(places, 3), matrices(a, b, c));
  assert.deepEqual(gpu.read(tint, 3), colors(a, b, c));
});

test('6.shells 복원 직후 C를 걸러도 멈춘 잔해의 B, D, C 세 행이 모두 올라간다', () => {
  const batches = makeBatches({ draw() {} }), gpu = uploads(), rubble = batches.rubblePool(3, () => true);
  const shape = new SphereGeometry(1, 8, 6), material = new MeshStandardMaterial(), owner = { points: [], scraps: [] };
  batches.reserve(shape, material, 0, true, false, 513);
  const [mesh] = batches.meshes(), { instanceMatrix: places } = mesh;
  const add = x => {
    const root = new Object3D();
    root.position.set(x, 0, -25);
    root.updateMatrixWorld();
    rubble.put(owner, shape, material, root, 0);
    return root;
  };
  const a = add(-4), b = add(2), c = add(45);
  batches.finishPreparation();
  batches.sync();
  assert.ok(mesh.intersectsFrustum(cameraAt(0, 70).from));
  gpu.put(places);
  assert.deepEqual(gpu.read(places, 3), matrices(a, b, c));

  // 숨긴 동안 묶음만 갱신하고 그리기와 업로드를 건너뛴다.
  rubble.erase(owner, 0);
  const d = add(6);
  batches.sync();
  assert.deepEqual(bytes(places.array.subarray(0, 48)), matrices(b, c, d));
  assert.deepEqual(gpu.read(places, 3), matrices(a, b, c));

  renew(mesh);
  assert.ok(mesh.intersectsFrustum(cameraAt(0).from));
  assert.equal(mesh.count, 2);
  assert.deepEqual(bytes(places.array.subarray(0, 48)), matrices(b, d, c));
  assert.ok(places.updateRanges.some(({ start, count }) => start === 0 && count >= 48), JSON.stringify(places.updateRanges));
  gpu.put(places);
  assert.deepEqual(gpu.read(places, 3), matrices(b, d, c));
  assert.deepEqual(places.updateRanges, []);
});

test('움직이는 묶음은 복원한 행렬과 색을 올린 뒤에만 비교용 사본을 갱신한다', t => {
  t.after(() => view.rest());
  const wide = cameraAt(0, 70), main = cameraAt(0);
  const { batches, mesh, add } = fixture(), gpu = uploads();
  const { instanceMatrix: places, instanceColor: tint } = mesh;
  const a = add(-4, [.1, .2, .3]), b = add(2, [.4, .5, .6]), c = add(45, [.7, .8, .9]);
  view.look(wide.camera, 663);
  batches.sync();
  assert.ok(mesh.intersectsFrustum(wide.from));
  gpu.put(places, tint);

  // 숨겨진 프레임에서 바뀐 0번 행은 복원 직후 컬링에서 자리를 바꾸지 않는다.
  batches.remove(a);
  const d = add(6, [.2, .3, .4]);
  batches.sync();
  renew(mesh);
  assert.ok(tint.updateRanges.some(({ start, count }) => start === 0 && count >= 9), '복원할 색의 세 행을 예약합니다');
  view.look(main.camera, 663);
  assert.ok(mesh.intersectsFrustum(main.from));
  assert.deepEqual(bytes(places.uploadedRows.subarray(0, 48)), matrices(a, b, c));
  assert.deepEqual(bytes(tint.uploadedRows.subarray(0, 9)), colors(a, b, c));
  gpu.put(places, tint);
  assert.deepEqual(gpu.read(places, 3), matrices(b, d, c));
  assert.deepEqual(gpu.read(tint, 3), colors(b, d, c));
  assert.deepEqual(bytes(places.uploadedRows.subarray(0, 48)), matrices(b, d, c));
  assert.deepEqual(bytes(tint.uploadedRows.subarray(0, 9)), colors(b, d, c));

  const before = gpu.total;
  batches.sync();
  assert.ok(mesh.intersectsFrustum(main.from));
  gpu.put(places, tint);
  assert.equal(gpu.total, before);
});

test('투명 묶음의 tone은 복원 뒤 일부 불투명도를 다시 써도 숨긴 동안 바뀐 행을 올린다', () => {
  const batches = makeBatches({ draw() {} }), gpu = uploads(), shape = new SphereGeometry(1, 8, 6);
  const a = new Mesh(shape, new MeshBasicMaterial({ transparent: true, opacity: .25 }));
  const b = new Mesh(shape, new MeshBasicMaterial({ transparent: true, opacity: .5 }));
  batches.add(a);
  batches.add(b);
  const [mesh] = batches.meshes(), { tone } = mesh.geometry.attributes;
  batches.sync();
  gpu.put(tone);
  assert.deepEqual(gpu.read(tone, 2), asFloats([1, 1, 1, .25], [1, 1, 1, .5]));

  a.material.opacity = .375;
  batches.sync();
  renew(mesh);
  b.material.opacity = .75;
  batches.sync();
  gpu.put(tone);
  assert.deepEqual(gpu.read(tone, 2), asFloats([1, 1, 1, .375], [1, 1, 1, .75]));
});

test('shadow.dirty를 켠 뒤에만 그림자 비교 버퍼를 잡고 등록 순서로 채운다', t => {
  t.after(() => view.rest());
  const { camera, from } = cameraAt(0);
  view.look(camera, 663);
  const { batches, mesh, add } = fixture(true), { shade } = mesh;
  const a = add(45, [.1, .2, .3]), b = add(-3, [.4, .5, .6]);
  batches.sync();
  assert.equal(shade.staging, undefined);
  assert.equal(shade.inspectRows, undefined);

  const stop = openShadowDirty({}).start();
  try {
    assert.equal(shade.staging, undefined);
    batches.sync();
    const staging = shade.staging;
    assert.equal(staging, shade.inspectRows);
    assert.ok(mesh.intersectsFrustum(from));
    assert.deepEqual(bytes(staging.subarray(0, 32)), matrices(a, b));
    batches.sync();
    assert.equal(shade.staging, staging);
  } finally {
    stop();
  }
  batches.sync();
  assert.equal(shade.inspectRows, undefined);
});
