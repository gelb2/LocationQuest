// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 풀을 16m 칸마다 심고, 카메라가 볼 수 있는 칸의 포기만 채우는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { drawRules } from './shared/draw-rules.js';
import { grassReach, makeGroundCover, groundCoverSteps } from './world-real/ground-cover.js';
import { drain } from './world-real/steps.js';

const { grass } = drawRules(), [plainFrom] = grass.lod.m;
const square = (x0, z0, x1, z1) => ({ ring: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], holes: [] });
const field = (green, roads = []) => ({ surface: { green, water: [] }, mobility: { roads, bikePaths: [], bridges: [] }, structures: { buildings: [] }, elevation: {} });
const wide = field([square(-200, -200, 200, 200)]), flat = () => 0;
/** `yaw` 0 은 북쪽(-z)을 본다. */
function eye([x, y, z], yaw = 0, pitch = -.2) {
  const camera = new THREE.PerspectiveCamera(44, 2, .5, 9000);
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  return camera;
}
/** 그리는 포기의 자리. */
const spots = mesh => mesh.visible ? Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15)) : [];

test('가까운 포기는 자세한 잎으로, LOD 거리 밖은 잎이 적은 포기로, 끝 밖은 그리지 않는다', () => {
  const cover = makeGroundCover(wide, flat), camera = eye([3, 2, 5]), [close, plain] = cover.meshes;
  cover.update(camera);
  const away = at => Math.hypot(at[0] - 3, at[1] - 2, at[2] - 5);
  assert.ok(close.count > 300, `${close.count}포기`);
  assert.ok(plain.count > 20, `${plain.count}포기`);
  for (const at of spots(close)) assert.ok(away(at) < plainFrom + .01);
  for (const at of spots(plain)) assert.ok(away(at) >= plainFrom - .01 && away(at) < grass.end.m);
  assert.ok(plain.geometry.attributes.position.count * 3 < close.geometry.attributes.position.count);
});

test('화면 밖의 포기는 보내지 않고, 경계 구는 채운 포기를 담는다', () => {
  const cover = makeGroundCover(wide, flat), camera = eye([0, 2, 0]);
  cover.update(camera);
  for (const mesh of cover.meshes) {
    assert.equal(mesh.frustumCulled, true);
    for (const [x, , z] of spots(mesh)) {
      // 다시 고르기 전까지 도는 8°와 움직이는 5m만큼만 넓다.
      assert.ok(z < 8, `뒤쪽의 포기 ${x}, ${z}`);
      assert.ok(mesh.boundingSphere.containsPoint(new THREE.Vector3(x, 0, z)));
    }
  }
  assert.ok(cover.meshes[0].boundingSphere.radius < plainFrom + 6);
});

test('돌거나 5m 옮기면 다시 고르고, 그 사이에는 버퍼를 건드리지 않는다', () => {
  const cover = makeGroundCover(wide, flat), [close] = cover.meshes, camera = eye([0, 2, 0]);
  cover.update(camera);
  const before = close.instanceMatrix.version;
  camera.position.x = 4;
  cover.update(camera);
  assert.equal(close.instanceMatrix.version, before);
  cover.update(eye([4, 2, 0], Math.PI));
  assert.ok(close.instanceMatrix.version > before);
  assert.ok(spots(close).every(([, , z]) => z > -8));
});

test('같은 자리에는 언제 와도 같은 포기가 선다', () => {
  const cover = makeGroundCover(wide, flat), other = makeGroundCover(wide, flat), sorted = ({ meshes: [close] }) => spots(close).map(String).sort();
  cover.update(eye([0, 2, 0]));
  cover.update(eye([60, 2, 60]));
  cover.update(eye([0, 2, 0]));
  other.update(eye([0, 2, 0]));
  assert.deepEqual(sorted(cover), sorted(other));
});

test('높이 뜬 눈, 위에서 보는 눈, 길 위에는 풀이 없다', () => {
  const road = square(-6, -200, 6, 200), cover = makeGroundCover(field([square(-200, -200, 200, 200)], [road]), flat), shown = () => cover.meshes.reduce((sum, mesh) => sum + (mesh.visible ? mesh.count : 0), 0);
  cover.update(eye([0, 2, 0]));
  assert.ok(shown() > 100);
  for (const mesh of cover.meshes) assert.ok(spots(mesh).every(([x]) => Math.abs(x) > 6));
  cover.update(eye([0, grassReach + 5, 0], 0, -1.5));
  assert.equal(shown(), 0);
  cover.update(eye([0, 2, 0]));
  assert.ok(shown() > 100);
  const high = eye([0, 2, 0]);
  high.userData.mapHigh = true;
  cover.update(high);
  assert.equal(shown(), 0);
  cover.update(new THREE.OrthographicCamera());
  assert.equal(shown(), 0);
});

test('전투에서는 나눠 심고, 다 심으면 한 번에 심은 것과 같다', () => {
  const whole = makeGroundCover(wide, flat), parts = drain(groundCoverSteps(wide, flat, [], .05)), camera = eye([0, 2, 0]);
  whole.update(camera);
  parts.update(camera);
  assert.ok(parts.meshes[0].count < whole.meshes[0].count, '첫 장에 다 심었다');
  for (let i = 0; i < 20000 && parts.meshes[0].count < whole.meshes[0].count; i++) parts.update(camera);
  for (let i = 0; i < 2000; i++) parts.update(camera);
  assert.deepEqual(parts.meshes.map(mesh => spots(mesh).map(String).sort()), whole.meshes.map(mesh => spots(mesh).map(String).sort()));
});

test('조각의 자리를 더한 지도 좌표로 화면에 드는지 견준다', () => {
  const near = makeGroundCover(wide, flat), far = makeGroundCover(wide, flat), shown = ({ meshes }) => meshes.map(mesh => mesh.count);
  near.update(eye([10, 2, 20]));
  far.update(eye([1610, 2, -780]), [1600, -800]);
  assert.deepEqual(shown(far), shown(near));
});

test('바로 아래를 보아도 자리가 모자라지 않는다', () => {
  const cover = makeGroundCover(wide, flat), camera = new THREE.PerspectiveCamera(170, 2, .1, 900);
  camera.position.set(0, 1, 0);
  camera.lookAt(0, 0, 0.001);
  camera.updateMatrixWorld();
  cover.update(camera);
  for (const mesh of cover.meshes) assert.ok(mesh.count < mesh.instanceMatrix.count, `${mesh.name} ${mesh.count}`);
});
