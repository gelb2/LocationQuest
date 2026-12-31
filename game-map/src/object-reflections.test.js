import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { makeObjectReflections } from './world-real/object-reflections.js';
import { keepOnGpuOnly } from './webgl-resources.js';

const wide = 800, tall = 400;
/** 사방 `span` m 에 고르게 흩은 난간과 창의 반짝임. */
const points = (count, span) => Array.from({ length: count }, (_, i) => {
  const turn = i * 2.4, metal = i % 3 === 0;
  return { point: [((i * .618) % 1 - .5) * span, 1 + (i * .287) % 1 * 14, ((i * .755) % 1 - .5) * span], normal: metal ? [0, 1, 0] : [Math.cos(turn), 0, Math.sin(turn)], phase: i / count, kind: metal ? 'metal' : 'glass' };
});
const smooth = (low, high, x) => { const t = Math.min(1, Math.max(0, (x - low) / (high - low))); return t * t * (3 - 2 * t); };
/** 셰이더의 식으로 구한, 이 눈의 그림에 한 화소라도 걸치고 0보다 밝은 점. 방향은 셰이더처럼 돌리지 않는다. */
const lit = (all, camera, matrixWorld) => all.flatMap(({ point, normal }, i) => {
  const at = new Vector3(...point).applyMatrix4(matrixWorld), ray = new Vector3().setFromMatrixPosition(camera.matrixWorld).sub(at), range = ray.length(), seen = at.clone().project(camera), size = 1.7 + 3.1 * (1 - smooth(12, 82, range));
  return smooth(.03, .27, Math.max(0, ray.divideScalar(range).dot(new Vector3(...normal)))) * (1 - smooth(28, 96, range)) > 0 && Math.abs(seen.x) <= 1 + size / wide && Math.abs(seen.y) <= 1 + size / tall && Math.abs(seen.z) <= 1 ? [i] : [];
});
/** `from` 에서 `to` 를 보는 눈. */
function eyeAt(from, to) {
  const camera = new PerspectiveCamera(53, wide / tall, .5, 2000);
  camera.position.copy(from); camera.lookAt(to); camera.updateMatrixWorld();
  return camera;
}
/** 480m 옮기고 돌린 조각에 선 반짝임. */
function standing(all) {
  const tile = new Group(), shines = makeObjectReflections(undefined, 1, undefined, all), { mesh } = shines;
  tile.position.set(480, 0, -90); tile.rotation.set(.04, .7, -.03); mesh.position.set(6, 0, -4);
  tile.add(mesh); tile.updateMatrixWorld(true);
  const at = (x, y, z) => new Vector3(x, y, z).applyMatrix4(mesh.matrixWorld);
  return { tile, shines, mesh, look: (x, y, z, yaw) => eyeAt(at(x, y, z), at(x + Math.sin(yaw), y - .1, z + Math.cos(yaw))) };
}
const views = [[0, 3, 0, 0], [40, 20, -30, 2], [-60, 8, 45, 4]];

test('빛이 0인 점과 화면 밖의 점은 보내지 않고, 화면과 거울에 보이는 점은 빠뜨리지 않는다', () => {
  const all = points(1600, 200), { mesh, look } = standing(all), { geometry } = mesh, renderer = { getCurrentViewport: target => target.set(0, 0, wide, tall) };
  assert.equal(geometry.index, null);
  // 셰이더를 준비하는 그림이 먼저 색인을 세우고, 그 뒤에 조각이 배열을 놓는다.
  const ready = look(0, 3, 0, 0); ready.userData.flightPreparation = true;
  mesh.onBeforeRender(renderer, null, ready);
  assert.equal(geometry.drawRange.count, 3);
  const { index } = geometry, gpu = index.array.slice();
  let version = index.version;
  keepOnGpuOnly(mesh);
  for (const attribute of [...Object.values(geometry.attributes), index]) attribute.onUploadCallback();
  assert.deepEqual([geometry.attributes.position.array, geometry.attributes.surfaceNormal.array, index.array], [null, null, null]);

  /** 한 번 그린다. 적어 둔 구간만 GPU로 옮기고, GPU가 읽는 번호를 준다. */
  function sent(eye, from = renderer) {
    mesh.onBeforeRender(from, null, eye);
    if (index.version !== version) {
      for (const { start, count } of index.updateRanges) gpu.set(index.array.subarray(start, start + count), start);
      index.clearUpdateRanges(); version = index.version;
    }
    return [...gpu.slice(0, Math.max(0, geometry.drawRange.count))];
  }
  const missed = (eye, some) => lit(all, eye, mesh.matrixWorld).filter(i => !some.includes(i));
  for (const [x, y, z, yaw] of views) {
    const camera = look(x, y, z, yaw), under = camera.position.clone(), ahead = camera.getWorldDirection(new Vector3());
    // 강 거울의 눈은 수면 밑으로 뒤집은 것이다.
    under.y *= -1; ahead.y *= -1;
    const mirror = eyeAt(under, ahead.add(under));
    for (const eye of [mirror, camera, mirror, camera]) {
      const some = sent(eye), wanted = lit(all, eye, mesh.matrixWorld);
      assert.deepEqual(missed(eye, some), []);
      assert.deepEqual(some, [...new Set(some)].sort((a, b) => a - b), '섞어 그리는 차례는 그대로다');
      if (eye === camera) assert.ok(wanted.length >= 10 && some.length <= wanted.length * 1.2 + 4, `${some.length} ${wanted.length}`);
      // 같은 화면이면 번호를 다시 올리지 않는다.
      const before = index.version;
      assert.deepEqual(sent(eye), some);
      assert.equal(index.version, before);
    }
    // 그림의 크기를 모르면 넉넉히 보낸다.
    assert.deepEqual(missed(camera, sent(camera, null)), []);
  }

  // 96m 밖에서는 드로우콜도 없다. 돌아오면 다시 보이고, 고른 것이 같으므로 올리지 않는다.
  const home = look(...views[0]), some = sent(home), before = index.version;
  assert.deepEqual([sent(look(0, 5, 400, Math.PI)), geometry.drawRange.count], [[], -1]);
  mesh.onBeforeRender(renderer, null, ready);
  assert.equal(geometry.drawRange.count, 3, '보이는 점이 없던 뒤에도 셰이더를 준비하는 그림은 그린다');
  assert.deepEqual(sent(home), some);
  assert.equal(index.version, before);
});

test('건물에 다 가린 반짝임 묶음은 빼고, 거울과 예열 및 가림 해제 때는 보낸다', t => {
  const camera = eyeAt(new Vector3(), new Vector3(0, 0, -1)), mirror = camera.clone(), wall = Float64Array.of(0, -12, -20, 12, -20, -10, 10);
  mirror.position.y = -2; mirror.updateMatrixWorld();
  const renderer = { getCurrentViewport: target => target.set(0, 0, wide, tall) };
  const all = [-1, 1].map(x => ({ point: [x, 0, 0], normal: [0, 0, 1], phase: 0, kind: 'metal' }));
  const { mesh } = makeObjectReflections(undefined, 1, undefined, all);
  mesh.position.z = -45; mesh.updateMatrixWorld(true);
  const sent = eye => { mesh.onBeforeRender(renderer, null, eye); return mesh.geometry.drawRange.count; };
  t.after(() => drawBuildingCover(camera, wall, 0));
  assert.equal(sent(camera), 2);
  drawBuildingCover(camera, wall, wall.length);
  assert.equal(coveredByBuildings(camera, -1, 0, -45, 1, 0, -45), true);
  assert.equal(sent(camera), -1);
  assert.equal(sent(mirror), 2);
  camera.userData.flightPreparation = true;
  assert.equal(sent(camera), 2);
  delete camera.userData.flightPreparation;
  assert.equal(sent(camera), -1);
  drawBuildingCover(camera, wall, 0);
  assert.equal(sent(camera), 2);
});

test('점의 중심은 가려도 화면 가장자리가 건물 밖에 걸치면 묶음을 보낸다', t => {
  const camera = eyeAt(new Vector3(), new Vector3(0, 0, -1)), wall = Float64Array.of(0, -12, -20, 12, -20, -10, 10);
  const renderer = { getCurrentViewport: target => target.set(0, 0, 80, 40) };
  const point = [25.5, 0, -45], radius = (1.7 + 3.1 * (1 - smooth(12, 82, Math.hypot(...point)))) * 2;
  const toEdge = (12 / 20 - point[0] / 45) * camera.projectionMatrix.elements[0] * 40;
  assert.ok(toEdge > 0 && toEdge < radius);
  const { mesh } = makeObjectReflections(undefined, 4, undefined, [{ point, normal: [0, 0, 1], phase: 0, kind: 'metal' }]);
  mesh.updateMatrixWorld(true);
  t.after(() => drawBuildingCover(camera, wall, 0));
  drawBuildingCover(camera, wall, wall.length);
  assert.equal(coveredByBuildings(camera, ...point, ...point), true);
  mesh.onBeforeRender(renderer, null, camera);
  assert.equal(mesh.geometry.drawRange.count, 1);
});

test('올리지 못한 번호는 다음에 함께 올린다', () => {
  const all = points(1600, 200), { mesh, look } = standing(all), [first, second, third] = views.map(view => look(...view));
  mesh.onBeforeRender(null, null, first);
  const { index, drawRange } = mesh.geometry, gpu = index.array.slice();
  index.clearUpdateRanges();
  mesh.onBeforeRender(null, null, second);
  mesh.onBeforeRender(null, null, third);
  assert.equal(index.updateRanges.length, 1);
  const [{ start, count }] = index.updateRanges;
  gpu.set(index.array.subarray(start, start + count), start);
  assert.ok(drawRange.count > 0);
  assert.deepEqual(gpu, index.array);
});

test('three.js가 그릴 때 고른 번호를 같은 장에 올리고, 보이는 점이 없으면 드로우콜을 내지 않는다', t => {
  const gl = Object.assign(makeGl(wide, tall), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new Scene();
  t.after(() => renderer.dispose());
  const { tile, shines, mesh, look } = standing(points(1600, 200)), home = look(...views[0]);
  scene.add(tile); keepOnGpuOnly(tile);
  /** 한 장을 그리고 [드로우콜마다의 점 수, 번호를 고쳐 올린 횟수]를 준다. */
  function draw(camera) {
    shines.tick(1, camera);
    gl.log = [];
    renderer.render(scene, camera);
    const log = gl.log; gl.log = null;
    return [log.flatMap(line => line.match(/^drawElements\([^,]*,(-?\d+),/)?.[1] ?? []).map(Number), log.filter(line => line.startsWith('bufferSubData(')).length];
  }
  const [[many, ...rest]] = draw(home);
  assert.ok(many > 0 && many < 1600 && !rest.length, String(many));
  assert.equal(mesh.geometry.attributes.position.array, null);
  assert.deepEqual(draw(home), [[many], 0]);
  const [[other], uploads] = draw(look(...views[1]));
  assert.ok(other > 0);
  assert.equal(uploads, 1);
  assert.deepEqual(draw(look(0, 5, 400, Math.PI)), [[], 0]);
  const ready = look(0, 5, 400, Math.PI); ready.userData.flightPreparation = true;
  assert.deepEqual(draw(ready), [[3], 0]);
  assert.deepEqual(draw(home), [[many], 1]);
});
