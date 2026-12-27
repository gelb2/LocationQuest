// 정본: [거울에 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거울에-그리는-것)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { mirrorSight } from './shared/mirror-sight.js';
import { drawRules } from './shared/draw-rules.js';
import { detailLayer, skywardLayer } from './world-real/detail-range.js';
import { spanSender } from './world-real/part-spans.js';
import { levelFor, steps } from './world-real/span-ranks.js';
import { openStages } from './world-real/stage-pick.js';
import { stagesOf, staged } from './world-real/stage-paint.js';
import { aim, treeEnd, treeMirror } from './world-real/tree-patches.js';
import { sharedMirror } from './world-real/water.js';

const height = 640, waterY = 2, battle = { battle: true, touch: true }, rule = drawRules(battle).reach.mirror;
/** 수면 6m 위에서 북쪽(-z)을 보는 본 카메라와, 그 카메라로 그린 거울의 카메라. */
function seen(onStream = false, camera = new THREE.PerspectiveCamera(44, 1, .5, 5000)) {
  const mirror = sharedMirror(height), views = [];
  camera.layers.enable(detailLayer); camera.layers.enable(skywardLayer);
  camera.position.set(0, waterY + 6, 0); camera.updateMatrixWorld(true);
  const renderer = { xr: {}, shadowMap: {}, state: { buffers: { depth: { setMask() {} } } }, getRenderTarget: () => null, setRenderTarget() {}, render: (scene, eye) => views.push(eye) };
  mirror.draw(renderer, new THREE.Scene(), camera, 0, waterY, -40, onStream, rule);
  return { camera, eye: views[0], mirror };
}
/** 재질 하나로 그린 메시를 `spanSender` 로 보내고 나간 재질과 색인의 구간을 적는다. */
function sending(mesh, from) {
  const calls = [], gl = { getExtension: () => null, drawElements: (mode, count, type, offset) => calls.push([own.uuid, offset / 2, count]), drawArrays() {} };
  let own;
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height }), getDrawingBufferSize: v => v,
    renderBufferDirect(camera, scene, geometry, material) { own = material; gl.drawElements(4, mesh.geometry.index?.count ?? 3, 5123, 0); } };
  spanSender(renderer).attach(mesh);
  mesh.updateMatrixWorld(true);
  return camera => { calls.length = 0; mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, mesh.geometry, mesh.material, mesh); mesh.onAfterRender(); return calls.slice(); };
}
/** `boxes` 는 칸마다 [x0, y0, z0, x1, y1, z1] 이다. 칸마다 색인 30개를 갖는다. */
function cells(boxes, material, sizes = () => 30) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(boxes.length * 30), 1));
  geometry.userData.spans = { count: boxes.length, start: Int32Array.from(boxes, (_, i) => i * 30), sizes: Int32Array.from({ length: boxes.length * steps }, (_, i) => sizes(i % steps)), boxes: Float64Array.from(boxes.flat()) };
  return new THREE.Mesh(geometry, material);
}
const wall = kind => staged(new THREE.MeshStandardMaterial(), kind, () => {}), at = (z, y0, y1) => [-9, y0, -z - 18, 9, y1, -z];

test('거울 카메라에 조건표의 줄과 수면과 끝을 적고, 작은 부품과 하늘만 향한 면의 층을 끈다', () => {
  for (const onStream of [false, true]) {
    const { camera, eye, mirror } = seen(onStream);
    assert.deepEqual([eye.userData.mirror, eye.userData.waterY, eye.userData.mirrorEnd], [rule, waterY, onStream ? 308 : 420]);
    assert.deepEqual([detailLayer, skywardLayer].map(layer => eye.layers.isEnabled(layer)), [false, false]);
    assert.equal(camera.userData.mirror, undefined);
    assert.equal(mirrorSight.camera, eye);
    mirror.dispose();
    assert.equal(mirrorSight.camera, undefined);
  }
  assert.equal(drawRules().reach.mirror.river, 560);
  assert.equal(seen(false, new THREE.OrthographicCamera(-50, 50, 50, -50, .1, 1000)).eye.userData.mirrorEnd, Infinity, '직교 카메라는 자리가 보는 곳에서 멀다');
});

test('거울에서는 수면 위로 솟지 않은 칸과 끝 밖의 칸을 빼고, 나머지는 0m부터 버리는 명령이 없는 임포스터로 한 번에 보낸다', () => {
  const { camera, eye } = seen(), material = wall('wall'), mesh = cells([at(12, 0, 30), at(60, -3, waterY + .2), at(60, -3, waterY + .4), at(401, 0, 30), at(421, 0, 130)], material), send = sending(mesh), far = stagesOf(material).pick(2, 0, false).uuid;
  openStages(camera, height, 1, battle);
  assert.deepEqual(send(eye), [[far, 0, 30], [far, 60, 60]]);
  assert.deepEqual(send(camera).reduce((sum, [, , count]) => sum + count, 0), 150, '본 화면은 그대로 모두 보낸다');
});

test('전용 모형은 100m 넘게 솟은 칸만 끝 밖에서도 비춘다', () => {
  const { camera, eye } = seen(), material = wall('landmark'), send = sending(cells([at(700, 0, 99), at(700, 20, 121), at(900, 0, 249)], material));
  openStages(camera, height, 1, battle);
  assert.deepEqual(send(eye).map(([, start, count]) => [start, count]), [[30, 60]]);
  for (const [tall, wide, z, shown] of [[249, 40, 900, 1], [60, 200, 900, 0], [60, 40, 200, 1]]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide, tall, wide), material);
    mesh.position.set(0, tall / 2, -z);
    mesh.geometry.computeBoundingSphere();
    assert.equal(sending(mesh)(eye).length, shown, `높이 ${tall}m, 폭 ${wide}m, ${z}m 앞`);
  }
});

test('거울에서는 5화소보다 좁은 면을 데스크톱에서도 뺀다', () => {
  const { eye } = seen(), scale = height / 2 * eye.projectionMatrix.elements[5], send = sending(cells([at(200, 0, 30)], new THREE.MeshStandardMaterial(), level => 30 - level));
  assert.deepEqual(send(eye), [[send(eye)[0][0], 0, 30 - levelFor(rule.narrow * 200 / scale)]]);
});

test('거울의 먼 나무는 거울의 끝까지만 서고, 모형에게 넘긴 그림을 펴라고 알린다', () => {
  const { camera, eye } = seen(true);
  aim(eye, true);
  assert.deepEqual([treeEnd.value.w, treeMirror.value], [308, true]);
  aim(camera, true);
  assert.deepEqual([treeEnd.value.w, treeMirror.value], [560, false]);
});
