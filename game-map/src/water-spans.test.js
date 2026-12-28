// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 물과 땅의 칸: 눕힌 물의 상자가 지도의 자리와 맞는지, 화면 밖과 건물 뒤의 칸을 보내지 않는지, 거울을 세는 일이 그대로 도는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { drawBuildingCover } from './shared/building-cover.js';
import { chooseSpans, packGroupSteps, spanSender } from './world-real/part-spans.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';

/** 동서 640m, 남북 320m의 물. 조각의 물처럼 색인 없이 눕혀 두고, 동쪽으로 갈수록 높다. */
function lake(size = 16) {
  const at = [];
  for (let x = -320; x < 320; x += size) for (let z = -160; z < 160; z += size) for (const [i, k] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) at.push(x + i * size, -(z + k * size), (x + i * size) / 100);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)), mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), group = new THREE.Group();
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 7; mesh.userData.laid = true;
  group.position.set(1000, 0, -500); group.add(mesh); group.updateMatrixWorld(true);
  return { mesh, group, plain: geometry.attributes.position.array.slice() };
}
const point = new THREE.Vector3(), eyeAt = (x, y, z, tx, ty, tz) => { const camera = new THREE.PerspectiveCamera(44, 2, .5, 3000); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); return camera; };
const upright = mesh => new THREE.Matrix4().copyPosition(mesh.matrixWorld);

test('눕힌 물도 32m 칸으로 나누고 상자에 지도의 자리를 적는다. 삼각형은 하나도 바뀌지 않는다', () => {
  const { mesh, group, plain } = lake();
  drain(packGroupSteps(group));
  const { geometry } = mesh, { spans } = geometry.userData, { array } = geometry.index;
  assert.equal(spans.count, 20 * 10);
  assert.ok(array instanceof Uint16Array);
  assert.deepEqual(geometry.attributes.position.array, plain);
  assert.deepEqual([...array].sort((a, b) => a - b), Array.from({ length: plain.length / 3 }, (_, i) => i));
  for (let i = 0; i < spans.count; i++) {
    const box = new THREE.Box3();
    for (let k = spans.start[i]; k < spans.start[i] + spans.sizes[i * (spans.sizes.length / spans.count)]; k++) box.expandByPoint(point.fromBufferAttribute(geometry.attributes.position, array[k]).applyMatrix4(mesh.matrixWorld));
    const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld), [a, b, c, d, e, f] = spans.boxes.subarray(i * 6);
    for (const [found, wanted] of [[a + x, box.min.x], [b + y, box.min.y], [c + z, box.min.z], [d + x, box.max.x], [e + y, box.max.y], [f + z, box.max.z]]) assert.ok(Math.abs(found - wanted) < 1e-3, `${i}번 칸 ${found} ${wanted}`);
  }
});

test('화면에 든 삼각형의 칸은 모두 보내고 뒤의 칸은 보내지 않는다', () => {
  const { mesh, group } = lake();
  drain(packGroupSteps(group));
  const { geometry } = mesh, { spans } = geometry.userData, starts = new Int32Array(64), counts = new Int32Array(64), screen = new THREE.Frustum();
  for (const [x, z, tx, tz] of [[1000, -300, 1000, -500], [700, -500, 1000, -500], [1000, -500, 1300, -600], [1340, -340, 1000, -500]]) {
    const camera = eyeAt(x, 40, z, tx, 7, tz), drawn = chooseSpans(spans, upright(mesh), camera, 400, starts, counts), sent = new Set();
    for (let i = 0; i < drawn; i++) for (let k = starts[i]; k < starts[i] + counts[i]; k++) sent.add(k);
    screen.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let seen = 0;
    for (let k = 0; k < geometry.index.count; k++) if (screen.containsPoint(point.fromBufferAttribute(geometry.attributes.position, geometry.index.array[k]).applyMatrix4(mesh.matrixWorld))) { seen++; assert.ok(sent.has(k)); }
    assert.ok(seen > 0 && sent.size < geometry.index.count, `${sent.size}`);
  }
});

test('건물 뒤에 완전히 숨은 칸은 보내지 않고, 거울과 그림자의 카메라에는 그대로 보낸다', () => {
  const { mesh, group } = lake();
  drain(packGroupSteps(group));
  const { spans } = mesh.geometry.userData, starts = new Int32Array(64), counts = new Int32Array(64), camera = eyeAt(1000, 60, 60, 1000, 8, -500), other = eyeAt(1000, 60, 60, 1000, 8, -500);
  const ring = [[750, -220], [1250, -220], [1250, -200], [750, -200], [750, -220]], tile = { id: 't', offset: [0, 0], group: { visible: true }, housesGroup: { visible: true, parent: {} } };
  const pick = eye => { chooseSpans(spans, upright(mesh), eye, 400, starts, counts); return spans.total; }, all = pick(camera);
  tile.coverHouses = drain(coverHouseSteps([{ id: 'wall', ring, holes: [], baseY: 0, heightM: 100, floors: 20, roof: 'flat' }], new Set(), tile.offset));
  const chooser = coverChooser();
  drawBuildingCover(camera, chooser.faces, chooser.choose(camera, [tile], () => true));
  assert.ok(all > 0);
  assert.equal(pick(camera), 0);
  assert.equal(pick(other), all);
  drawBuildingCover(camera, chooser.faces, 0);
});

test('물의 거울과 보인 화소를 세는 일은 칸을 고르기 전과 그린 뒤에 그대로 돈다', () => {
  const { mesh, group } = lake(), order = [];
  const gl = { getExtension: () => ({ multiDrawElementsWEBGL: (...all) => order.push(['칸', all.at(-1) > 0]) }), drawElements: () => order.push('통째') };
  const renderer = { getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 400 }) }, sender = spanSender(renderer), camera = eyeAt(700, 40, -500, 1000, 7, -500);
  mesh.onBeforeRender = (_, scene, eye) => order.push(eye === camera ? '거울' : '다른 눈');
  mesh.onAfterRender = () => order.push('셈 끝');
  drain(packGroupSteps(group));
  // 조각을 다시 붙여도 한 번만 돈다.
  sender.attach(group); sender.attach(group);
  mesh.onBeforeRender(renderer, null, camera); gl.drawElements(4, 9, 5123, 0); mesh.onAfterRender(); gl.drawElements(4, 9, 5123, 0);
  assert.deepEqual(order, ['거울', ['칸', true], '셈 끝', '통째']);
  sender.close();
});

test('물이 두 자리를 섞어 읽는 것을 그만두는 거리는 조건표에서 값으로 받는다', async () => {
  const { drawRules } = await import('./shared/draw-rules.js'), { waterFragment } = await import('./world-real/water-shader.js'), text = waterFragment(true);
  assert.equal(drawRules().water.lod.m[0], 42);
  assert.match(text, /step\(plainFrom, distance\(point, cameraPosition\)\)/);
  // 4.1m 물비늘은 어느 거리에서나 두 자리를 섞는다.
  assert.match(text, /at \/ 71\., 2\.\)\.r, 0\.\)/);
  // 여울도 물가도 아닌 화소와 한 화소가 50cm 를 넘는 자리는 0이 될 그림을 읽지 않는다.
  assert.match(text, /if \(broken > \.04 \|\| lap > -\.2 && lap < \.7\)/);
  assert.match(text, /if \(perPixel < \.5\) net = textureGrad/);
});
