// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { unitLayer } from './shared/unit-layers.js';
import { compileTileScene, flightDrawables } from './world-real/tile-warm.js';

test('전투 카메라로 포탑의 빛 번짐도 그려 두고 비행 카메라와 다른 층은 건드리지 않는다', () => {
  const tank = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.Texture(), transparent: true }));
  const body = new THREE.Mesh(), lamp = new THREE.PointLight(), city = new THREE.Mesh();
  for (const part of [halo, body, lamp]) part.layers.set(unitLayer);
  tank.add(body, halo, lamp);
  const roots = [tank, city];
  assert.deepEqual(flightDrawables(roots, camera), [city]);
  camera.layers.enable(unitLayer);
  assert.deepEqual(flightDrawables(roots, camera, true, unitLayer), [body, halo]);
  tank.visible = false;
  assert.deepEqual(flightDrawables(roots, camera, true, unitLayer), []);
  assert.deepEqual(flightDrawables(roots, camera), [body, halo, city]);
  assert.equal(halo.parent, tank);
  assert.equal(halo.geometry.drawRange.count, Infinity);
});

function sample() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const battle = new THREE.Group(), hidden = new THREE.Mesh(), shared = new THREE.Mesh();
  const city = new THREE.Mesh(), detail = new THREE.Mesh(), sun = new THREE.DirectionalLight();
  battle.visible = false;
  hidden.layers.set(unitLayer);
  shared.layers.enable(unitLayer);
  detail.layers.set(4);
  scene.add(battle, city, detail, sun);
  battle.add(hidden, shared);
  const renderer = {
    async compileAsync(subject, eye, target = subject) {
      assert.equal(eye, camera);
      assert.equal(target, scene);
      const meshes = [], lights = [];
      // Three는 조명을 모을 때만 traverseVisible과 카메라 층을 검사한다.
      for (const root of new Set([target, subject])) {
        root.traverseVisible(o => { if (o.isLight && o.layers.test(eye.layers)) lights.push(o); });
      }
      subject.traverse(o => { if (o.isMesh) meshes.push(o); });
      assert.equal(lights.length, 1);
      assert.equal(lights[0], sun);
      return meshes;
    },
  };
  return { scene, camera, renderer, battle, hidden, shared, city, detail };
}

test('비행과 탐색 착지 준비에서 전투 전용 물체만 빼고 공용 재질과 숨은 도시 세부는 남긴다', async () => {
  const { scene, camera, renderer, battle, hidden, shared, city, detail } = sample();
  for (const flag of ['seoulFlight', 'mapAerial']) {
    camera.userData = { [flag]: true };
    const pending = compileTileScene(renderer, scene, camera);
    assert.equal(hidden.parent, battle);
    assert.equal(battle.visible, false);
    assert.deepEqual((await pending).map(o => o.id), [shared.id, city.id, detail.id]);
    assert.equal(battle.children[0], hidden);
  }
});

test('전투와 도시 흔적을 보여 주는 탐색 복귀는 원래 장면 전체를 컴파일한다', async () => {
  const { scene, camera, renderer, hidden } = sample();
  assert.ok((await compileTileScene(renderer, scene, camera)).includes(hidden));
  camera.userData.mapAerial = true;
  camera.layers.enable(unitLayer);
  assert.ok((await compileTileScene(renderer, scene, camera)).includes(hidden));
});

test('컴파일 거절 뒤에도 장면의 순회와 계층과 카메라를 보존한다', async () => {
  const { scene, camera, renderer, hidden, battle } = sample();
  camera.userData.seoulFlight = true;
  const failure = new Error('셰이더 준비 실패');
  renderer.compileAsync = async () => { throw failure; };
  await assert.rejects(compileTileScene(renderer, scene, camera), error => error === failure);
  assert.equal(Object.hasOwn(scene, 'traverse'), false);
  assert.equal(battle.children[0], hidden);
  assert.equal(battle.visible, false);
  assert.equal(camera.layers.isEnabled(unitLayer), false);
});

test('모형이 아직 없는 소품은 전투와 비행 어느 준비에서도 컴파일하지 않는다', async () => {
  const { scene, camera, renderer, city, detail } = sample();
  city.userData.make = detail.userData.make = () => new THREE.BoxGeometry();
  detail.geometry = new THREE.BoxGeometry();
  for (const userData of [{}, { seoulFlight: true }]) {
    camera.userData = userData;
    const made = await compileTileScene(renderer, scene, camera);
    assert.ok(!made.includes(city));
    assert.ok(made.includes(detail));
  }
});
