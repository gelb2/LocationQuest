// 정본: [위에서 본 정지 그림](../../design/RENDERING-STRATEGY-CANON.md#위에서-본-정지-그림)
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BoxGeometry, BufferGeometry, DepthTexture, Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, PointsMaterial, Scene, WebGLRenderTarget,
} from 'three';
import { makeBeacon } from './world-real/beacon.js';
import { riverSky } from './world-real/sky.js';
import { makeStaticCache, markMoving } from './world-real/static-cache.js';

/** 멈춘 카메라로 1초에 한 번씩 0초부터 10초까지 그리고, 장마다 둔 그림을 썼으면 1을 적는다. 5초 장 앞에서 `change` 를 한다. */
function shots(t, { build = () => {}, change = () => {} } = {}) {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const renderer = { shadowMap: { needsUpdate: false }, autoClear: true, setRenderTarget() {}, render() {} };
  const picture = new WebGLRenderTarget(800, 600, { depthTexture: new DepthTexture(800, 600) });
  const scene = new Scene(), sky = riverSky(), camera = new PerspectiveCamera(50, 800 / 600, 1, 5000);
  camera.position.set(0, 600, 300);
  camera.lookAt(0, 0, 0);
  camera.userData.mapHeight = 600;
  scene.add(sky.mesh);
  const parts = { scene, camera, sky: sky.mesh, ...build(scene) };
  const cache = makeStaticCache(renderer, picture);
  let seen = '';
  for (let second = 0; second <= 10; second++) {
    now = second * 1000;
    if (second === 5) change(parts);
    cache.render(scene, camera);
    seen += cache.on ? '1' : '0';
  }
  cache.dispose();
  return seen;
}

// 처음 두 장은 1.5초를 기다리는 동안이다.
const kept = '00111111111', redrawn = '00111001111';

test('끝이 없는 그리기 범위의 하늘만 선 장면은 둔 그림을 쓴다', t => {
  assert.equal(shots(t, { change: ({ sky }) => assert.equal(sky.geometry.drawRange.count, Infinity) }), kept);
});

test('인덱스가 없는 모양, 점, 인스턴스 메시가 있어도 둔 그림을 쓴다', t => {
  const build = scene => {
    const material = new MeshBasicMaterial();
    scene.add(new Mesh(new BoxGeometry().toNonIndexed(), material), new Points(new BoxGeometry(), new PointsMaterial()), new InstancedMesh(new BoxGeometry(), material, 3), new Mesh(new BufferGeometry(), material));
  };
  assert.equal(shots(t, { build }), kept);
});

for (const [name, change] of [
  ['그리기를 멈추면', ({ sky }) => sky.geometry.setDrawRange(0, 0)],
  ['그리기 범위를 줄이면', ({ sky }) => sky.geometry.setDrawRange(0, 3)],
  ['같은 모양의 인덱스가 짧아지면', ({ sky }) => sky.geometry.setIndex(Array.from(sky.geometry.index.array.slice(0, 30)))],
  ['모양을 바꾸면', ({ sky }) => { sky.geometry = sky.geometry.toNonIndexed(); }],
  ['재질이 바뀌면', ({ sky }) => { sky.material.needsUpdate = true; }],
  ['메시가 숨으면', ({ sky }) => { sky.visible = false; }],
  ['메시가 늘면', ({ scene }) => scene.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()))],
  ['카메라가 움직이면', ({ camera }) => { camera.position.x += 10; }],
]) {
  test(`${name} 다시 그린 뒤 둔 그림으로 돌아온다`, t => {
    assert.equal(shots(t, { change }), redrawn);
  });
}

test('그려지는 수가 같으면 범위를 적어도 둔 그림을 그대로 쓴다', t => {
  assert.equal(shots(t, { change: ({ sky }) => sky.geometry.setDrawRange(0, sky.geometry.index.count) }), kept);
});

test('움직인다고 표시한 무리 안의 변화는 둔 그림을 버리지 않는다', t => {
  const build = scene => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), group = markMoving(new Group());
    group.add(mesh);
    scene.add(group);
    return { mesh };
  };
  assert.equal(shots(t, { build, change: ({ mesh }) => mesh.geometry.setDrawRange(0, 3) }), kept);
});

test('고른 장소의 표지는 움직이는 무리다', () => {
  const scene = new Scene(), beacon = makeBeacon(scene, () => 0, () => 600);
  assert.equal(scene.children[0].userData.moving, true);
  beacon.dispose();
});
