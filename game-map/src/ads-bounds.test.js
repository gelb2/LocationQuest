// 정본: [지상 광고판 모형](../../SKY-ADS-CANON.md#지상-광고판-모형)
// 광고 묶음의 싸는 구가 담은 것을 모두 덮어, 화면 밖 컬링을 켜 두어도 화면에 든 광고가 빠지지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { prepareGroundAds } from './ads/ground.js';
import { adStages } from './ads/board-view.js';
import { movingAds } from './ads/trucks.js';
import { truckName } from './world-real/traffic.js';

const view = new THREE.Matrix4(), corner = new THREE.Vector3();
/** 담은 판의 꼭짓점이 모두 묶음의 구 안에 든다. */
function covered(mesh, slack = 1e-3) {
  const { position } = mesh.geometry.attributes, { center, radius } = mesh.boundingSphere;
  for (let i = 0; i < mesh.count; i++) for (let k = 0; k < position.count; k++) {
    mesh.getMatrixAt(i, view);
    if (corner.fromBufferAttribute(position, k).applyMatrix4(view).distanceTo(center) > radius + slack) return false;
  }
  return true;
}
const inView = (mesh, camera) => mesh.intersectsFrustum(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)));
function looking(z, ahead) {
  const camera = new THREE.PerspectiveCamera(44, 1440 / 663, .5, 9500);
  camera.position.set(0, 8, z); camera.lookAt(0, 8, z + ahead); camera.updateMatrixWorld();
  return camera;
}

test('지상 광고판: 묶음의 구가 천의 솟음, 풍선의 기울기, 떨어지는 판까지 덮고, 모두 등 뒤면 그리지 않는다', async t => {
  const kinds = ['wall-screen', 'plaza-cloth', 'balloon'], row = (kind, x, y, z, w, h, bed = []) => [kind, 0, 0, x, y, z, 0, 0, w, h, kind, x, z + 20, null, null, 0, ...bed];
  const file = { tables: { kind: kinds, basis: ['rule'], source: ['시험'], building: ['가', '나', '다'] }, tiles: { '0_0': [row(0, 0, 30, -60, 12, 6.75), row(1, 20, .1, -40, 16, 8, [0, 0, 0, 0, 3, 0, 0, 0, 0]), row(2, -20, 60, -70, 12, 5)] } };
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(file)));
  const scene = new THREE.Scene(), world = { frame: { middle: () => [0, 0] }, subjectsAt: () => ({ offset: [0, 0], subjects: [] }) };
  const ads = await prepareGroundAds({ renderer: {}, scene, base: 'http://page.invalid/', world, sheets: null, id: { measure: async () => [] }, log: { entries: [] } });
  const meshes = scene.getObjectByName('Ground ads').children, named = name => meshes.find(mesh => mesh.name === 'Ground ad ' + name);
  assert.ok(meshes.every(mesh => mesh.frustumCulled));
  const front = looking(0, -10), behind = looking(-400, -10);
  ads.update(1000, front);
  const held = meshes.filter(mesh => mesh.count);
  assert.deepEqual(held.map(({ name }) => name).sort(), ['Ground ad balloon', 'Ground ad cloths', 'Ground ad panels', 'Ground ad wall-screen']);
  assert.ok(held.every(mesh => covered(mesh) && inView(mesh, front) && !inView(mesh, behind)));
  // 셰이더가 가운데를 3m 솟게 한 천도 구 안이다.
  assert.ok(named('cloths').boundingSphere.containsPoint(corner.set(20, 3.1, -40)));
  // 바람에 한참 기운 풍선.
  for (let now = 1100; now < 40000; now += 100) { ads.update(now, front); assert.ok(covered(named('balloon')) && covered(named('cloths')), String(now)); }
  // 부서져 떨어지는 판은 담을 때의 자리에서 땅까지 내려간다.
  assert.equal(ads.field.damage(0, 1e4, () => 0), true);
  let lowest = Infinity;
  for (let now = 40100, k = 0; k < 90 && ads.field.active.length; k++, now += 16) {
    ads.field.step(1 / 60, 0, 0); ads.update(now, front);
    if (!ads.field.active.length) break;
    named('panels').getMatrixAt(0, view); lowest = Math.min(lowest, view.elements[13]);
    assert.ok(covered(named('panels')) && covered(named('wall-screen')), String(k));
  }
  assert.ok(lowest < 25, String(lowest));
  ads.dispose();
});

test('달리는 광고: 묶음의 구가 옮겨 다니는 차를 따라가고, 모두 등 뒤면 그리지 않는다', () => {
  const scene = new THREE.Scene(), map = new THREE.Group(), tile = new THREE.Group(), traffic = new THREE.Group(), paint = new THREE.MeshBasicMaterial(), cars = new THREE.InstancedMesh(new THREE.BoxGeometry(), paint, 6);
  scene.add(map.add(tile.add(traffic.add(cars)))); traffic.userData.moving = true; cars.name = truckName; Object.assign(cars.userData, { tile: [0, 0], places: cars.instanceMatrix.array, ads: adStages(6) }); scene.updateMatrixWorld();
  const riders = movingAds({ scene, material: paint, body: paint, lamps: { truck: 0, bus: 1 } }), park = z => { for (let i = 0; i < 6; i++) cars.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i).setPosition(i * 8, 1, z)); };
  assert.ok(riders.group.children.every(mesh => mesh.frustumCulled));
  const camera = looking(0, -10);
  let seconds = 0;
  for (const [z, seen] of [[-60, true], [80, false], [-90, true]]) {
    park(z); riders.look(); riders.update(camera, seconds += 1);
    for (const mesh of riders.group.children) assert.deepEqual([mesh.count, covered(mesh), inView(mesh, camera)], [2, true, seen], mesh.name + z);
  }
  riders.dispose();
});
