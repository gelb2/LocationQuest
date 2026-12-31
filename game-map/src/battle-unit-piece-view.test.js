// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { unitLayer } from './shared/unit-layers.js';
import { unitLists } from './render/unit-draw-list.js';
import { poseTable } from './render/unit-draw-pose.js';
import { pieceLayout, unitPieceView } from './battle/unit-piece-view.js';

function fixture(capacity = 18) {
  const anchor = new T.Vector3(1200, 0, 900), camera = new T.OrthographicCamera(-1, 1, 1, -1, .5, 100);
  camera.position.copy(anchor).z += 10;
  camera.updateMatrixWorld();
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const group = new T.Group(), table = poseTable(2, group.matrixWorld);
  table.begin(anchor);
  const scratch = new T.BufferAttribute(new Uint16Array(capacity), 1);
  const view = unitPieceView(frustum, table, scratch), lists = unitLists(group, table.anchor, item => item, view);
  const data = new Float32Array([-.2, -.2, 0, .2, -.2, 0, 0, .2, 0,
    -.2, -.2, -.1, .2, -.2, -.1, 0, .2, -.1, -.2, -.2, -.2, .2, -.2, -.2, 0, .2, -.2]);
  const full = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(data, 3));
  full.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const parts = [];
  for (let bone = 0; bone < 3; bone++) {
    const geometry = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(data.subarray(bone * 9, bone * 9 + 9), 3));
    geometry.computeBoundingBox();
    parts.push({ geometry, bone, start: bone * 3, count: 3 });
  }
  const layout = pieceLayout(parts, full.index), paint = new T.MeshStandardMaterial();
  const near = lists.make(2), fade = lists.make(2), shadow = lists.make(2);
  lists.put(near, full, 0, 9, paint, 'Wrecks close', true, unitLayer, layout);
  lists.put(fade, full, 0, 9, paint, 'Wrecks close fade', true, unitLayer, layout);
  lists.put(shadow, full, 0, 9, new T.MeshDepthMaterial(), 'Wreck shadows', false, 8);
  const world = [1195, -1, 899, 1205, 1, 901];
  function poses(row, xs) {
    const root = new T.Group(), bones = xs.map(x => {
      const bone = new T.Group();
      bone.position.x = x;
      root.add(bone);
      return bone;
    });
    root.position.copy(anchor);
    root.updateMatrixWorld();
    table.write({ root, bones, row, copy: { blend: .5 } });
  }
  function frame(rows, far = []) {
    view.begin(camera);
    for (const [list, picks] of [[near, rows], [fade, far], [shadow, rows]]) {
      lists.empty(list);
      for (const row of picks) lists.enter(list, row, list === fade ? -1 : 0, world);
      lists.settle(list);
    }
    view.send();
  }
  return { full, scratch, near, fade, shadow, poses, frame };
}

const range = list => list.meshes[0].geometry.drawRange;
const indices = list => {
  const mesh = list.meshes[0], { start, count } = mesh.geometry.drawRange;
  return [...mesh.geometry.index.array.subarray(start, start + count)];
};

test('같은 호출의 모두가 화면 밖인 가운데 부품만 빼고 색인과 인스턴스의 순서를 지킨다', () => {
  const { full, scratch, near, fade, shadow, poses, frame } = fixture(), mesh = near.meshes[0];
  poses(0, [0, 4, 0]); poses(1, [.3, -4, 0]);
  frame([1, 0], [0]);
  assert.equal(near.meshes[0], mesh);
  assert.equal(mesh.geometry.index, scratch);
  assert.equal(mesh.geometry.instanceCount, 2);
  assert.deepEqual([...near.place.array], [1, 0, 0, 0]);
  assert.deepEqual(indices(near), [0, 1, 2, 6, 7, 8]);
  assert.deepEqual(indices(fade), [0, 1, 2, 6, 7, 8]);
  assert.deepEqual([...fade.place.array].slice(0, 2), [0, -1]);
  assert.deepEqual(range(fade), { start: 6, count: 6 });
  assert.deepEqual(indices(shadow), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(full.drawRange, { start: 0, count: Infinity });
  assert.equal(full.index.getX(3), 3);
  assert.ok(scratch.version > 0);
  const version = scratch.version;
  frame([0, 1], [1]);
  assert.equal(scratch.version, version, '같은 색인 구간은 다시 올리지 않는다');

  // 다른 사본의 같은 부품이 경계에 걸치면 그 부품은 호출 전체에 남긴다.
  poses(1, [0, 1.15, 0]);
  frame([0, 1], [1]);
  assert.equal(mesh.geometry.index, full.index);
  assert.deepEqual(indices(near), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(mesh.geometry.instanceCount, 2);
  frame([]);
  assert.equal(mesh.visible, false);
  poses(1, [0, 0, 0]);
  frame([1]);
  assert.equal(mesh.visible, true);
  assert.deepEqual(indices(near), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test('공용 색인 공간이 부족한 장에는 원래 색인을 쓰고 앞뒤 구간만 줄인다', () => {
  const { full, scratch, near, poses, frame } = fixture(3), mesh = near.meshes[0];
  poses(0, [0, 4, 0]);
  frame([0]);
  assert.equal(mesh.geometry.index, full.index);
  assert.deepEqual(range(near), { start: 0, count: 9 });
  assert.equal(scratch.version, 0);
  poses(0, [4, 0, -4]);
  frame([0]);
  assert.deepEqual(range(near), { start: 3, count: 3 });
  assert.deepEqual(indices(near), [3, 4, 5]);
  poses(0, [4, 4, 4]);
  frame([0]);
  assert.equal(mesh.visible, false);
  assert.deepEqual(range(near), { start: 0, count: 0 });
  poses(0, [0, 0, 0]);
  frame([0]);
  assert.equal(mesh.visible, true);
  assert.deepEqual(range(near), { start: 0, count: 9 });
  assert.deepEqual(full.drawRange, { start: 0, count: Infinity });
});
