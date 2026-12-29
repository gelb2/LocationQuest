// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { flatWhileDrawing } from './battle/shown.js';
import { sightPool } from './battle/sight-pool.js';
import { wreckTrackView } from './battle/wreck-track-view.js';

function fixture(xs = [-4, -.8, 1.2, 4, 0]) {
  const root = new T.Group(), hull = new T.Group(), first = new T.Mesh(), last = new T.Mesh();
  const geometry = new T.BoxGeometry(.5, .2, .4), material = new T.MeshStandardMaterial();
  const shoes = new T.InstancedMesh(geometry, material, xs.length);
  const original = new T.Matrix4();
  for (const [i, x] of xs.entries()) shoes.setMatrixAt(i, original.makeTranslation(x, 0, 0));
  shoes.computeBoundingSphere();
  hull.position.set(1200, 4, 950);
  hull.add(first, shoes, last);
  root.add(hull);
  const source = shoes.instanceMatrix.array.slice(), camera = new T.OrthographicCamera(-1, 1, 1, -1, .5, 100);
  camera.position.copy(hull.position).z += 10;
  const frustum = new T.Frustum(), projection = new T.Matrix4();
  const tracks = wreckTrackView(frustum, { bounds: new T.Box3(), belt: new T.Sphere(), corner: new T.Vector3(), matrix: new T.Matrix4() });
  const drawn = flatWhileDrawing(root);
  drawn.placed = afterDraw => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    afterDraw(tracks.restore);
    tracks.trim(shoes, camera);
  };
  return { root, shoes, first, last, camera, drawn, source };
}

test('시야에 걸친 판을 지키고 본 화면 뒤 건카메라에 원래 판과 순서를 돌려준다', () => {
  const { root, shoes, first, last, drawn, source, camera } = fixture();
  const attribute = shoes.instanceMatrix, gun = sightPool(new T.Group(), shoes, 1, 1);
  drawn.begin();
  assert.deepEqual([...root.children], [first, shoes, last]);
  assert.equal(shoes.count, 3);
  assert.deepEqual(attribute.array.slice(0, 48), Float32Array.from([...source.slice(16, 48), ...source.slice(64)]));
  assert.equal(shoes.matrixWorld.elements[12], 1200);
  assert.equal(shoes.castShadow, false);
  drawn.end();
  const throughGun = gun.select(shoes);
  assert.equal(throughGun.count, 5);
  assert.equal(throughGun.instanceMatrix, attribute);
  assert.deepEqual(throughGun.instanceMatrix.array, source);
  assert.ok(throughGun.matrixWorld.equals(shoes.matrixWorld));

  camera.left = -5;
  camera.right = 5;
  camera.updateProjectionMatrix();
  drawn.begin();
  assert.equal(shoes.count, 5);
  assert.deepEqual(attribute.array, source);
  drawn.end();
});

test('전부 화면 밖인 궤도판은 그 장의 수만 0이고 그림자용 판은 유지한다', () => {
  const { shoes, drawn, source } = fixture([-4, 4]);
  drawn.begin();
  assert.equal(shoes.count, 0);
  assert.equal(shoes.visible, true);
  assert.deepEqual(shoes.instanceMatrix.array, source);
  drawn.end();
  assert.equal(shoes.count, 2);

  shoes.castShadow = true;
  drawn.begin();
  assert.equal(shoes.count, 2);
  assert.deepEqual(shoes.instanceMatrix.array, source);
  drawn.end();
});

test('그릴 목록을 준비하다 중단해도 인스턴스 수와 행렬을 되돌린다', () => {
  const { shoes, drawn, source } = fixture(), before = drawn.placed;
  drawn.placed = afterDraw => {
    before(afterDraw);
    assert.equal(shoes.count, 3);
    throw new Error('그릴 목록 중단');
  };
  assert.throws(() => drawn.begin(), /그릴 목록 중단/);
  assert.equal(drawn.drawing, false);
  assert.equal(shoes.count, 5);
  assert.deepEqual(shoes.instanceMatrix.array, source);
});
