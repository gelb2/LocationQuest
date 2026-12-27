import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { WebGLRenderList } from '../../node_modules/three/src/renderers/webgl/WebGLRenderLists.js';
import { kindOfMap } from './cheat/parts/kinds.js';
import { riverSky } from './world-real/sky.js';
import { keepThin, orderThin } from './world-real/thin-parts.js';

function stage() {
  const ranges = [], targets = [], drawn = [], renderer = {
    getContext: () => ({ depthRange: (...range) => ranges.push(range.join()) }),
    getRenderTarget: () => null, setRenderTarget: target => targets.push(target), render: ({ material }) => drawn.push([targets.at(-1), material.fragmentShader]),
  };
  return { renderer, ranges, targets, drawn, sky: riverSky(renderer) };
}

test('하늘을 불투명한 것 뒤, 섞어 그리는 가는 것 앞에서 가장 먼 깊이로 그린다', () => {
  const { renderer, ranges, sky: { mesh: sky } } = stage(), scene = new THREE.Scene(), box = material => new THREE.Mesh(new THREE.BoxGeometry(), material);
  const wall = box(new THREE.MeshStandardMaterial()), far = box(new THREE.MeshStandardMaterial()), thin = orderThin(box(keepThin(new THREE.MeshStandardMaterial(), 'boxes'))), glass = box(new THREE.MeshStandardMaterial({ transparent: true }));
  for (const [name, mesh] of Object.entries({ 가는것: thin, 벽: wall, 하늘: sky, 유리: glass, '먼 땅': far })) { if (mesh !== sky) mesh.name = name; scene.add(mesh); }
  const list = new WebGLRenderList(), order = [];
  list.init();
  for (const object of scene.children) list.push(object, object.geometry, object.material, 0, object.position.z, null, new THREE.PerspectiveCamera());
  list.sort();
  for (const { object } of [...list.opaque, ...list.transparent]) {
    ranges.length = 0;
    object.onBeforeRender(renderer, scene); order.push([object.name, ...ranges]); object.onAfterRender(renderer, scene);
    if (object === sky) assert.deepEqual(ranges, ['1,1', '0,1'], '그린 뒤 깊이의 범위를 되돌린다');
  }
  assert.deepEqual(order.slice(-3), [['Impostor sky', '1,1'], ['가는것'], ['유리']]);
});
test('하늘은 깊이를 적지 않고, 비어 있는 화소의 깊이 1과 같을 때 그려지며 늘 시야 안이다', () => {
  const { sky } = stage(), { mesh } = sky, camera = new THREE.PerspectiveCamera(44, 2, .5, 9500);
  assert.deepEqual([mesh.material.depthWrite, mesh.material.depthTest, mesh.material.depthFunc, mesh.material.transparent, mesh.frustumCulled], [false, true, THREE.LessEqualDepth, false, true]);
  for (const turn of [0, 1, 2, 3, 4, 5]) {
    camera.position.set(700, 185, -300); camera.rotation.set(-.4, turn, 0); camera.updateMatrixWorld(); sky.follow(camera); mesh.updateMatrixWorld();
    assert.ok(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsObject(mesh));
  }
  assert.equal(kindOfMap({ names: [mesh.name] }), 'sky');
});
test('구름은 월드를 열 때 한 번만 굽고 화면은 그 그림을 읽는다', () => {
  const { drawn, targets, sky } = stage(), { uniforms, fragmentShader } = sky.mesh.material, [[target, baking]] = drawn;
  assert.equal(drawn.length, 1);
  assert.equal(targets.at(-1), null, '쓰던 그림판으로 되돌린다');
  assert.deepEqual([target.width, target.height, target.texture.format, target.texture.type, target.depthBuffer, target.texture.generateMipmaps], [1536, 2048, THREE.RedFormat, THREE.UnsignedByteType, false, false]);
  assert.equal(uniforms.clouds.value, target.texture);
  assert.equal(baking.match(/noise\(p/g).length, 5, '굽는 식은 소음 다섯 겹 그대로다');
  assert.ok(!/hash21|noise\(/.test(fragmentShader));
  assert.equal(fragmentShader.match(/= heap\(|lit = heap\(/g).length, 2);
  // 구름이 있는 가장 낮은 하늘(edge 가 0보다 큰 자리)과 해 쪽으로 옮겨 읽는 자리가 그림 안에 든다.
  const [, wide, deep] = fragmentShader.match(/p \/ vec2\(([\d.]+), ([\d.]+)\)/).map(Number), low = .015 + .14;
  assert.ok(wide / 2 > 1.5 / low + .16 && deep / 2 > 2.1 / low + .16, `${wide} ${deep}`);
  let gone = 0;
  target.addEventListener('dispose', () => gone++);
  sky.dispose();
  assert.equal(gone, 1);
});
test('하늘을 그리지 않는 판은 구름을 굽지 않는다', () => {
  const sky = riverSky();
  assert.equal(sky.mesh.material.uniforms.clouds.value, null);
  sky.dispose();
});
