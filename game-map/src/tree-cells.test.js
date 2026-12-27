// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Frustum, Group, Matrix4, MeshStandardMaterial, PerspectiveCamera, Sphere, Texture, Vector3 } from 'three';

// 손가락으로 쓰는 기기의 전투는 화면에 드는 나무만 모형으로 담는다.
globalThis.matchMedia = () => ({ matches: true });
const { drain } = await import('./world-real/steps.js');
const { drawRules } = await import('./shared/draw-rules.js');
const { makeTrees } = await import('./world-real/vegetation.js');
const { patchSteps } = await import('./world-real/tree-patches.js');
const { roomFor } = await import('./world-real/tree-near.js');
const { tree: rule } = drawRules({ battle: true, touch: true }), { tree: above } = drawRules({ touch: true });

function random(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
/** 960m 조각 하나의 숲. 7m 격자에서 자리를 조금씩 흩는다. */
function forest(share, seed = 7) {
  const next = random(seed), rows = [];
  for (let x = -476; x < 480; x += 7) for (let z = -476; z < 480; z += 7) {
    if (next() > share) continue;
    rows.push({ x: x + next() * 3, y: 20 + x / 20, z: z + next() * 3, spread: 3 + next() * 2, height: 8 + next() * 5, turn: next() * 6, variant: Math.floor(next() * 6), tint: '#ffffff', slope: [next() * .4 - .2, 0] });
  }
  return rows;
}
function plant(rows) {
  const box = new BoxGeometry(), material = new MeshStandardMaterial(), kinds = Array.from({ length: 6 });
  const kit = { models: kinds.map(() => ({ wood: box.clone(), leaves: box.clone() })), barks: kinds.map(() => material.clone()), leaves: kinds.map(() => material.clone()), target: new Texture(), weather: { points: new Group(), update() {} }, weatherAt: -1 };
  const group = new Group();
  new Group().add(group);
  group.position.set(4800, 0, -960);
  const trees = makeTrees(group, { shadowMap: {} }, rows, kit), named = name => group.children.filter(mesh => mesh.name === name);
  group.updateMatrixWorld();
  return { group, trees, far: named('Distant trees'), near: named('Near trees'), trunks: named('Near tree trunks') };
}
/** 조각의 자리로 옮긴 카메라. 지도도 같은 방법으로 넘긴다(tile-world.js). */
function eyes(group) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .8, 4000);
  const local = Object.create(camera, { position: { value: new Vector3() } });
  return { camera, local, look(x, y, z, yaw, pitch) {
    camera.rotation.order = 'YXZ';
    camera.position.set(x, y, z).add(group.position); camera.rotation.set(-pitch, yaw, 0); camera.updateMatrixWorld();
    local.position.set(x, y, z);
    return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  } };
}
const sent = (mesh, camera) => { mesh.onBeforeRender(null, null, camera); const { count } = mesh; mesh.onAfterRender(); return count; };

test('나무는 저마다 한 묶음에만 들고, 적은 조각은 나누지 않으며 우거진 조각은 네 칸까지만 나눈다', () => {
  const few = drain(patchSteps(forest(.02))), many = drain(patchSteps(forest(.95))), street = drain(patchSteps(forest(.07)));
  assert.equal(few.patches.length, 1);
  assert.ok(many.patches.length <= 25, `묶음 ${many.patches.length}개`);
  assert.ok(street.patches.length > 1 && street.patches.every(({ count }) => count >= 80), '가른 묶음마다 그릴 만큼 들었다');
  for (const { trees, patches, cells } of [few, many, street]) {
    assert.equal(new Set(trees).size, trees.length);
    assert.equal(patches.reduce((sum, { count }) => sum + count, 0), trees.length);
    let at = 0;
    for (const cell of patches.flatMap(patch => patch.cells)) {
      assert.equal(cell.from, at);
      at += cell.count;
      for (let i = cell.from; i < at; i++) assert.ok(trees[i].x >= cell.x0 && trees[i].x <= cell.x1 && trees[i].z >= cell.z0 && trees[i].z <= cell.z1 && trees[i].y + trees[i].height <= cell.y1);
    }
    assert.equal(at, trees.length);
    assert.equal(cells.length, patches.flatMap(patch => patch.cells).length);
  }
  assert.equal(drain(patchSteps([])).patches.length, 1, '나무가 없는 조각도 재질을 엮을 메시를 갖는다');
});

test('모형을 담을 자리는 눈이 어디에 있든 둘레의 나무보다 많다', () => {
  const rows = forest(.6, 11), room = roomFor(rows, 6, 50), next = random(3);
  for (let turn = 0; turn < 300; turn++) {
    const x = next() * 1000 - 500, z = next() * 1000 - 500, counts = new Int32Array(6);
    for (const row of rows) if (Math.hypot(row.x - x, row.z - z) < 50) counts[row.variant]++;
    counts.forEach((count, kind) => assert.ok(count <= room[kind]));
  }
  assert.ok(room.reduce((sum, count) => sum + count) < rows.length / 8);
});

test('화면에 드는 나무는 끝 안에서 빠지지 않고, 화면 밖과 끝 밖의 묶음은 보내지 않는다', () => {
  const rows = forest(.9), { group, far, trees } = plant(rows), eye = eyes(group), next = random(5), spot = new Vector3();
  let skipped = 0;
  for (const mesh of far) { assert.equal(mesh.frustumCulled, true); assert.ok(Number.isFinite(mesh.boundingSphere.radius)); }
  for (let turn = 0; turn < 60; turn++) {
    const x = next() * 1800 - 900, z = next() * 1800 - 900, sight = eye.look(x, 40, z, next() * 6.28, next() * .5);
    trees.update(eye.local, turn, new Vector3(), turn);
    const drawn = new Set();
    for (const mesh of far) {
      const count = mesh.intersectsFrustum(sight) ? sent(mesh, eye.camera) : 0;
      if (!count) { skipped++; continue; }
      for (let i = 0; i < count; i++) drawn.add(mesh.instanceMatrix.array[i * 16 + 12] + ',' + mesh.instanceMatrix.array[i * 16 + 14]);
    }
    for (const row of rows) {
      spot.set(row.x, row.y + row.height / 2, row.z).add(group.position);
      if (spot.distanceTo(eye.camera.position) < rule.end.m && sight.containsPoint(spot)) assert.ok(drawn.has(Math.fround(row.x) + ',' + Math.fround(row.z)), '화면에 드는 나무가 빠졌다');
    }
  }
  assert.ok(skipped > far.length * 30, `보내지 않은 묶음 ${skipped}개`);
});

test('위에서 볼 때는 보는 곳에서 끝을 재고, 옮겨 가는 동안에는 두 끝 사이다', () => {
  const { group, far, trees } = plant(forest(.05)), eye = eyes(group);
  eye.look(0, 900, 900, 0, Math.PI / 4);
  trees.update(eye.local, 0);
  assert.equal(sent(far[0], eye.camera), 0, '땅에서 보는 끝보다 멀다');
  Object.assign(eye.camera.userData, { mapAerial: true, mapHeight: 880 });
  assert.equal(sent(far[0], eye.camera), far[0].count);
  eye.camera.userData.mapShare = 0;
  assert.equal(sent(far[0], eye.camera), 0);
  delete eye.camera.userData.mapShare;
  eye.look(0, 900, 900 + above.end.above + 700, 0, Math.PI / 4);
  assert.equal(sent(far[0], eye.camera), 0, '보는 곳에서 끝보다 멀다');
});

test('로딩에서 한 번 그려 보는 카메라에는 멀거나 빈 묶음도 보내 GPU의 준비를 마친다', () => {
  const { group, far, near } = plant(forest(.05)), eye = eyes(group);
  eye.look(0, 5000, 0, 0, 0);
  eye.camera.userData.flightPreparation = true;
  // 준비하는 쪽이 한 그루만 그리게 해 둔다(tile-warm.js).
  for (const mesh of [far[0], near[0]]) { mesh.count = 1; assert.equal(sent(mesh, eye.camera), 1); }
});

test('휴대폰 전투는 화면에 드는 가까운 나무만 모형으로 담고, 모형과 그림의 몫은 늘 하나가 된다', () => {
  const rows = forest(.8), { group, trees, far, near, trunks } = plant(rows), eye = eyes(group), spot = new Vector3(), ball = new Sphere();
  const where = new Map(rows.map(row => [Math.fround(row.x) + ',' + Math.fround(row.z), row])), of = (mesh, i) => where.get(mesh.instanceMatrix.array[i * 16 + 12] + ',' + mesh.instanceMatrix.array[i * 16 + 14]);
  let modelled = 0, inReach = 0;
  for (let turn = 0; turn < 400; turn++) {
    const x = turn * .4 - 80, z = Math.sin(turn / 40) * 10, yaw = Math.sin(turn / 25) * 3, sight = eye.look(x, 26 + x / 20, z, yaw, .3), time = turn / 30;
    trees.update(eye.local, time, new Vector3(), time);
    const pictures = new Map(), models = new Map();
    for (const mesh of far) for (let i = 0; i < mesh.count; i++) pictures.set(of(mesh, i), mesh.geometry.attributes.lodDither.array[i]);
    near.forEach((mesh, kind) => {
      assert.equal(mesh.count, trunks[kind].count);
      assert.equal(sent(mesh, eye.camera), mesh.count, '건물에 가리지 않은 모형은 모두 보낸다');
      if (mesh.visible) assert.ok(Number.isFinite(mesh.boundingSphere.radius));
      for (let i = 0; i < mesh.count; i++) {
        const row = of(mesh, i);
        models.set(row, mesh.geometry.attributes.lodDither.array[i]);
        ball.center.set(row.x, row.y + row.height / 2, row.z); ball.radius = Math.max(row.height * .5, row.spread);
        assert.ok(mesh.boundingSphere.center.distanceTo(ball.center) + ball.radius <= mesh.boundingSphere.radius + 1e-6, '묶음의 경계가 나무를 감싼다');
      }
    });
    modelled += models.size;
    for (const row of rows) {
      const share = pictures.get(row), model = models.get(row) ?? 0;
      assert.ok(Math.abs(-1 - share - (model ? model - 1 : 0)) < 1e-6, '그림이 물러난 몫만큼 모형이 선다');
      spot.set(row.x, row.y + row.height / 2, row.z).add(group.position);
      const away = spot.distanceTo(eye.camera.position);
      if (away < rule.impostor.m) inReach++;
      if (turn < 20 || away > rule.impostor.m * .75) continue;
      if (sight.containsPoint(spot)) assert.equal(share, -2, '화면 안의 가까운 나무는 모형이다');
    }
  }
  assert.ok(modelled > 2000 && modelled < inReach * .6, `모형 ${modelled / 400}그루, 둘레 ${inReach / 400}그루`);
});
