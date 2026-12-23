// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera } from 'three';
import { unitShades } from './battle/unit-shades.js';

function stage(options) {
  const scene = new Group(), unit = new Group(), turret = new Group(), camera = new OrthographicCamera(-50, 50, 50, -50, .1, 200);
  const shade = geometry => { const mesh = new Mesh(geometry, new MeshBasicMaterial()); mesh.userData.shadowOnly = true; return mesh; };
  const hull = shade(new BoxGeometry(4, 1, 6)), gun = shade(new BoxGeometry(1, 1, 5));
  camera.position.z = 100;
  camera.updateMatrixWorld();
  unit.add(hull, turret, new Mesh()); turret.add(gun); scene.add(unit);
  const shades = unitShades(scene, { slots: 8, kinds: 8, vertices: 100, indices: 200, ...options });
  return { scene, unit, turret, hull, gun, camera, shades, frame: () => { scene.updateMatrixWorld(); return shades.sync(camera); } };
}

test('덩어리마다 제 행렬로 한 묶음에 그리고, 숨거나 떼어 낸 것은 뺀다', () => {
  const { scene, unit, turret, hull, gun, shades, frame } = stage(), at = new Matrix4();
  assert.deepEqual(shades.enroll(unit), [hull, gun]);
  assert.equal(hull.layers.mask, 0);
  assert.equal(frame(), 0, '도형을 다 넣기 전에는 그리지 않는다');
  shades.seal();
  turret.rotation.y = 1; unit.position.x = 7;
  assert.equal(frame(), 2);
  assert.deepEqual([0, 1].map(i => shades.mesh.getVisibleAt(i)), [true, true]);
  shades.mesh.getMatrixAt(1, at);
  assert.ok(at.elements.every((value, i) => Math.abs(value - gun.matrixWorld.elements[i]) < 1e-6));
  turret.visible = false;
  assert.equal(frame(), 1);
  assert.equal(shades.mesh.getVisibleAt(1), false);
  turret.visible = true; scene.attach(turret);
  assert.equal(frame(), 2);
  unit.removeFromParent();
  assert.equal(frame(), 1);
  shades.mesh.getMatrixAt(0, at);
  assert.ok(at.elements.every((value, i) => Math.abs(value - gun.matrixWorld.elements[i]) < 1e-6));
  // 그래픽에 올린 뒤에는 페이지에 사본이 남지 않고, 그 뒤에도 자리만 바꿔 그린다.
  const { attributes: { position }, index } = shades.mesh.geometry;
  position.onUploadCallback(); index.onUploadCallback();
  assert.deepEqual([position.array.length, index.array.length, index.array.BYTES_PER_ELEMENT], [0, 0, 4]);
  scene.add(unit);
  assert.equal(frame(), 2);
  unit.removeFromParent();
  turret.position.x = 500;
  assert.equal(frame(), 0);
  shades.dispose();
});

test('같은 도형은 한 번만 넣고, 자리가 모자란 도형은 원래 층에 남긴다', () => {
  const { unit, hull, gun, shades } = stage({ vertices: 30 });
  const layers = gun.layers.mask, twin = hull.clone();
  unit.add(twin);
  assert.deepEqual(shades.enroll(unit), [hull, twin]);
  assert.equal(gun.layers.mask, layers);
  assert.deepEqual(shades.counts(), { kinds: 2, parts: 2, shown: 0, left: 1, vertices: 24, indices: 36 });
  shades.dispose();
});
