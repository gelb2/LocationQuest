// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 하늘 광고의 비행선과 비행기가 화소마다 정해진 모습 하나로 보이는지, 화면 안에서 사라지지 않는지, 광고 판이 그림판에 묻히지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { coarser } from './ads/coarse.js';
import { readSkyModels, skyShapes } from './ads/models.js';
import { pawneeBody, pawneePropeller } from './ads/pawnee.js';
import { skyStages } from './ads/sky-stages.js';
import { cardRenderer } from './cards.fixture.mjs';
import { drawBuildingCover } from './shared/building-cover.js';
import { drawRules, pixelScale, pixelsAt } from './shared/draw-rules.js';
import { openStages } from './world-real/stage-pick.js';

const { airship } = drawRules(), height = 1080, bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
const { models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const triangles = geometry => (geometry.index ?? geometry.attributes.position).count / 3;

async function hangar() {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ vertexColors: true }), stages = skyStages({ renderer: cardRenderer(), world: { film: { picture: { height } } }, group, material });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(39, 15), new THREE.MeshBasicMaterial());
  panel.position.set(12.35, 0, -12); panel.rotation.y = Math.PI / 2;
  const crafts = { airship: stages.craft('L 30', skyShapes(THREE, models.airship)), transport: stages.craft('C-130J', skyShapes(THREE, models.transport)), duster: stages.craft('농업기', [pawneeBody(), pawneeBody(true)], { kind: 'duster', blades: [[pawneePropeller()]] }) };
  stages.panel(crafts.airship, panel);
  for (const made of Object.values(crafts)) { group.add(made.body); stages.guard(made); await stages.shoot(made); }
  await stages.done();
  return { group, stages, crafts, panel };
}
function eyeAt(metres, up = .3) {
  const camera = new THREE.PerspectiveCamera(44, 1920 / height, .8, 9500);
  camera.position.set(metres * .8, -metres * up, metres * .5);
  camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  openStages(camera, height, {});
  return camera;
}
const seen = (group, camera) => {
  group.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), found = [];
  group.traverseVisible(object => { if (object.isMesh && object.frustumCulled && object.intersectsFrustum(frustum)) found.push(object); });
  return found;
};

test('기체는 멀어질수록 삼각형이 줄고, 끝까지 모습 하나로 이어진다', async () => {
  const { group, stages, crafts } = await hangar();
  for (const [name, made] of Object.entries(crafts)) {
    assert.notEqual(made.piece, undefined, `${name}: 그림판을 찍지 못했다`);
    const sizes = made.forms.map(({ geometry }) => triangles(geometry));
    assert.ok(sizes[1] < sizes[0] * .95 && sizes[2] < sizes[1] * .95, `${name} ${sizes}`);
    for (const other of Object.values(crafts)) other.body.visible = false;
    const passed = new Set();
    for (let metres = made.size; metres < airship.end.m * 1.15 + made.size; metres *= 1.02) {
      const camera = eyeAt(metres), distance = camera.position.length();
      stages.stand(made, camera, 20, .2, metres / 20);
      const drawn = seen(group, camera), bodies = drawn.filter(({ name: own }) => own.startsWith('Sky ad ')), card = drawn.includes(stages.cards.mesh);
      const nearest = Math.max(0, distance - made.size / 2), pixels = pixelsAt(pixelScale(camera, height), made.size, nearest);
      if (nearest > airship.end.m && nearest < airship.end.m * 1.08) continue;
      if (nearest > airship.end.m) { assert.equal(drawn.length, 0, `${name} ${metres}m`); passed.add('끝'); continue; }
      assert.ok(bodies.length === 1 || card, `${name}: ${metres.toFixed()}m에서 사라졌다`);
      assert.ok(bodies.length < 2, `${name}: ${metres.toFixed()}m에서 모형을 둘 그린다`);
      if (pixels < airship.impostor.px * .9) assert.ok(card, `${name}: ${pixels.toFixed()}화소인데 그림판이 아니다`);
      if (pixels > airship.lod.px[0] * 1.08) assert.ok(bodies[0] === made.forms[0] && !card, `${name}: ${pixels.toFixed()}화소`);
      passed.add(card && !bodies.length ? '그림판' : bodies.length ? made.forms.indexOf(bodies[0]) : '');
    }
    // 비행선은 198m라 데스크톱에서는 표의 끝까지 79화소보다 크다.
    assert.deepEqual([...passed], name === 'airship' ? [0, 1, 2, '끝'] : [0, 1, 2, '그림판', '끝'], name);
    stages.clear(made); made.body.visible = false;
  }
  stages.dispose();
});

test('줄인 모형의 틈은 벌어지지 않고 크기가 같다', () => {
  for (const [geometry, size] of [[skyShapes(THREE, models.transport)[1], 40.4], [pawneeBody(true), 11.02]]) {
    const made = coarser(geometry, size / 181), [a, b] = [geometry, made].map(each => { each.computeBoundingBox(); return each.boundingBox.getSize(new THREE.Vector3()); });
    assert.ok(a.distanceTo(b) < size / 181 * 2, `${a.toArray()} ${b.toArray()}`);
    const { normal } = made.attributes, way = new THREE.Vector3();
    for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(way.fromBufferAttribute(normal, i).length() - 1) < 1e-3);
  }
});

test('건물에 가린 기체는 본 화면에서 빼고, 그림판 앞의 광고 판은 화면의 자리를 지킨다', async () => {
  const { group, stages, crafts: { airship: ship, transport, duster }, panel } = await hangar(), camera = eyeAt(300, 0);
  for (const { body } of [ship, transport, duster]) body.visible = false;
  stages.stand(transport, camera, 20, .1);
  assert.ok(seen(group, camera).length === 1);
  // 카메라 앞 60m에 선 넓고 높은 벽.
  const ahead = camera.position.clone().multiplyScalar(.8), across = new THREE.Vector3(-camera.position.z, 0, camera.position.x).normalize().multiplyScalar(400);
  drawBuildingCover(camera, Float64Array.of(0, ahead.x - across.x, ahead.z - across.z, ahead.x + across.x, ahead.z + across.z, -300, 300), 7);
  stages.stand(transport, camera, 20, .1);
  assert.equal(seen(group, camera).length, 0);
  drawBuildingCover(camera, new Float64Array(0), 0);
  transport.body.visible = false;
  stages.clear(transport);
  for (const distance of [32, 340]) {
    const eye = eyeAt(distance, 0), front = eye.position.clone().multiplyScalar(.8);
    stages.stand(duster, eye, 20, .1, 1);
    const before = seen(group, eye);
    assert.deepEqual(before, distance === 340 ? [stages.cards.mesh] : duster.forms.filter(mesh => mesh.visible));
    assert.equal(before.length, 1);
    drawBuildingCover(eye, Float64Array.of(0, front.x - across.x, front.z - across.z, front.x + across.x, front.z + across.z, -300, 300), 7);
    stages.stand(duster, eye, 20, .1, 2);
    assert.equal(seen(group, eye).length, 0);
    drawBuildingCover(eye, new Float64Array(0), 0);
  }
  duster.body.visible = false;
  stages.clear(duster);
  // 비행선을 작은 화면에서 멀리 보면 그림판이 된다. 판의 네 귀퉁이는 같은 화소에, 기체의 앞 끝보다 가깝게 놓인다.
  const far = eyeAt(1500), spots = () => { group.updateMatrixWorld(); return [[-19.5, -7.5], [19.5, 7.5]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(panel.matrixWorld)); };
  stages.stand(ship, far, 12, .1);
  const plain = spots();
  ship.stage = airship.picture; ship.shown = 1;
  stages.stand(ship, far, 12, 0);
  spots().forEach((point, i) => {
    const before = plain[i].clone().project(far), after = point.clone().project(far);
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 1e-6);
    assert.ok(point.distanceTo(far.position) < plain[i].distanceTo(far.position) - ship.size / 2);
  });
  stages.dispose();
});
