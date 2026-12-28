// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Frustum, Group, Matrix4, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, Sphere, Texture, Vector3 } from 'three';

// 손가락으로 쓰는 기기의 전투는 화면에 드는 나무만 모형으로 담는다.
globalThis.matchMedia = () => ({ matches: true });
const { drain } = await import('./world-real/steps.js');
const { drawRules, hold } = await import('./shared/draw-rules.js');
const { makeTrees } = await import('./world-real/vegetation.js');
const { cellSteps, treeEnd } = await import('./world-real/tree-patches.js');
const { spanSender } = await import('./world-real/part-spans.js');
const { joinEye, seat } = await import('./world-real/shadow-seat.js');
const { keepOnGpuOnly } = await import('./webgl-resources.js');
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
  sender.attach(group);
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
/** 그리기 명령에 닿은 색인의 구간만 적는 그리개. */
let runs = [];
const multi = { multiDrawElementsWEBGL(mode, counts, at, type, starts, from, drawn) { for (let i = 0; i < drawn; i++) runs.push([starts[from + i], counts[at + i]]); } };
const gl = { getExtension: () => multi, drawElements() { throw new Error('구간을 고르지 않고 통째로 보냈다'); }, drawArrays() {} };
const sender = spanSender({ getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 663 }), properties: { get: () => ({}) }, renderBufferDirect() {} });
/** 이 카메라에 보내는 나무의 번호와 드로우콜 하나에 담은 구간의 수. */
function drawn(mesh, camera, shadow = false) {
  runs = [];
  if (shadow) mesh.onBeforeShadow(null, mesh, null, camera); else mesh.onBeforeRender(null, null, camera);
  gl.drawElements(4, mesh.geometry.index.count, 5125, 0);
  mesh.onAfterRender();
  const { BYTES_PER_ELEMENT: bytes } = mesh.geometry.index.array, trees = new Set();
  for (const [start, count] of runs) for (let at = start / bytes; at < start / bytes + count; at += 6) trees.add(mesh.geometry.index.array[at] / 4);
  return { trees, runs: runs.length };
}
const spotOf = (mesh, index) => [0, 1, 2].map(axis => mesh.geometry.attributes.position.array[index * 12 + axis]);
const sent = (mesh, camera) => { mesh.onBeforeRender(null, null, camera); const { count } = mesh; mesh.onAfterRender(); return count; };

test('나무는 저마다 한 칸에만 들고, 이웃한 칸은 배열에서도 가깝다', () => {
  for (const rows of [forest(.02), forest(.95)]) {
    const { trees, cells } = drain(cellSteps(rows));
    assert.equal(new Set(trees).size, rows.length);
    let at = 0;
    for (const cell of cells) {
      assert.equal(cell.from, at);
      at += cell.count;
      for (let i = cell.from; i < at; i++) assert.ok(trees[i].x >= cell.x0 && trees[i].x <= cell.x1 && trees[i].z >= cell.z0 && trees[i].z <= cell.z1 && trees[i].y + trees[i].height <= cell.y1);
    }
    assert.equal(at, trees.length);
    assert.ok(cells.length <= 256);
  }
  assert.deepEqual(drain(cellSteps([])), { trees: [], cells: [] });
  assert.equal(plant([]).far.length, 1, '나무가 없는 조각도 재질을 엮을 메시를 갖는다');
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

test('화면에 드는 나무는 끝 안에서 빠지지 않고, 화면 밖과 끝 밖의 칸은 보내지 않는다', () => {
  const rows = forest(.9), { group, far: [mesh], trees } = plant(rows), eye = eyes(group), next = random(5), spot = new Vector3();
  let kept = 0, most = 0;
  assert.equal(mesh.frustumCulled, true);
  assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius));
  for (let turn = 0; turn < 60; turn++) {
    const x = next() * 1800 - 900, z = next() * 1800 - 900, sight = eye.look(x, 40, z, next() * 6.28, next() * .5);
    trees.update(eye.local, turn, new Vector3(), turn);
    const shown = sight.intersectsObject(mesh) ? drawn(mesh, eye.camera) : { trees: new Set(), runs: 0 }, places = new Set();
    kept += shown.trees.size; most = Math.max(most, shown.runs);
    for (const index of shown.trees) {
      const [tx, ty, tz] = spotOf(mesh, index);
      places.add(tx + ',' + tz);
      // 칸의 가장 가까운 나무가 끝 안이면 칸의 대각선만큼 더 먼 나무까지 함께 간다.
      assert.ok(spot.set(tx, ty, tz).add(group.position).distanceTo(eye.camera.position) < rule.end.m + 64 * Math.SQRT2 + 15, '끝 밖의 칸을 보냈다');
    }
    for (const row of rows) {
      spot.set(row.x, row.y + row.height / 2, row.z).add(group.position);
      if (spot.distanceTo(eye.camera.position) < rule.end.m && sight.containsPoint(spot)) assert.ok(places.has(Math.fround(row.x) + ',' + Math.fround(row.z)), '화면에 드는 나무가 빠졌다');
    }
  }
  assert.ok(kept / 60 < rows.length * .12, `한 장에 ${Math.round(kept / 60)}그루`);
  assert.ok(most < 60, `한 드로우콜의 구간 ${most}개`);
});

test('위에서 볼 때는 보는 곳에서 끝을 재고, 옮겨 가는 동안에는 두 끝 사이다', () => {
  const rows = forest(.05), { group, far: [mesh], trees } = plant(rows), eye = eyes(group), count = () => drawn(mesh, eye.camera).trees.size;
  eye.look(0, 900, 900, 0, Math.PI / 4);
  trees.update(eye.local, 0);
  assert.equal(count(), 0, '땅에서 보는 끝보다 멀다');
  Object.assign(eye.camera.userData, { mapAerial: true, mapHeight: 880 });
  const seen = count();
  assert.ok(seen > rows.length * .5);
  eye.camera.userData.mapShare = 0;
  assert.equal(count(), 0);
  delete eye.camera.userData.mapShare;
  eye.look(0, 900, 900 + above.end.above + 700, 0, Math.PI / 4);
  assert.equal(count(), 0, '보는 곳에서 끝보다 멀다');
});

test('로딩에서 한 번 그려 보는 카메라에는 끝 밖의 칸도 보내 GPU의 준비를 마치고, 그림자는 해에 드는 칸을 모두 드리운다', () => {
  const rows = forest(.05), { group, far: [mesh], near } = plant(rows), eye = eyes(group);
  eye.look(0, 2500, 0, 0, Math.PI / 2);
  assert.equal(drawn(mesh, eye.camera).trees.size, 0);
  eye.camera.userData.flightPreparation = true;
  assert.ok(drawn(mesh, eye.camera).trees.size > rows.length * .9);
  // 준비하는 쪽이 한 그루만 그리게 해 둔다(tile-warm.js).
  near[0].count = 1;
  assert.equal(sent(near[0], eye.camera), 1);
  const sun = new OrthographicCamera(-90, 90, 90, -90, 1, 4000);
  sun.position.set(300, 2000, 0).add(group.position); sun.lookAt(group.position); sun.updateMatrixWorld();
  const lit = drawn(mesh, sun, true).trees, light = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)), spot = new Vector3();
  assert.ok(lit.size > 0 && lit.size < rows.length * .2);
  for (let i = 0; i < rows.length; i++) if (light.containsPoint(spot.fromArray(spotOf(mesh, i)).add(group.position))) assert.ok(lit.has(i));
});

test('나무의 그림자는 지도를 구운 눈에서 끝을 재고, 본 그림의 끝은 지금 눈에 둔다', () => {
  const { group, far: [mesh] } = plant(forest(.3)), eye = eyes(group), sun = new OrthographicCamera(-900, 900, 900, -900, 1, 4000), { x, z } = group.position;
  sun.position.set(300, 2000, 0).add(group.position); sun.lookAt(group.position); sun.updateMatrixWorld();
  const cast = at => { eye.look(at, 30, 0, 0, .3); runs = []; mesh.onBeforeShadow(null, mesh, eye.camera, sun); gl.drawElements(4, mesh.geometry.index.count, 5125, 0); mesh.onAfterShadow(); return String(runs); };
  const live = [cast(-480), cast(-400)];
  assert.notEqual(live[0], live[1], '기준 눈이 없으면 지금 눈을 따라 바뀐다');
  sun.userData.eye = { x: x - 480, y: 30, z, room: Infinity };
  assert.deepEqual([cast(-480), cast(-400)], [live[0], live[0]]);
  assert.equal(treeEnd.value.x, x - 400);
  assert.ok(sun.userData.eye.room >= rule.end.m * hold && sun.userData.eye.room < 200, `여유 ${sun.userData.eye.room}m`);
});

test('지도에 눈을 더하면 새로 끝 안에 든 칸의 나무만 덧붙이고, 통째로 구우면 두 눈의 나무를 모두 드리운다', () => {
  const { group, far: [mesh] } = plant(forest(.3)), sun = new OrthographicCamera(-900, 900, 900, -900, 1, 4000), { x, z } = group.position, base = Object.assign(seat(), { x: x - 480, y: 30, z });
  sun.position.set(300, 2000, 0).add(group.position); sun.lookAt(group.position); sun.updateMatrixWorld();
  sun.userData.eye = base;
  const cast = adding => { base.room = Infinity; base.adding = adding; return drawn(mesh, sun, true).trees; }, first = cast(false);
  assert.ok(base.meshes.length === 1 && base.meshes[0] === mesh, '뺀 칸이 있는 메시를 적어 둔다');
  joinEye(base, { x: x - 300, y: 30, z });
  const added = cast(true), both = cast(false), ordered = trees => [...trees].sort((a, b) => a - b);
  assert.ok(first.size > 0 && added.size > 0 && [...added].every(tree => !first.has(tree)));
  assert.deepEqual(ordered(both), ordered([...first, ...added]));
});

test('고친 몫은 그 나무의 네 꼭짓점만 올리고, 쓰러뜨린 나무는 전투를 나가도 다시 서지 않는다', () => {
  const rows = forest(.3), { group, far: [mesh], trees } = plant(rows), { lodDither, position, color, treeShape } = mesh.geometry.attributes, eye = eyes(group);
  keepOnGpuOnly(group);
  for (const attribute of [lodDither, position, color, treeShape]) attribute.onUploadCallback();
  assert.deepEqual([lodDither, position, color, treeShape].map(({ array }) => Boolean(array)), [true, false, false, false], '고치지 않는 값은 올린 뒤에 페이지에서 놓는다');
  eye.look(0, 26, 0, 0, .3);
  trees.update(eye.local, 0, new Vector3(), 0);
  lodDither.clearUpdateRanges();
  trees.fell((x, z) => Math.hypot(x, z) < 12, [0, 0, 12]);
  const down = rows.filter(row => row.felled).length, values = () => lodDither.array.filter(value => value === -3).length;
  assert.ok(down > 0);
  assert.equal(values(), down * 4);
  assert.ok(lodDither.updateRanges.length > 0 && lodDither.updateRanges.reduce((sum, { count }) => sum + count, 0) < lodDither.array.length / 10);
  trees.update(eye.local, 1);
  assert.equal(values(), down * 4);
});

test('휴대폰 전투는 화면에 드는 가까운 나무만 모형으로 담고, 모형과 그림의 몫은 늘 하나가 된다', () => {
  const rows = forest(.8), { group, trees, far, near, trunks } = plant(rows), eye = eyes(group), spot = new Vector3(), ball = new Sphere();
  const where = new Map(rows.map(row => [Math.fround(row.x) + ',' + Math.fround(row.z), row])), of = (mesh, i) => where.get(mesh.instanceMatrix.array[i * 16 + 12] + ',' + mesh.instanceMatrix.array[i * 16 + 14]);
  const planted = rows.map((_, i) => { const [x, , z] = spotOf(far[0], i); return where.get(x + ',' + z); });
  let modelled = 0, inReach = 0;
  for (let turn = 0; turn < 400; turn++) {
    const x = turn * .4 - 80, z = Math.sin(turn / 40) * 10, yaw = Math.sin(turn / 25) * 3, sight = eye.look(x, 26 + x / 20, z, yaw, .3), time = turn / 30;
    trees.update(eye.local, time, new Vector3(), time);
    const pictures = new Map(), models = new Map();
    planted.forEach((row, i) => pictures.set(row, far[0].geometry.attributes.lodDither.array[i * 4]));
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
