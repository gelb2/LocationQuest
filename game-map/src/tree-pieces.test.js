// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 남은 64m 칸의 나무를 본 화면에서 하나씩 고르는 일(world-real/tree-patches.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BoxGeometry, Frustum, Group, Matrix4, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, Texture } from 'three';

globalThis.matchMedia = () => ({ matches: true });
const { makeTrees } = await import('./world-real/vegetation.js');
const { pieceRules, treeEnd } = await import('./world-real/tree-patches.js');
const { spanSender } = await import('./world-real/part-spans.js');
const { drawBuildingCover } = await import('./shared/building-cover.js');

const east = 640, middle = east + 32;
const tree = (x, z) => ({ x, y: 0, z, spread: 2, height: 8, turn: 0, variant: 0, tint: '#ffffff' });
/** 한 칸에 선 나무 스물네 그루. 줄마다 왼쪽 셋과 오른쪽 셋이다. */
const oneCell = () => [-8, -24, -40, -56].flatMap(z => [4, 12, 20, 44, 52, 60].map(x => tree(x, z)));

/** 나무를 심고 게임의 보내는 함수를 붙인다. `multi` 가 거짓이면 여러 구간을 한 명령으로 보내지 못하는 기기다. */
function plant(t, rows, multi = true) {
  const box = new BoxGeometry(), material = new MeshStandardMaterial(), kinds = Array.from({ length: 6 }), group = new Group(), runs = [];
  const kit = { models: kinds.map(() => ({ wood: box.clone(), leaves: box.clone() })), barks: kinds.map(() => material.clone()), leaves: kinds.map(() => material.clone()), target: new Texture(), weather: { points: new Group(), update() {} }, weatherAt: -1 };
  group.position.x = east;
  makeTrees(group, { shadowMap: {} }, rows, kit);
  group.updateMatrixWorld();
  const many = { multiDrawElementsWEBGL(mode, counts, at, type, starts, from, drawn) { for (let i = 0; i < drawn; i++) runs.push([starts[from + i], counts[at + i]]); } };
  const gl = { getExtension: () => multi ? many : null, drawElements(mode, count, type, offset) { runs.push([offset, count]); }, drawArrays() {} };
  const sender = spanSender({ getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 663 }), properties: { get: () => ({}) }, renderBufferDirect() {} });
  sender.attach(group);
  const mesh = group.getObjectByName('Distant trees'), { array } = mesh.geometry.index, spots = mesh.geometry.attributes.position.array.slice();
  t.after(() => sender.close());
  /** 보낸 나무의 `x z` 와 구간의 수. 보낸 색인은 원래 차례 그대로여야 한다. */
  function drawn(camera, shadow = false) {
    runs.length = 0;
    if (shadow) mesh.onBeforeShadow(null, mesh, null, camera); else mesh.onBeforeRender(null, null, camera);
    gl.drawElements(4, mesh.geometry.index.count, 5125, 0);
    if (shadow) mesh.onAfterShadow(); else mesh.onAfterRender();
    const trees = [];
    let end = 0;
    for (const [offset, count] of runs) {
      const start = offset / array.BYTES_PER_ELEMENT;
      assert.ok(start >= end && start % 6 === 0 && count > 0 && count % 6 === 0, '원래 색인의 차례');
      end = start + count;
      for (let at = start; at < end; at += 6) { const i = array[at] / 4 * 12; trees.push(spots[i] + ' ' + spots[i + 2]); }
    }
    return { trees: trees.sort(), runs: runs.length };
  }
  return { mesh, drawn, spans: mesh.geometry.userData.spans };
}
const names = rows => rows.map(({ x, z }) => Math.fround(x) + ' ' + Math.fround(z)).sort();
function eye(x = middle, y = 10, z = 100) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .8, 4000);
  camera.rotation.order = 'YXZ'; camera.position.set(x, y, z); camera.updateMatrixWorld();
  return camera;
}
function sunlight() {
  const sun = new OrthographicCamera(-900, 900, 900, -900, 1, 4000);
  sun.position.set(middle + 300, 2000, 0); sun.lookAt(middle, 0, 0); sun.updateMatrixWorld();
  return sun;
}
/** 화면의 왼쪽 절반을 가리는 벽. */
const wall = Float64Array.of(0, east - 300, 20, middle, 20, -50, 90);
const hide = (t, camera) => { drawBuildingCover(camera, wall, wall.length); t.after(() => drawBuildingCover(camera, wall, 0)); };

test('한 칸의 나무 가운데 건물 뒤의 것만 빼고, 건물이 없어지면 바로 모두 보내고, 다시 서면 다시 뺀다', t => {
  const rows = oneCell(), at = plant(t, rows), camera = eye(), right = names(rows.filter(({ x }) => x > 32));
  assert.deepEqual(at.drawn(camera), { trees: names(rows), runs: 1 });
  hide(t, camera);
  assert.deepEqual(at.drawn(camera), { trees: right, runs: 4 });
  drawBuildingCover(camera, wall, 0);
  assert.deepEqual(at.drawn(camera), { trees: names(rows), runs: 1 });
  drawBuildingCover(camera, wall, wall.length);
  assert.deepEqual(at.drawn(camera), { trees: right, runs: 4 });
});

test('본 화면에서 나무를 뺀 바로 뒤에도 그림자, 거울, 준비 카메라, 직교 카메라는 칸을 통째로 고른다', t => {
  const rows = oneCell(), at = plant(t, rows), camera = eye(), { spans } = at, { start, boxes, sizes, asleep } = spans;
  hide(t, camera);
  const whole = () => { assert.ok(spans.start === start && spans.boxes === boxes && spans.sizes === sizes && spans.asleep === asleep); assert.deepEqual([spans.count, sizes[0], asleep[0]], [1, rows.length * 6, 0]); };
  const twin = userData => Object.assign(eye(), { userData });
  for (const other of [twin({ mirror: true }), twin({ flightPreparation: true }), sunlight()]) {
    assert.equal(at.drawn(camera).trees.length, 12);
    whole();
    spans.pick(camera);
    assert.notEqual(spans.start, start);
    spans.pick(other);
    whole();
  }
  spans.pick(camera);
  assert.deepEqual(at.drawn(sunlight(), true), { trees: names(rows), runs: 1 }, '가린 나무의 그림자');
  assert.equal(at.drawn(camera).trees.length, 12);
});

test('칸이 끝에 걸치면 끝 밖의 나무만 뺀다', t => {
  const rows = oneCell(), at = plant(t, rows), camera = eye(middle, 10, 520), sent = at.drawn(camera);
  assert.equal(treeEnd.value.w, 560);
  assert.deepEqual(sent, { trees: names(rows.filter(({ z }) => z > -50)), runs: 1 });
});

test('눈을 옮기고 그림자를 섞어 그려도, 상자가 화면과 끝에 드는 나무를 하나도 빠뜨리거나 더하지 않는다', t => {
  const rows = oneCell(), at = plant(t, rows), sun = sunlight(), camera = eye(), box = new Box3();
  let seed = 7, partly = 0;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let turn = 0; turn < 300; turn++) {
    camera.position.set(middle + next() * 160 - 80, 2 + next() * 60, next() * 160 - 110);
    camera.rotation.set(-next() * .6, next() * 6.28, 0); camera.updateMatrixWorld();
    const sight = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = rows.filter(({ x, z }) => { box.min.set(east + x - 2.4, 0, z - 2.4); box.max.set(east + x + 2.4, 8.48, z + 2.4); return sight.intersectsBox(box); });
    assert.deepEqual(at.drawn(camera).trees, names(seen), `${turn}번째 눈`);
    if (seen.length && seen.length < rows.length) partly++;
    if (turn % 3 === 0) assert.equal(at.drawn(sun, true).trees.length, rows.length);
  }
  assert.ok(partly > 40, `칸의 일부만 드는 눈 ${partly}번`);
});

test('구간이 너무 잘게 나뉘는 칸은 통째로 보내고, 메시 하나의 구간은 상한을 넘지 않는다', t => {
  // 가린 나무와 보이는 나무가 번갈아 선 칸.
  const mixed = (cells, each) => Array.from({ length: cells }, (_, cell) => Array.from({ length: each }, (_, i) => tree(i % 2 ? 60 : 4, -cell * 64 - 4 - i * 56 / each))).flat(), camera = eye();
  hide(t, camera);
  const fine = mixed(1, 40), one = plant(t, fine);
  assert.deepEqual(one.drawn(camera), { trees: names(fine), runs: 1 });
  const rows = mixed(7, 20), many = plant(t, rows), sent = many.drawn(camera), kept = new Set(sent.trees);
  assert.ok(sent.runs > 20 && sent.runs <= pieceRules.most, `구간 ${sent.runs}개`);
  assert.ok(sent.trees.length < rows.length);
  for (const name of names(rows.filter(({ x }) => x > 32))) assert.ok(kept.has(name), '보이는 나무가 빠졌다');
  assert.ok(many.spans.start.length >= many.spans.count + pieceRules.most, '보낼 자리는 붙일 때 이 길이로 잡는다');
});

test('여러 구간을 한 명령으로 보내지 못하는 기기에서는 칸을 나누지 않는다', t => {
  const rows = oneCell(), at = plant(t, rows, false), camera = eye();
  hide(t, camera);
  assert.deepEqual(at.drawn(camera), { trees: names(rows), runs: 1 });
});

test('그리는 동안 배열을 새로 잡지 않는다', t => {
  const at = plant(t, oneCell()), camera = eye(), { spans } = at, seen = [];
  hide(t, camera);
  for (let i = 0; i < 3; i++) { spans.pick(camera); seen.push(spans.start, spans.boxes, spans.sizes, spans.asleep); }
  assert.equal(new Set(seen).size, 4);
});
