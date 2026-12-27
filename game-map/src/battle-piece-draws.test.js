// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { flatWhileDrawing } from './battle/shown.js';
import { castLayer, freshLayer, stillLayer, unitLayer } from './shared/unit-layers.js';

function setup() {
  const root = new T.Group(), drawn = flatWhileDrawing(root), camera = new T.PerspectiveCamera(52, 1, 1, 640);
  camera.position.set(4, 2, 185);
  camera.lookAt(0, 0, 0);
  camera.layers.enable(unitLayer);
  camera.updateMatrixWorld();
  const sun = new T.OrthographicCamera(-160, 160, 160, -160, 1, 400);
  sun.position.set(30, 190, 8);
  sun.lookAt(0, 0, 0);
  sun.layers.set(castLayer);
  sun.updateMatrixWorld();
  const wall = new T.MeshStandardMaterial(), trims = new T.MeshStandardMaterial();
  function piece(x, material = wall, shape) {
    const geometry = shape ?? new T.PlaneGeometry(1, 1).toNonIndexed();
    geometry.userData.cutSlot = true;
    if (!shape) { geometry.userData.kind = 'wall'; geometry.setDrawRange(0, 6); }
    if (!geometry.attributes.coverOwner) geometry.setAttribute('coverOwner', new T.BufferAttribute(new Uint16Array(geometry.attributes.position.count).fill(500 + x), 1));
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.layers.set(unitLayer);
    if (!shape) mesh.layers.enable(castLayer);
    mesh.castShadow = mesh.receiveShadow = !shape;
    mesh.position.set(x, .2, 4);
    mesh.rotation.set(.1, x * .03, -.04);
    mesh.scale.set(1, 1.3, 1.2);
    root.add(mesh);
    return mesh;
  }
  async function open(room = 96, limit = 16) {
    const { pieceDraws } = await import('./battle/piece-draws.js');
    const tables = [11, 4].map(width => new T.DataTexture(new Float32Array(width * 4 * limit), width, limit, T.RGBAFormat, T.FloatType));
    const forms = [];
    for (const kind of ['wall', 'core']) {
      const geometry = new T.BufferGeometry();
      for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2], ['coverOwner', 1]]) geometry.setAttribute(key, new T.BufferAttribute(key === 'coverOwner' ? new Uint16Array(room) : new Float32Array(size * room), size));
      geometry.boundingSphere = new T.Sphere();
      const faces = [wall, trims].map(source => ({ source, mesh: new T.Mesh(geometry, new T.MeshStandardMaterial()) }));
      const caster = kind === 'wall' ? new T.Mesh(geometry, new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })) : undefined;
      forms.push({ kind, geometry, faces, caster });
    }
    const batch = pieceDraws(root, camera, forms, ...tables);
    drawn.cuts = batch;
    return { batch, forms, tables };
  }
  return { root, drawn, camera, sun, wall, trims, piece, open };
}

function checkPose(batch, table, index, object, camera, depth = false) {
  const view = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
  const data = table.image.data, start = (batch.first.value + index) * table.image.width * 4;
  assert.deepEqual(data.slice(start, start + 16), Float32Array.from(view.elements));
  if (depth) return;
  assert.deepEqual(data.slice(start + 16, start + 32), Float32Array.from(object.matrixWorld.elements));
  const normal = new T.Matrix3().getNormalMatrix(view);
  assert.deepEqual(data.slice(start + 32, start + 41), Float32Array.from(normal.elements));
}

test('그림을 그릴 때만 조각을 바꾸고 원본과 햇빛이 보는 조각은 따로 고른다', () => {
  const { root, drawn, piece, sun } = setup(), a = piece(1), b = piece(2), before = root.children, shown = [], cast = [];
  drawn.cuts = { enabled: false, main: () => shown, shadow: () => cast };
  drawn.begin();
  assert.deepEqual(root.children, [a, b]);
  drawn.end();
  drawn.cuts.enabled = true;
  drawn.begin();
  assert.equal(root.children, shown);
  assert.deepEqual(drawn.shadow(sun, stillLayer), [a, b]);
  assert.deepEqual(drawn.shadow(sun, freshLayer), [a, b]);
  assert.equal(drawn.shadow(sun, castLayer), cast);
  assert.equal(a.parent, root);
  drawn.end();
  assert.equal(root.children, before);
  assert.equal(drawn.shadow(sun, castLayer), undefined);
});

test('같은 재질은 한 번에 보내고 각 조각의 수·행렬·가림 번호를 원본과 맞춘다', async () => {
  const { root, drawn, camera, piece, trims, open } = setup();
  const a = piece(1), b = piece(2), c = piece(3, trims);
  b.geometry.setDrawRange(0, 3);
  const { forms, tables, batch } = await open();
  const [face, trim] = forms[0].faces;
  drawn.begin();
  assert.equal(root.children.length, 2);
  assert.equal(face.mesh._multiDrawCount, 2);
  assert.equal(trim.mesh._multiDrawCount, 1);
  assert.equal(face.mesh.isBatchedMesh, true);
  assert.equal(face.mesh._colorsTexture, null);
  assert.equal(face.mesh._matricesTexture, tables[0]);
  assert.equal(batch.stats.main, 3);
  assert.equal(batch.stats.groups, 2);
  for (const [group, expected] of [[face, [b, a]], [trim, [c]]]) {
    const mesh = group.mesh;
    for (const [i, original] of expected.entries()) {
      const start = mesh._multiDrawStarts[i], count = mesh._multiDrawCounts[i];
      assert.equal(count, original.geometry.drawRange.count);
      checkPose(group, tables[0], i, original, camera);
      for (const [name, dest] of Object.entries(mesh.geometry.attributes)) {
        const n = dest.itemSize;
        assert.deepEqual(dest.array.slice(start * n, (start + count) * n), original.geometry.attributes[name].array.slice(0, count * n));
      }
    }
  }
  drawn.end();
  assert.deepEqual(root.children, [a,b,c]);
});

test('같은 칸을 다시 빌리거나 가림 번호만 바꿀 때 필요한 구간만 다시 쓴다', async () => {
  const { root, drawn, piece, open } = setup(), a = piece(1), b = piece(2);
  const { forms, batch } = await open();
  const { position, coverOwner } = forms[0].geometry.attributes;
  drawn.begin(); drawn.end();
  for (const attribute of Object.values(forms[0].geometry.attributes)) attribute.clearUpdateRanges();
  const version = position.version;
  b.position.x += 5;
  drawn.begin(); drawn.end();
  assert.equal(position.version, version);
  assert.equal(batch.stats.copied, 0);
  a.geometry.attributes.coverOwner.array.fill(812);
  a.geometry.attributes.coverOwner.needsUpdate = true;
  drawn.begin(); drawn.end();
  assert.equal(coverOwner.array[0], 812);
  assert.equal(position.version, version);
  a.geometry.attributes.position.array.fill(2);
  a.geometry.attributes.position.needsUpdate = true;
  a.geometry.setDrawRange(0, 3);
  drawn.begin();
  assert.equal(position.version, version + 1);
  assert.equal(position.array[0], 2);
  assert.equal(root.children[0]._multiDrawCount, 2);
  assert.equal(position.updateRanges[0].count, 9);
  drawn.end();
});

test('본 화면 밖에서 그림자를 드리우거나 반대로 빛의 시야에서 나갈 수 있다', async () => {
  const { root, drawn, piece, sun, open } = setup(), a = piece(1), b = piece(120), c = piece(3);
  c.layers.disable(castLayer); c.layers.enable(stillLayer);
  const { forms, batch, tables } = await open();
  drawn.begin();
  assert.equal(root.children[0]._multiDrawCount, 2);
  const originals = drawn.shadow(sun, freshLayer);
  assert.deepEqual(originals, [a,b,c]);
  const casts = drawn.shadow(sun, castLayer), { caster, depth } = forms[0];
  assert.ok(casts.includes(caster));
  assert.equal(caster.material.allowOverride, false);
  assert.equal(caster._multiDrawCount, 2);
  assert.equal(batch.stats.shadow, 2);
  assert.equal(batch.stats.shadeGroups, 1);
  checkPose(depth, tables[1], 0, a, sun, true);
  checkPose(depth, tables[1], 1, b, sun, true);
  drawn.end();
  sun.position.x -= 400; sun.updateMatrixWorld();
  drawn.begin();
  assert.ok(!drawn.shadow(sun, castLayer).includes(caster));
  assert.deepEqual(drawn.shadow(sun, stillLayer), originals);
  drawn.end();
});

test('빈칸과 행렬 자리가 모자라면 넘친 조각만 원본으로 그린다', async () => {
  for (const [room, limit] of [[6, 16], [96, 1]]) {
    const { root, drawn, piece, open } = setup();
    const a = piece(1), b = piece(2), other = piece(3, new T.MeshStandardMaterial());
    const mirror = piece(4); mirror.scale.x = -1;
    const { batch } = await open(room, limit);
    for (let i = 0; i < 3; i++) {
      drawn.begin();
      assert.equal(batch.stats.main, 1);
      assert.equal(root.children.filter(m => m === a || m === b).length, 1);
      assert.ok(root.children.includes(mirror) && root.children.includes(other));
      drawn.end();
    }
    a.visible = false;
    drawn.begin();
    assert.equal(batch.stats.main, 1);
    assert.ok(!root.children.includes(b));
    drawn.end();
    batch.enabled = false;
    drawn.begin();
    assert.deepEqual(root.children, [b, other, mirror]);
    drawn.end();
  }
});

test('같은 건물의 기둥·층판은 상자 하나를 공유해 각자 다른 행렬을 읽는다', async () => {
  const { root, drawn, camera, piece, trims, open } = setup(), shape = new T.BoxGeometry();
  const a = piece(1, undefined, shape), b = piece(2, trims, shape), c = piece(3, trims, shape);
  const { forms, tables, batch } = await open(36);
  drawn.begin();
  assert.equal(root.children.length, 2);
  assert.equal(batch.stats.cores, 3);
  const [shaft, slabs] = forms[1].faces;
  for (const [face, expected] of [[shaft, [a]], [slabs, [c, b]]]) {
    for (const [i, obj] of expected.entries()) {
      assert.equal(face.mesh._multiDrawStarts[i], 0);
      assert.equal(face.mesh._multiDrawCounts[i], 36);
      checkPose(face, tables[0], i, obj, camera);
    }
  }
  for (const [key, dest] of Object.entries(forms[1].geometry.attributes)) {
    const src = shape.attributes[key];
    for (let i = 0; i < 36; i++) for (let k = 0; k < dest.itemSize; k++) assert.equal(dest.array[i * dest.itemSize + k], src.array[shape.index.array[i] * src.itemSize + k]);
  }
  drawn.end();
});

test('원래 재질의 마감·가림 처리를 보존하고 한 번만 행렬표를 읽도록 엮는다', async () => {
  const { wall, piece, open } = setup();
  piece(1);
  wall.onBeforeCompile = shader => { shader.vertexShader = 'attribute float coverOwner;\n' + shader.vertexShader; shader.uniforms.facade = { value: 3 }; };
  const { forms } = await open();
  for (const mesh of [forms[0].faces[0].mesh, forms[0].caster]) {
    const shader = { vertexShader: T.ShaderLib[mesh.material.isMeshDepthMaterial ? 'depth' : 'standard'].vertexShader, uniforms: {} };
    mesh.material.onBeforeCompile(shader, {});
    assert.match(shader.vertexShader, /gl_DrawID/);
    assert.match(shader.vertexShader, /#undef USE_BATCHING/);
    assert.match(shader.vertexShader, /#define modelViewMatrix/);
    if (mesh.material.isMeshDepthMaterial) assert.doesNotMatch(shader.vertexShader, /#define normalMatrix/);
    else {
      assert.equal(shader.uniforms.facade.value, 3);
      assert.match(shader.vertexShader, /coverOwner/);
      assert.match(shader.vertexShader, /#define normalMatrix/);
    }
  }
});

test('그릴 길이만 줄여도 앞서 쓴 뒷부분을 다시 보내지 않는다', async () => {
  const { piece, drawn, root, open } = setup(), a = piece(1);
  await open();
  for (const count of [6, 3, 6]) {
    a.geometry.setDrawRange(0, count);
    drawn.begin();
    assert.equal(root.children[0]._multiDrawCounts[0], count);
    drawn.end();
  }
});

test('그림자를 뽑고 나면 같은 원본으로 본 화면을 그릴 수 있고 새 칸은 처음 한 번만 올린다', async () => {
  const { piece, root, drawn, open, sun, camera } = setup(), front = piece(1), behind = piece(120);
  const { batch, tables, forms } = await open();
  drawn.begin();
  const main = root.children[0];
  assert.equal(main._multiDrawCount, 1);
  drawn.shadow(sun, castLayer);
  assert.equal(main._multiDrawCount, 1);
  checkPose(forms[0].faces[0], tables[0], 0, front, camera);
  assert.equal(batch.stats.copied, 12);
  drawn.end();
  behind.position.x = 3;
  drawn.begin();
  assert.equal(batch.stats.copied, 0);
  assert.equal(root.children[0]._multiDrawCount, 2);
  drawn.end();
});

test('같은 칸에서 조각이 바뀐 뒤에도 전후의 표시 순서와 숫자를 맞춘다', async () => {
  const { piece, root, drawn, open, camera, trims } = setup();
  const a = piece(1), b = piece(2);
  const { batch, forms, tables } = await open(12);
  drawn.begin(); drawn.end();
  a.material = trims;
  a.geometry.attributes.position.array.fill(11);
  a.geometry.attributes.position.needsUpdate = true;
  a.geometry.attributes.coverOwner.array.fill(18);
  a.geometry.attributes.coverOwner.needsUpdate = true;
  drawn.begin();
  const [left, right] = forms[0].faces;
  assert.equal(root.children.length, 2);
  checkPose(left, tables[0], 0, b, camera);
  checkPose(right, tables[0], 0, a, camera);
  assert.equal(batch.stats.copied, 6);
  assert.equal(forms[0].geometry.attributes.position.array[right.mesh._multiDrawStarts[0] * 3], 11);
  assert.equal(forms[0].geometry.attributes.coverOwner.array[right.mesh._multiDrawStarts[0]], 18);
  drawn.end();
});
