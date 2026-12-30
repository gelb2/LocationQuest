// 정본: [벽과 지붕의 세 단계](../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 부서진 건물의 바닥판을 메시 하나에 구운 것이 낱장으로 그리던 것과 같은지 본다. 낱장은 `buildInternalCore` 로 그대로 만들어 나란히 세운다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';

const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map([
  ['../scene.js', `import { Scene } from '${import.meta.resolve('three')}'; export const scene = new Scene();`],
  ['../audio/index.js', 'export const audio = {};'], ['../field/hook.js', 'export const field = { layer() {} };'],
  ['../late.js', 'export const late = {};'], ['../tank/hull.js', 'export const tankRoot = {};'],
  ['./terrain.js', 'export const ground = {}, sampleTerrainHeight = () => 0;'],
]);
const hooks = registerHooks({ resolve(id, context, next) {
  const from = context.parentURL ?? '';
  // 지도는 시안의 three.js 자리에 전투의 것을 쓴다. 둘을 함께 읽으면 같은 셰이더 글을 두 번 고친다.
  if (id.endsWith('/compat/three.js')) return next(new URL('./battle/three.js', import.meta.url).href, context);
  if (from.endsWith('/world/buildings.js') && stubs.has(id)) return { shortCircuit: true, url: url(stubs.get(id)) };
  if (from.endsWith('/battle/ruin-mounts.js') && id.endsWith('field/hook.js')) return { shortCircuit: true, url: url(stubs.get('../field/hook.js')) };
  return next(id, context);
} });
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
const { buildInternalCore, exposedCoreMat, rubbleMat } = await import('../../game-mode/src/world/buildings.js');
const { ruinMounts } = await import('./battle/ruin-mounts.js');
hooks.deregister(); delete globalThis.document;
const { drawBuildingCover } = await import('./shared/building-cover.js');
const { drawRules } = await import('./shared/draw-rules.js');
const { detailLayer } = await import('./world-real/detail-range/names.js');
const { cameraOcclusion } = await import('./world-real/occlusion.js');
const { spanSender } = await import('./world-real/part-spans.js');
const { stagesOf, staged } = await import('./world-real/stage-paint.js');
const { openStages } = await import('./world-real/stage-pick.js');
const { resetRing, setRing } = await import('./world-real/stand-ring.js');
const { farColour } = await import('./world-real/wall-far.js');

for (const material of [rubbleMat, exposedCoreMat]) staged(material, 'ruin', farColour());
const height = 663, options = { battle: true, touch: true }, unit = new T.BoxGeometry();
unit.computeBoundingSphere();

/** 나간 명령마다 [단계, 첫 색인, 색인의 수]를 적는 렌더러와, 심 48벌. */
function yard(t, within) {
  const calls = [], gl = { getExtension: () => null, drawArrays() {}, drawElements: (mode, count, type, offset) => calls.push([level, offset / 2, count]) };
  let level;
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height }), getDrawingBufferSize: v => v,
    renderBufferDirect(camera, scene, geometry, own, mesh) {
      const set = stagesOf(mesh.material);
      level = own === mesh.material ? 0 : own === set.edge ? '원' : own.name.startsWith('Impostor') ? 2 : 1;
      gl.drawElements(4, Math.min(geometry.index.count, geometry.drawRange.count), 5123, 0);
    } };
  const spans = spanSender(renderer, within), mounts = ruinMounts(() => assert.fail('빈 벌이 있다')), closers = [];
  mounts.reserve({ defer: each => closers.push(each) }, b => mounts.giveBack(b), spans.attach);
  t.after(() => { for (const each of closers) each(); spans.close(); resetRing(); });
  const send = (mesh, camera) => {
    calls.length = 0;
    const seen = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    if (!mesh.visible || !mesh.intersectsFrustum(seen)) return [];
    mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, mesh.geometry, mesh.material, mesh); mesh.onAfterRender(renderer, undefined, camera);
    return calls.slice();
  };
  return { mounts, spans, send };
}
const house = (h, more) => ({ x: 0, z: 0, baseY: 0, w: 20, d: 16, h, yaw: 0, ...more });
/** 낱장 바닥판으로 된 심. 건물과 같은 자리에 같은 기울기로 선다. */
function loose(b) {
  const group = new T.Group(), pivot = new T.Group(), core = buildInternalCore(b.w * .8, b.h, b.d * .8), [shaft, ...slabs] = core.children;
  const leadSphere = new T.Sphere(shaft.position.clone(), unit.boundingSphere.radius * Math.max(shaft.scale.x, shaft.scale.y, shaft.scale.z));
  for (const slab of slabs) leadSphere.union(new T.Sphere(slab.position, unit.boundingSphere.radius * Math.max(slab.scale.x, slab.scale.y, slab.scale.z)));
  const lead = { geometry: { boundingSphere: leadSphere }, matrixWorld: core.matrixWorld };
  for (const piece of core.children) { piece.geometry = unit; piece.userData.ringed = true; piece.userData.lead = lead; }
  group.position.copy(b.group.position); pivot.quaternion.copy(b.pivot.quaternion); core.rotation.y = b.yaw;
  group.add(pivot); pivot.add(core); group.updateMatrixWorld(true);
  return { core, slabs };
}
const lean = (b, turn) => { b.pivot.quaternion.setFromAxisAngle(new T.Vector3(3, 0, 4).normalize(), turn); b.group.updateMatrixWorld(true); };
const floorsOf = b => b.coreMesh.children[1];

test('2~7장의 위치, 법선, UV, 색인, 상자가 낱장과 같고 돌려준 뒤 다른 집에 빌려도 앞 집의 값이 남지 않는다', t => {
  const { mounts } = yard(t), cover = cameraOcclusion(new T.MeshBasicMaterial()), tile = {}, a = new T.Vector3(), c = new T.Vector3(), ball = new T.Sphere();
  t.after(() => cover.dispose());
  let kept;
  for (const [turn, count] of [7, 2, 5, 3, 6, 4, 7].entries()) {
    const b = house(count * 4.8 + .1, { x: 30 * turn, z: -7, baseY: 3, yaw: .4 * turn, w: 12 + turn, d: 9 + turn });
    mounts.borrow(b); lean(b, .05 * turn);
    const mesh = floorsOf(b), { geometry } = mesh, { slabs } = loose(b), { position, normal, uv, coverOwner } = geometry.attributes;
    assert.equal(b.coreMesh.children.length, 2);
    assert.equal(b.coreMesh.visible, false, '덜 부서진 집의 심은 감춘다');
    assert.deepEqual([slabs.length, geometry.drawRange.start, geometry.drawRange.count], [count, 0, count * 36]);
    assert.equal(mesh.material, rubbleMat); assert.equal(mesh.frustumCulled, true); assert.equal(mesh.castShadow, false);
    kept ??= [geometry, position.array, coverOwner, geometry.boundingBox, geometry.boundingSphere];
    assert.ok([geometry, position.array, coverOwner, geometry.boundingBox, geometry.boundingSphere].every((each, i) => each === kept[i]), '빌릴 때 새로 만들지 않는다');
    const box = new T.Box3();
    for (const [s, slab] of slabs.entries()) {
      for (let v = 0; v < 24; v++) {
        a.fromBufferAttribute(position, s * 24 + v); c.fromBufferAttribute(unit.attributes.position, v).multiply(slab.scale).add(slab.position);
        box.expandByPoint(c);
        assert.ok(a.distanceTo(c) < 1e-5);
        assert.ok(a.applyMatrix4(mesh.matrixWorld).distanceTo(c.fromBufferAttribute(unit.attributes.position, v).applyMatrix4(slab.matrixWorld)) < 1e-4, '기운 집에서도 같은 자리다');
      }
      assert.deepEqual(normal.array.slice(s * 72, s * 72 + 72), unit.attributes.normal.array);
      assert.deepEqual(uv.array.slice(s * 48, s * 48 + 48), unit.attributes.uv.array);
      assert.deepEqual(Array.from(geometry.index.array.slice(s * 36, s * 36 + 36)), Array.from(unit.index.array, i => i + s * 24));
      ball.copy(unit.boundingSphere).applyMatrix4(slab.matrixWorld);
      const whole = geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
      assert.ok(whole.center.distanceTo(ball.center) + ball.radius <= whole.radius + 1e-6, '묶음의 공이 낱장의 공을 모두 담는다');
    }
    assert.ok(geometry.boundingBox.min.distanceTo(box.min) < 1e-5 && geometry.boundingBox.max.distanceTo(box.max) < 1e-5);
    cover.add(b.group, true, tile, 'house ' + turn);
    const owner = tile.coverOwners.get('house ' + turn);
    assert.ok(owner > 0 && coverOwner.array.subarray(0, count * 24).every(value => value === owner), '그리는 정점은 모두 이 집의 가림 번호다');
    mounts.giveBack(b);
    assert.equal(geometry.drawRange.count, 0);
  }
  cover.release(tile);
});

test('로딩과 빌리기는 낱장일 때와 같은 수의 난수를 쓴다', t => {
  const plain = Math.random;
  let used = 0;
  t.after(() => { Math.random = plain; });
  Math.random = () => { used++; return plain(); };
  const mounts = ruinMounts(() => {}), closers = [];
  mounts.reserve({ defer: each => closers.push(each) }, () => {});
  // 한 벌에 무리 셋, 층 일곱, 기둥, 바닥판 일곱, 상자 도형 하나에 공용 상자 하나가 더해졌다. 번호 하나에 난수 넷을 쓴다.
  assert.equal(used, (48 * 19 + 1) * 4);
  used = 0;
  mounts.borrow(house(25));
  assert.equal(used, (4 + 5) * 4);
  for (const each of closers) each();
});

test('화면 밖, 끝, 가림, 원, 거울, 단계가 낱장과 판마다 같다', t => {
  const camera = new T.PerspectiveCamera(44, 1440 / height, .5, 9500), above = new T.OrthographicCamera(-30, 30, 20, -20, .1, 500), mirror = new T.PerspectiveCamera(44, 1440 / height, .5, 9500);
  const reach = 260, within = ([west, north, east, south]) => Math.hypot(Math.max(west - camera.position.x, 0, camera.position.x - east), Math.max(north - camera.position.z, 0, camera.position.z - south)) < reach;
  const { mounts, spans, send } = yard(t, within);
  t.after(() => drawBuildingCover(camera, new Float64Array(7), 0));
  camera.layers.enable(detailLayer);
  Object.assign(mirror.userData, { mirror: drawRules(options).reach.mirror, waterY: 20, mirrorEnd: 150 });
  let seed = 7, seconds = 1, some = 0, none = 0, mixed = 0;
  const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647, levels = new Set();
  for (const [h, turn] of [[45, .12], [10, 0], [26, -.2], [60, .25]]) {
    const b = house(h, { yaw: roll() * 3 }); mounts.borrow(b); lean(b, turn);
    const { core, slabs } = loose(b), mesh = floorsOf(b);
    spans.attach(core);
    const compare = (eye, name) => {
      const together = send(mesh, eye).flatMap(([level, start, count]) => Array.from({ length: count / 36 }, (_, i) => `${start / 36 + i} ${level}`)).sort();
      const apart = slabs.flatMap((slab, i) => send(slab, eye).map(([level]) => `${i} ${level}`));
      assert.deepEqual(together, apart, name);
      if (apart.length && apart.length < slabs.length) some++; else if (!apart.length) none++;
      const own = new Set(apart.map(each => each.split(' ')[1]));
      if (own.size > 1) mixed++;
      for (const level of own) levels.add(level);
    };
    for (let i = 0; i < 400; i++) {
      const away = i % 4 ? 12 + roll() * 270 : 186 + roll() * 28, bearing = roll() * 7;
      camera.position.set(Math.cos(bearing) * away, 1 + roll() * 40, Math.sin(bearing) * away);
      camera.lookAt((roll() - .5) * away, roll() * h * 1.4, (roll() - .5) * away); camera.updateMatrixWorld();
      setRing(camera, 200, 560, seconds += .01);
      const x = camera.position.x / 2, z = camera.position.z / 2, across = Math.sin(bearing) * 90, along = -Math.cos(bearing) * 90;
      drawBuildingCover(camera, new Float64Array([0, x - across, z - along, x + across, z + along, -30, 5 + roll() * 20]), i % 3 ? 0 : 7);
      openStages(camera, height, options);
      compare(camera, `본 화면 ${h}m ${i}`);
      mirror.position.copy(camera.position); mirror.quaternion.copy(camera.quaternion); mirror.updateMatrixWorld();
      compare(mirror, `거울 ${h}m ${i}`);
      above.position.set(roll() * 40 - 20, 200, roll() * 40 - 20); above.lookAt(above.position.x + 1, 0, above.position.z); above.updateMatrixWorld();
      compare(above, `위 ${h}m ${i}`);
    }
    mounts.giveBack(b);
    assert.deepEqual(send(mesh, camera), [], '돌려준 도형은 보내지 않는다');
  }
  assert.deepEqual([...levels].sort(), ['0', '1', '2', '원'], '네 상태를 모두 지났다');
  assert.ok(some && none && mixed, `일부만 ${some}, 하나도 없음 ${none}, 섞임 ${mixed}`);
});

test('같은 상태의 판은 명령 하나로 나가고, 낮은 건물에 가린 아래 판은 빠진다', t => {
  const { mounts, send } = yard(t), camera = new T.PerspectiveCamera(44, 1440 / height, .5, 9500), b = house(45, { z: -120 });
  resetRing(); camera.position.set(0, 5, 0); camera.updateMatrixWorld();
  mounts.borrow(b); b.group.updateMatrixWorld(true);
  openStages(camera, height, options);
  assert.deepEqual(send(floorsOf(b), camera), [[2, 0, 7 * 36]]);
  drawBuildingCover(camera, new Float64Array([0, -60, -60, 60, -60, -10, 14]), 7); t.after(() => drawBuildingCover(camera, new Float64Array(7), 0));
  const sent = send(floorsOf(b), camera);
  assert.equal(sent.length, 1);
  assert.ok(sent[0][1] > 0 && sent[0][1] + sent[0][2] === 7 * 36, JSON.stringify(sent));
});

test('셰이더를 준비하는 삼각형 하나는 고르지 않고 그대로 그리고, 준비 뒤의 짧은 구간은 고른다', t => {
  const { mounts, send } = yard(t), camera = new T.PerspectiveCamera(44, 1440 / height, .5, 9500), b = house(12, { z: -120 });
  resetRing(); camera.position.set(0, 5, 0); camera.updateMatrixWorld();
  mounts.borrow(b); b.group.updateMatrixWorld(true);
  const mesh = floorsOf(b), { start, count } = mesh.geometry.drawRange;
  openStages(camera, height, options);
  mesh.geometry.setDrawRange(start, 3);
  assert.deepEqual(send(mesh, camera), [[0, 0, 3]]);
  mesh.geometry.setDrawRange(start, count);
  assert.deepEqual(send(mesh, camera), [[2, 0, 2 * 36]]);
  assert.equal(Object.hasOwn(mesh, 'onBeforeShadow'), false, '심은 그림자를 드리우지 않는다');
});
