// 정본: [숨긴 풀](../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { flatWhileDrawing } from './battle/shown.js';

function testScene() {
  const root = new T.Group(), drawn = flatWhileDrawing(root), camera = new T.PerspectiveCamera(48, 1, .5, 1000);
  camera.position.set(10, 5, 185);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.layers.enable(7);
  const wall = new T.MeshStandardMaterial({ name: 'Facade all' });
  function piece(x, n = 6, material = wall) {
    const geometry = new T.PlaneGeometry(1, 1).toNonIndexed();
    geometry.userData = { kind: 'wall', cutSlot: true };
    geometry.setAttribute('coverOwner', new T.BufferAttribute(new Uint16Array(6).fill(100 + x), 1));
    geometry.setDrawRange(0, n);
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, 2, 0);
    mesh.rotation.set(.1, x * .02, -.12);
    mesh.scale.set(1, 1.2, 2);
    mesh.layers.set(7);
    mesh.layers.enable(8);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  return { root, drawn, camera, wall, piece };
}

test('먼 화면에만 합친 목록을 쓰고 그림자·가까운 화면과 부모에는 원본을 둔다', () => {
  const { root, drawn, piece } = testScene(), a = piece(1), b = piece(2), hidden = piece(3);
  const stock = root.children, image = [new T.Mesh()];
  hidden.visible = false;
  let far = false;
  drawn.project = list => far ? image : list;
  drawn.begin();
  assert.deepEqual(root.children, [a, b]);
  drawn.end();
  far = true;
  drawn.begin();
  assert.equal(root.children, image);
  assert.deepEqual(drawn.originals, [a, b]);
  assert.equal(a.parent, root);
  assert.equal(a.layers.mask, 384);
  assert.equal(a.visible, true);
  drawn.end();
  assert.equal(root.children, stock);
  assert.equal(drawn.originals, undefined);
});

async function sample({ camera, drawn, wall }, count = 1, capacity = 15) {
  const { farDraws } = await import('./battle/far-draws.js');
  const prepared = [];
  for (let i = 0; i < count; i++) {
    const geometry = new T.BufferGeometry();
    for (const [name, width] of Object.entries({ position: 3, normal: 3, uv: 2, coverOwner: 1, pieceNumber: 1 })) {
      const Type = name === 'coverOwner' ? Uint16Array : name === 'pieceNumber' ? Uint8Array : Float32Array;
      geometry.setAttribute(name, new T.BufferAttribute(new Type(capacity * width), width));
    }
    prepared.push({ kind: 'wall', source: wall, mesh: new T.Mesh(geometry, new T.MeshStandardMaterial()) });
  }
  const far = farDraws(camera, prepared);
  drawn.project = far;
  return prepared;
}

test('같은 재질의 시야 안 조각만 모아 꼭짓점·가림 번호와 월드·시점·법선 행렬을 그대로 보낸다', async () => {
  const state = testScene(), { drawn, root, wall, piece, camera } = state;
  const a = piece(1, 3), b = piece(2), outside = piece(900), other = piece(0, 6, new T.MeshBasicMaterial());
  const [page] = await sample(state);
  drawn.begin();
  assert.deepEqual(drawn.originals, [a, b, outside, other]);
  assert.equal(root.children.length, 2);
  assert.ok(root.children.includes(page.mesh) && root.children.includes(other));
  const { geometry, material } = page.mesh;
  assert.equal(geometry.drawRange.count, 9);
  assert.deepEqual([...geometry.attributes.pieceNumber.array.slice(0, 9)], [0, 0, 0, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual([...geometry.attributes.coverOwner.array.slice(0, 9)], [101, 101, 101, 102, 102, 102, 102, 102, 102]);
  for (const name of ['position', 'normal', 'uv']) {
    const { array, itemSize } = geometry.attributes[name];
    assert.deepEqual([...array.slice(0, 9 * itemSize)], [...a.geometry.attributes[name].array.slice(0, 3 * itemSize), ...b.geometry.attributes[name].array]);
  }
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader };
  material.onBeforeCompile(shader);
  assert.notEqual(material.customProgramCacheKey(), wall.customProgramCacheKey());
  assert.match(shader.vertexShader, /pieceNumber/);
  const mv = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, b.matrixWorld);
  assert.deepEqual(shader.uniforms.pieceWorld.value.slice(16, 32), Float32Array.from(b.matrixWorld.elements));
  assert.deepEqual(shader.uniforms.pieceView.value.slice(16, 32), Float32Array.from(mv.elements));
  assert.deepEqual(shader.uniforms.pieceNormal.value.slice(9, 18), Float32Array.from(new T.Matrix3().getNormalMatrix(mv).elements));
  drawn.end();
});

test('정지한 조각은 다시 올리지 않고 풀 재사용·가림 변경은 즉시 반영한다', async () => {
  const state = testScene(), { drawn, root, piece } = state, a = piece(1), b = piece(2);
  const [{ mesh }] = await sample(state);
  drawn.begin();
  const before = mesh.geometry.attributes.position.version;
  drawn.end();
  b.rotation.x += .42;
  drawn.begin();
  assert.equal(mesh.geometry.attributes.position.version, before);
  drawn.end();
  const { coverOwner, position } = a.geometry.attributes;
  position.setX(0, 12); position.needsUpdate = true;
  coverOwner.array.fill(777); coverOwner.needsUpdate = true;
  drawn.begin();
  assert.equal(mesh.geometry.attributes.position.getX(0), 12);
  assert.equal(mesh.geometry.attributes.coverOwner.getX(0), 777);
  drawn.end();
  coverOwner.array.fill(888); coverOwner.needsUpdate = true;
  drawn.begin();
  assert.equal(mesh.geometry.attributes.coverOwner.getX(0), 888);
  drawn.end();
  a.visible = b.visible = false;
  drawn.begin(); assert.deepEqual(root.children, []); drawn.end();
  b.visible = true; a.visible = true;
  drawn.begin();
  assert.equal(root.children[0], mesh);
  assert.equal(mesh.geometry.drawRange.count, 12);
  drawn.end();
});

test('빈 자리가 없거나 그리기 조건이 다른 조각은 원본을 한 번만 그린다', async () => {
  const state = testScene(), { drawn, root, piece } = state;
  piece(1); piece(2);
  const overflow = piece(3), order = piece(4), layer = piece(5), changed = piece(6), child = piece(7);
  order.renderOrder = 1; layer.layers.set(8); changed.receiveShadow = false;
  child.add(new T.Mesh());
  const [{ mesh }] = await sample(state, 1, 12);
  drawn.begin();
  assert.deepEqual(new Set(root.children), new Set([mesh, overflow, order, layer, changed, child]));
  assert.equal(root.children.length, 6);
  drawn.end();
});

function debris(geometry, material, capacity, x) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.name = 'Battle batch';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.layers.set(7);
  for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x + i, 0, 0));
  return mesh;
}

test('같은 재질의 움직이는 조각과 멈춘 조각을 합쳐도 폭·좌표·그림자 원본을 보존한다', async () => {
  const { instancePlans, farInstances } = await import('./battle/far-instances.js');
  const { farDraws } = await import('./battle/far-draws.js');
  const { root, drawn, wall, camera } = testScene();
  const boxes = [1, 2, 3].map(width => {
    const geometry = new T.BoxGeometry().toNonIndexed(), { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * width / 5);
    return geometry;
  });
  const a = debris(boxes[0], wall, 12, 1), b = debris(boxes[2], wall, 10, 21);
  a.count = 2; b.count = 3;
  a.layers.enable(9); b.layers.enable(11);
  const other = debris(boxes[0], new T.MeshStandardMaterial(), 10, 0), transparent = debris(boxes[2], new T.MeshBasicMaterial({ transparent: true }), 8, 1);
  root.add(a, b, other, transparent);
  const plans = instancePlans(root.children, boxes);
  assert.equal(plans.length, 1);
  const plan = plans[0], geometry = boxes[0].clone();
  geometry.setAttribute('pieceWidth', new T.InstancedBufferAttribute(new Float32Array(plan.limit), 1));
  plan.mesh = new T.InstancedMesh(geometry, new T.MeshStandardMaterial(), plan.limit);
  const instances = farInstances(plans);
  drawn.project = farDraws(camera, [], instances);
  drawn.begin();
  assert.deepEqual(root.children, [plan.mesh, other, transparent]);
  assert.deepEqual(drawn.originals, [a, b, other, transparent]);
  assert.equal(a.layers.mask, 640);
  assert.equal(b.layers.mask, 2176);
  assert.equal(plan.mesh.count, 5);
  const expected = [1, 2, 21, 22, 23];
  for (let i = 0; i < 5; i++) assert.equal(plan.mesh.instanceMatrix.array[i * 16 + 12], expected[i]);
  assert.deepEqual(geometry.attributes.pieceWidth.array.slice(0, 5), Float32Array.of(.2, .2, .6, .6, .6));
  const initial = plan.mesh.instanceMatrix.version;
  drawn.end();
  drawn.begin();
  assert.equal(plan.mesh.instanceMatrix.version, initial);
  drawn.end();
  a.count = 1;
  a.setMatrixAt(0, new T.Matrix4().makeTranslation(710, 0, 0));
  a.instanceMatrix.needsUpdate = true;
  drawn.begin();
  assert.equal(plan.mesh.count, 4);
  assert.equal(plan.mesh.instanceMatrix.array[12], 710);
  assert.equal(plan.mesh.instanceMatrix.array[28], 21);
  drawn.end();
  a.visible = false;
  drawn.begin(); assert.deepEqual(root.children, [b, other, transparent]); drawn.end();
});

test('바닥 조각 묶음이 넘치면 빠뜨리지 않고 원본을 그리며 같은 도형의 다른 재질을 섞지 않는다', async () => {
  const { instancePlans, farInstances } = await import('./battle/far-instances.js');
  const { farDraws } = await import('./battle/far-draws.js');
  const { root, drawn, wall, camera } = testScene(), shape = new T.BoxGeometry(), color = new T.MeshStandardMaterial();
  const a = debris(shape, wall, 5, 1), b = debris(shape, wall, 5, 2), c = debris(shape, wall, 5, 3), other = debris(shape, color, 1, 1);
  root.add(a, b, c, other);
  const plans = instancePlans(root.children, []);
  assert.equal(plans.length, 1);
  const plan = plans[0];
  plan.limit = 10;
  plan.mesh = new T.InstancedMesh(shape, wall, plan.limit);
  drawn.project = farDraws(camera, [], farInstances(plans));
  drawn.begin();
  assert.deepEqual(root.children, [plan.mesh, c, other]);
  assert.equal(plan.mesh.count, 10);
  drawn.end();
  c.frustumCulled = true;
  c.boundingSphere = new T.Sphere(new T.Vector3(3000, 0, 0), 2);
  drawn.begin();
  assert.deepEqual(root.children, [plan.mesh, other]);
  drawn.end();
});

function models(state, members = 3) {
  const { root } = state, parts = [], paint = new T.MeshStandardMaterial();
  const other = [new T.MeshStandardMaterial(), new T.MeshStandardMaterial()];
  paint.onBeforeCompile = shader => { shader.vertexShader = '#define ROLLED vec3( 0.0 )\n' + shader.vertexShader; };
  for (let i = 0; i < members; i++) {
    const geometry = new T.PlaneGeometry(1, 1);
    geometry.addGroup(0, 3, 0); geometry.addGroup(3, 3, 1);
    geometry.computeBoundingSphere();
    parts.push(geometry);
  }
  function spawn(x, burned = false) {
    const objects = parts.map((geometry, n) => {
      const material = burned ? other : paint;
      const mesh = !n ? new T.InstancedMesh(geometry, material, 1) : new T.Mesh(geometry, material);
      mesh.name = 'Fused';
      mesh.position.set(x, n, 0);
      mesh.rotation.y = n * .3;
      mesh.layers.set(7);
      mesh.userData.charred = true;
      mesh.receiveShadow = true;
      if (!n && !burned) mesh.instanceColor = new T.InstancedBufferAttribute(Float32Array.of(.5, .7, 0), 3);
      root.add(mesh);
      return mesh;
    });
    return { objects, *meshes(tier) { if (tier === 2) for (const object of objects) yield { object, geometry: object.geometry, material: object.material }; } };
  }
  function allocate(data, wreck) {
    const geometry = new T.InstancedBufferGeometry();
    if (wreck) geometry.attributes = data.joined.attributes;
    else for (const [name, attribute] of Object.entries(data.attributes)) geometry.setAttribute(name, new T.BufferAttribute(attribute.array, attribute.itemSize));
    geometry.setIndex(new T.BufferAttribute(wreck ? data.burnt : data.live, 1));
    return { mesh: new T.Mesh(geometry, null), ids: [new T.Material(), new T.Material()] };
  }
  return { parts, spawn, allocate, paint };
}

test('같은 모형 두 대의 차체와 각 회전부를 한 번에 그리되 행렬과 구른 거리를 따로 쓴다', async () => {
  const { farUnits } = await import('./battle/far-units.js'), { farDraws } = await import('./battle/far-draws.js');
  const state = testScene(), { root, camera, drawn } = state, { parts, spawn, allocate } = models(state);
  const one = spawn(1), two = spawn(14), wreck = spawn(5, true);
  for (const part of wreck.objects) part.visible = false;
  const actors = farUnits(allocate), original = parts.map(g => [...g.attributes.position.array]), data = actors.stage(one);
  const warm = [...actors.warm(data, wreck)];
  assert.equal(warm.length, 3);
  drawn.project = farDraws(camera, [], null, actors);
  drawn.begin();
  const [all] = root.children;
  assert.equal(root.children.length, 1);
  assert.equal(all.geometry.instanceCount, 2);
  assert.equal(all.geometry.index.count, 18);
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader };
  all.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /gl_InstanceID/);
  assert.match(shader.vertexShader, /#define ROLLED pieceRoll/);
  assert.deepEqual(shader.uniforms.pieceRoll.value.slice(0, 3), Float32Array.of(.5, .7, 0));
  for (const [i, o] of [...one.objects, ...two.objects].entries()) {
    assert.deepEqual(shader.uniforms.pieceWorld.value.slice(i * 16, i * 16 + 16), Float32Array.from(o.matrixWorld.elements));
    assert.equal(o.geometry.attributes.position, all.geometry.attributes.position);
    const { array } = o.geometry.index;
    assert.deepEqual([...array], [0, 2, 1, 2, 3, 1].map(v => v + 4 * (i % 3)));
    assert.deepEqual([...o.geometry.attributes.position.array.slice(12 * (i % 3), 12 * (i % 3 + 1))], original[i % 3]);
  }
  drawn.end();
  two.objects[1].rotation.y += .8;
  drawn.begin();
  assert.equal(root.children[0], all);
  assert.deepEqual(shader.uniforms.pieceWorld.value.slice(64, 80), Float32Array.from(two.objects[1].matrixWorld.elements));
  drawn.end();
});

test('잔해의 두 표면, 빠진 부품과 거리 전환 중인 개별 재질을 섞지 않는다', async () => {
  const { farUnits } = await import('./battle/far-units.js'), { farDraws } = await import('./battle/far-draws.js');
  const state = testScene(), { root, camera, drawn } = state, { spawn, allocate, paint } = models(state);
  const one = spawn(1), wreck = spawn(5, true), actors = farUnits(allocate);
  const data = actors.stage(one), warm = [...actors.warm(data, wreck)];
  drawn.project = farDraws(camera, [], null, actors);
  const faded = new T.MeshStandardMaterial();
  one.objects[1].material = faded;
  drawn.begin();
  const burnt = warm[1].object;
  assert.deepEqual(new Set(root.children), new Set([...one.objects, burnt]));
  assert.equal(root.children.length, 4);
  assert.equal(burnt.geometry.instanceCount, 1);
  assert.deepEqual(burnt.geometry.groups.map(g => [g.start, g.count, g.materialIndex]), [[0, 9, 0], [9, 9, 1]]);
  assert.deepEqual([...burnt.geometry.index.array], [0,2,1,4,6,5,8,10,9,2,3,1,6,7,5,10,11,9]);
  drawn.end();
  one.objects[1].material = paint;
  wreck.objects[2].visible = false;
  drawn.begin();
  assert.deepEqual(new Set(root.children), new Set([warm[0].object, ...wreck.objects.slice(0, 2)]));
  drawn.end();
  drawn.project = undefined;
  drawn.begin();
  assert.deepEqual(root.children, [...one.objects, ...wreck.objects.slice(0, 2)]);
  drawn.end();
});

test('뒤집힌 조각은 앞뒷면 판정이 바뀌므로 원래 그리기 순서를 지킨다', async () => {
  const state = testScene(), { drawn, root, piece } = state;
  const first = piece(1), second = piece(2), reflected = piece(3);
  reflected.scale.z *= -1;
  const [{ mesh }] = await sample(state, 1, 18);
  drawn.begin();
  assert.deepEqual(root.children.map(o => o.id), [mesh.id, reflected.id]);
  assert.deepEqual(drawn.originals, [first, second, reflected]);
  drawn.end();
});

test('기울어진 건물의 같은 층판을 모으고 가림 번호와 건물별 행렬을 원래대로 보낸다', async () => {
  const { farDraws } = await import('./battle/far-draws.js');
  const { rows } = await import('./battle/far-pose.js');
  const { root, drawn, camera } = testScene();
  const source = new T.MeshStandardMaterial();
  function slab(x, owner) {
    const geometry = new T.BoxGeometry();
    geometry.userData.cutSlot = true;
    geometry.setAttribute('coverOwner', new T.BufferAttribute(new Uint16Array(24).fill(owner), 1));
    geometry.computeBoundingSphere();
    const object = new T.Mesh(geometry, source);
    object.layers.set(7);
    object.position.set(x, 3, -2);
    object.scale.set(6, .34, 8);
    object.rotation.set(.1, .3, x / 17);
    root.add(object);
    return object;
  }
  const a = slab(1, 35), b = slab(3, 54), c = slab(5, 54), outside = slab(1000, 43);
  const other = slab(7, 82), split = slab(9, 21), lit = slab(11, 78);
  other.material = new T.MeshStandardMaterial();
  split.geometry.setDrawRange(0, 12);
  lit.receiveShadow = true;
  const geometry = new T.InstancedBufferGeometry().copy(new T.BoxGeometry());
  geometry.setAttribute('pieceNumber', new T.InstancedBufferAttribute(Uint8Array.from({ length: rows }, (_, i) => i), 1));
  const owner = new T.InstancedBufferAttribute(new Uint16Array(rows), 1);
  geometry.setAttribute('coverOwner', owner);
  const mesh = new T.Mesh(geometry, source.clone());
  drawn.project = farDraws(camera, [{ source, mesh, kind: 'core' }]);
  drawn.begin();
  assert.deepEqual(root.children.map(o => o.id), [mesh, other, split, lit].map(o => o.id));
  assert.deepEqual(drawn.originals, [a, b, c, outside, other, split, lit]);
  assert.equal(mesh.receiveShadow, false);
  assert.equal(geometry.instanceCount, 3);
  assert.deepEqual([...owner.array.slice(0, 3)], [35, 54, 54]);
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader };
  mesh.material.onBeforeCompile(shader);
  assert.deepEqual([...shader.uniforms.pieceWorld.value.slice(16, 32)], Array.from(new Float32Array(b.matrixWorld.elements)));
  drawn.end();
  const version = owner.version;
  b.position.y = 4;
  drawn.begin();
  assert.equal(owner.version, version);
  assert.equal(shader.uniforms.pieceWorld.value[29], 4);
  drawn.end();
  b.visible = false;
  c.geometry.attributes.coverOwner.array.fill(402);
  c.geometry.attributes.coverOwner.needsUpdate = true;
  drawn.begin();
  assert.equal(geometry.instanceCount, 2);
  assert.deepEqual([...owner.array.slice(0, 2)], [35, 402]);
  assert.deepEqual(owner.updateRanges, [{ start: 1, count: 1 }]);
  drawn.end();
});
