// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { unitLayer, castLayer } from './shared/unit-layers.js';
import { unitLists } from './render/unit-draw-list.js';
import { poseTable } from './render/unit-draw-pose.js';
import { unitShape } from './battle/unit-draw-shape.js';
import { wreckHeap } from './battle/unit-draw-wrecks.js';
import { unitPieceView } from './battle/unit-piece-view.js';

// 카메라 왼쪽 평면의 법선은 (1,1,0)을 정규화한 벡터다. 긴 축은 평면에 나란하다.
function fixture() {
  const group = new T.Group(), table = poseTable(4, group.matrixWorld), root = new T.Group();
  root.position.set(1200, 0, 900);
  table.begin(root.position);
  const camera = new T.OrthographicCamera(0, 10, 10, -10, .5, 100);
  camera.position.copy(root.position).z += 10;
  camera.rotation.z = Math.PI / 4;
  camera.updateMatrixWorld();
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const index = new T.BufferAttribute(new Uint16Array(9), 1), pieceView = unitPieceView(frustum, table, index);
  pieceView.begin(camera);
  const own = item => item, lists = unitLists(group, table.anchor, own, pieceView), paint = new T.MeshStandardMaterial();
  const links = Array.from({ length: 3 }, () => {
    const geometry = new T.BufferGeometry(), bone = new T.Group();
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -.1, 0, 1, -.1, 0, 0, .1, 0], 3));
    geometry.setIndex([0, 1, 2]);
    const mesh = new T.Mesh(geometry, paint);
    bone.rotation.z = -Math.PI / 4;
    bone.scale.set(2, .5, 1);
    root.add(bone); bone.add(mesh);
    return { mesh, levels: [geometry, geometry.clone(), geometry.clone()] };
  });
  const build = unitShape({ root }, links, { dark: () => false, fused: {}, lifetime: {} });
  let next = build.next();
  while (!next.done) next = build.next();
  const { tiers, bones } = next.value;
  function pose(row, distances) {
    distances.forEach((distance, i) => {
      bones[i].visible = distance !== null;
      const k = (distance ?? 0) * Math.SQRT1_2;
      bones[i].position.set(k, k, 0);
    });
    root.updateMatrixWorld();
    table.write({ root, bones, row, copy: { blend: .4 } });
  }
  return { lists, tiers, pieceView, index, table, group, paint, own, pose, bones, frustum };
}

const bounds = [1196, -4, 896, 1204, 4, 904];
test('기울인 경계를 모든 행에서 확인하고 걸친 부품과 그림자와 원본 색인을 유지한다', () => {
  const { lists, tiers: [near], index, paint, pose, bones, frustum } = fixture();
  const main = lists.make(2), shade = lists.make(2);
  lists.put(main, near.geometry, 0, 9, paint, 'Wrecks close', true, unitLayer, near.pieces);
  lists.put(shade, near.geometry, 0, 9, new T.MeshDepthMaterial(), 'Wreck shadows', false, castLayer);
  const frame = () => {
    for (const list of [main, shade]) {
      lists.empty(list);
      for (const row of [0, 1]) lists.enter(list, row, 0, bounds);
      lists.settle(list);
    }
    assert.deepEqual(shade.meshes[0].geometry.drawRange, { start: 0, count: 9 });
    assert.equal(main.meshes[0].geometry.instanceCount, 2);
    return main.meshes[0].geometry.drawRange;
  };
  pose(0, [-.3, 1, -.3]); pose(1, [-.3, 1, -.3]);
  const oldBox = new T.Box3(new T.Vector3(-1, -.1, 0), new T.Vector3(1, .1, 0)).applyMatrix4(bones[0].matrixWorld);
  assert.ok(frustum.intersectsBox(oldBox), '세계 축에 맞춘 상자는 화면에 걸친다');
  assert.deepEqual(frame(), { start: 3, count: 3 });
  // 짧은 축의 반 길이는 .05m다. -.09m는 여유 .05m 안이고, -.04m는 실제로 걸친다.
  pose(1, [-.09, 1, -.04]);
  assert.deepEqual(frame(), { start: 0, count: 9 });
  assert.equal(index.version, 0);
  assert.deepEqual([...near.geometry.index.array], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test('기종을 합친 행마다 양끝만 자른다. 빈 행, 점묘 두 방향, 변형 재질과 재진입을 지킨다', () => {
  const { lists, tiers, pieceView, table, group, paint, own, pose } = fixture(), rows = [];
  const heap = wreckHeap({ most: 8, stand: lists.stand, own, anchor: table.anchor, pieceView,
    paint: (_, texture, fade) => { rows[fade] = texture; return paint; } });
  const pair = [paint, paint], unchanged = heap.hold(tiers[1].raw, pair, false), clipped = heap.hold(tiers[2].raw, pair, true);
  heap.join();
  const mesh = group.children.find(child => child.name === 'Wrecks together fade');
  const order = mesh.geometry.index.array.slice();
  assert.ok(order instanceof Uint32Array);
  pose(0, [-.3, 1, -.3]); pose(1, [-.3, -.3, -.3]); pose(2, [1, -.3, 1]); pose(3, [null, 1, -.09]);
  function frame() {
    heap.begin();
    for (let row = 0; row < 4; row++) heap.enter(clipped, 1, row, row % 2 ? -1 : 1, bounds);
    heap.enter(unchanged, 1, 0, -1, bounds);
    heap.end();
    assert.equal(group.children.filter(child => child.visible).length, 1);
    assert.equal(mesh._multiDrawCount, 5);
    assert.deepEqual([...rows[1].image.data.slice(0, 10)], [0, 1, 1, -1, 2, 1, 3, -1, 0, -1]);
    assert.deepEqual(mesh.geometry.index.array, order);
  }
  frame();
  // 두 번째 도형은 첫 아홉 색인 뒤에 있다. 시작은 바이트, 길이는 색인 개수다.
  assert.deepEqual([...mesh._multiDrawStarts.slice(0, 5)], [48, 36, 36, 48, 0]);
  assert.deepEqual([...mesh._multiDrawCounts.slice(0, 5)], [3, 0, 9, 6, 9]);
  // 모든 행의 길이가 0이면 호출하지 않는다. 다음 장에서 앞의 빈 행 뒤에 보이는 행이 오면 번호를 보존한다.
  heap.begin();
  heap.enter(clipped, 1, 1, -1, bounds);
  heap.enter(clipped, 1, 1, 1, bounds);
  heap.end();
  assert.equal(mesh.visible, false);
  assert.equal(mesh._multiDrawCount, 0);
  heap.begin();
  heap.enter(clipped, 1, 1, -1, bounds);
  heap.enter(clipped, 1, 0, 1, bounds);
  heap.enter(clipped, 1, 1, -1, bounds);
  heap.end();
  assert.equal(mesh.visible, true);
  assert.equal(mesh._multiDrawCount, 2);
  assert.deepEqual([...mesh._multiDrawCounts.slice(0, 2)], [0, 3]);
  assert.deepEqual([...rows[1].image.data.slice(0, 4)], [1, -1, 0, 1]);
  frame();
  const version = rows[1].version;
  for (let row = 0; row < 4; row++) pose(row, [1, 1, 1]);
  frame();
  assert.deepEqual([...mesh._multiDrawStarts.slice(0, 5)], [36, 36, 36, 36, 0]);
  assert.deepEqual([...mesh._multiDrawCounts.slice(0, 5)], [9, 9, 9, 9, 9]);
  assert.equal(rows[1].version, version, '같은 행 표는 다시 올리지 않는다');
});
