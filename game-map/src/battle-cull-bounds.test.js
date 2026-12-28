// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 매 장 모양이 바뀌는 궤도판, 조준선, 건카메라의 그림이 실제로 그리는 범위로 화면 밖을 거르는지, 그림자는 남는지 본다. 그리는 것은 진짜 three.js 다.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as T from 'three';
import { fleet, game, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';

const { unitShadows } = await import('./battle/shadow.js'), { sightPool } = await import('./battle/sight-pool.js'), { gunSet } = await import('./battle/gun-camera/set.js'), { gunSubjects } = await import('./battle/gun-camera/subjects.js'), { gunDetail } = await import('./battle/unit-copy.js');
const { castManyLayer, unitLayer } = await import('./shared/unit-layers.js'), { depthOnly } = await import('./world-real/depth-target.js');
const { trackShoeMesh, steeringPolicy } = game, { turnTracks } = await mode('tank/tracks.js'), { buildEscortTankMesh } = await mode('escort/mesh.js'), { buildUnit, layShoes } = await mode('enemies/factory/unit.js'), { fcsLine, stretch } = await mode('enemies/fcs-line.js');

/** 궤도를 `steps` 번 나눠 굴리며 모든 판의 꼭짓점이 공 안에 드는지 보고, 공이 얼마나 빈틈없는지 준다. */
function rolled(name, mesh, roll, steps = 60) {
  const ball = mesh.boundingSphere, first = ball?.clone(), { position } = mesh.geometry.attributes, matrix = new T.Matrix4(), at = new T.Vector3();
  assert.ok(ball && ball.radius > 0, name + ': 만들 때 공을 넣는다');
  let farthest = 0;
  for (let step = 0; step < steps; step++) {
    roll(step);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      for (let k = 0; k < position.count; k += 3) farthest = Math.max(farthest, at.fromBufferAttribute(position, k).applyMatrix4(matrix).distanceTo(ball.center));
    }
  }
  assert.ok(farthest <= ball.radius + 1e-4, `${name}: 판이 공 밖으로 ${farthest - ball.radius}m 나갔다`);
  assert.ok(ball.radius < farthest * 1.05, `${name}: 공이 필요한 것보다 ${ball.radius / farthest}배 크다`);
  assert.ok(mesh.boundingSphere === ball && ball.equals(first), name + ': 구르는 동안 다시 재지 않는다');
}

test('내 전차, 호위전차, 적의 궤도판은 어디까지 굴러가도 만들 때 넣은 공을 벗어나지 않는다', () => {
  rolled('내 전차', trackShoeMesh, step => { steeringPolicy.trackDistL = step * .37; steeringPolicy.trackDistR = -step * .61; turnTracks({ vL: 0, vR: 0 }, 0); });
  steeringPolicy.trackDistL = steeringPolicy.trackDistR = 0;
  const escort = buildEscortTankMesh();
  rolled('호위전차', escort.shoeMesh, step => escort.updateShoes(step * .29, -step * .43));
  // 고리는 기종마다 바퀴의 수와 크기로 만든다. 무거운 것과 가벼운 것에서 하나씩 본다.
  for (const kind of ['heavy', 'light']) {
    const [spec, unit] = fleet[kind].values().map(each => [each, buildUnit(kind, each)]).find(([, { track }]) => track);
    rolled(spec.id, unit.trackShoeMesh, step => layShoes(unit.track, unit.trackShoeMesh, step * unit.track.loop.length / 13), 13);
    // 전투에 서는 것은 사본이다. 사본도 제 공을 갖고 온다.
    const copy = unit.trackShoeMesh.clone();
    assert.ok(copy.boundingSphere !== unit.trackShoeMesh.boundingSphere && copy.boundingSphere.equals(unit.trackShoeMesh.boundingSphere));
  }
});

/** 해와 본 화면이 있는 진짜 렌더러. `frame()` 은 그 장에 그림자(shade)와 본 화면(seen)으로 그렸는지를 준다. */
function yard(t) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), units = new T.Group(), sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(44, 1, .5, 900);
  renderer.shadowMap.enabled = true;
  sun.castShadow = true; sun.position.set(-60, 60, 0); sun.shadow.mapSize.set(16, 16);
  // 지도의 해와 같이 깊이만 담는 그림자 맵(world-real/lighting.js)이다.
  const map = sun.shadow.map = new T.WebGLRenderTarget(16, 16, { format: T.RedFormat });
  map.depthTexture = Object.assign(new T.DepthTexture(16, 16, T.UnsignedShortType), { compareFunction: T.LessEqualCompare });
  depthOnly(renderer, map);
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 300 });
  sun.shadow.camera.updateProjectionMatrix();
  camera.layers.enable(unitLayer);
  scene.add(sun, sun.target, units);
  scene.updateMatrixWorld();
  const shadows = unitShadows(renderer, sun, units, camera);
  t.after(() => { shadows.dispose(); renderer.dispose(); });
  return {
    units, camera,
    frame() {
      const sent = { shade: false, seen: false }, plain = renderer.renderBufferDirect;
      renderer.renderBufferDirect = function (from, map, geometry, material, object, group) {
        if (units.getObjectById(object.id)) sent[material.isMeshDepthMaterial ? 'shade' : 'seen'] = true;
        return plain.call(this, from, map, geometry, material, object, group);
      };
      shadows.moved();
      renderer.shadowMap.needsUpdate = true;
      scene.updateMatrixWorld();
      try { renderer.render(scene, camera); } finally { renderer.renderBufferDirect = plain; }
      return sent;
    },
  };
}

test('궤도가 화면 밖에 있으면 그리지 않고, 그림자는 해의 카메라에 드는 동안 화면 밖에서도 진다', t => {
  const { units, camera, frame } = yard(t), root = new T.Group();
  const shoes = new T.InstancedMesh(trackShoeMesh.geometry, new T.MeshStandardMaterial(), trackShoeMesh.count);
  shoes.instanceMatrix.array.set(trackShoeMesh.instanceMatrix.array); shoes.boundingSphere = trackShoeMesh.boundingSphere.clone();
  shoes.castShadow = true; shoes.layers.set(unitLayer); shoes.layers.enable(castManyLayer);
  units.add(root.add(shoes));
  camera.position.set(0, 4, 40); camera.lookAt(0, 0, 0);
  assert.deepEqual(frame(), { shade: true, seen: true });
  // 화면 왼쪽 밖에 섰다. 해가 왼쪽에서 비쳐 그림자는 오른쪽, 화면 안으로 뻗는다.
  root.position.x = -36;
  assert.deepEqual(frame(), { shade: true, seen: false }, '몸은 화면 밖이고 그림자만 화면에 든다');
  root.position.x = -700;
  assert.deepEqual(frame(), { shade: false, seen: false }, '그림자도 닿지 않는 곳');
  root.position.x = 0; root.rotation.y = 1.3;
  assert.deepEqual(frame(), { shade: true, seen: true });
});

test('조준선은 끝점과 함께 공을 적어, 두 끝이 모두 화면 밖이어도 화면을 가로지르면 그리고 벗어나면 뺀다', t => {
  const { units, camera, frame } = yard(t), line = fcsLine(0xff0000), { boundingSphere: ball } = line.geometry;
  assert.equal(line.visible, false);
  line.layers.set(unitLayer); units.add(line);
  camera.position.set(0, 0, 40); camera.lookAt(0, 0, 0);
  const drawn = (from, to) => { stretch(line, new T.Vector3(...from), new T.Vector3(...to)); return frame().seen; };
  assert.equal(drawn([-5, 0, 0], [5, 0, 0]), true);
  assert.equal(drawn([-200, 0, 0], [200, 0, 0]), true, '가로지르는 선');
  assert.equal(drawn([-5, 0, 90], [5, 0, 140]), false, '카메라 뒤의 선');
  assert.equal(drawn([-2, 1, 0], [3, 0, 4]), true, '되돌아온 선');
  assert.ok(line.geometry.boundingSphere === ball, '공은 하나를 계속 쓴다');
  assert.deepEqual([ball.center.toArray(), ball.radius], [[.5, .5, 2], Math.hypot(5, 1, 4) / 2]);
  assert.deepEqual([...line.geometry.attributes.position.array], [-2, 1, 0, 3, 0, 4]);
});

test('건카메라의 그림은 빌려 온 물체의 공으로 거르고, 앞서 빌렸던 물체의 공은 남지 않는다', () => {
  const parent = new T.Group(), pool = sightPool(parent, new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()), 2, 1), look = new T.PerspectiveCamera(36, 1, .2, 420), frustum = new T.Frustum();
  look.updateMatrixWorld(); frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(look.projectionMatrix, look.matrixWorldInverse));
  const shoes = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 3), sees = mesh => mesh.intersectsFrustum(frustum);
  for (let i = 0; i < 3; i++) shoes.setMatrixAt(i, new T.Matrix4().makeTranslation(i * 4, 0, 0));
  shoes.position.set(-4, 0, -30); shoes.updateMatrixWorld();
  // 아직 재지 않은 물체는 풀이 갖고 있던 공에 재고, 원래 물체는 건드리지 않는다.
  const picture = pool.select(shoes), { boundingSphere: ball } = picture;
  assert.equal(shoes.boundingSphere, null); assert.ok(sees(picture)); assert.ok(ball.radius > 4 && ball.radius < 6);
  pool.hide();
  // 만들 때 넣은 공(궤도)은 그대로 옮긴다.
  shoes.boundingSphere = new T.Sphere(new T.Vector3(1, 2, 3), 9);
  assert.ok(pool.select(shoes) === picture && picture.boundingSphere === ball && ball.equals(shoes.boundingSphere) && ball !== shoes.boundingSphere);
  pool.hide();
  shoes.position.z = 60; shoes.updateMatrixWorld();
  assert.ok(!sees(pool.select(shoes)), '카메라 뒤의 물체');
  // 가까운 단계의 도형으로 그리면 그 도형으로 잰다.
  pool.hide();
  const near = new T.BoxGeometry(2, 2, 2), wide = pool.select(shoes, { levels: [near], incoming: null });
  assert.ok(wide.geometry === near && ball.radius > 5.4 && ball.radius < 6);
  const flame = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial()); flame.boundingSphere = new T.Sphere(new T.Vector3(0, 0, -50), 1);
  const one = pool.select(flame); assert.ok(sees(one)); pool.hide();
  const plain = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()); plain.position.z = -5; plain.updateMatrixWorld();
  assert.ok(pool.select(plain) === one && one.boundingSphere === undefined && sees(one), '보통 메시는 도형의 공을 쓴다');
});

test('적 20기가 200m 옮겨 간 뒤에도 건카메라는 표적의 조각을 하나도 빠뜨리지 않는다', async t => {
  const list = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec }))).slice(0, 20), made = await stockAll({ list });
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), main = new T.PerspectiveCamera(), idle = () => new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const { field } = game, { height } = field, set = gunSet(main), flame = idle(), sprite = idle(), subjects = gunSubjects(set, flame, sprite), enemies = new T.Scene();
  field.height = () => 0; flame.visible = sprite.visible = false;
  set.scene.add(subjects.group);
  t.after(() => { field.height = height; set.dispose(); renderer.dispose(); made.dispose(); });
  const units = list.map(({ kind, spec }) => { const unit = Object.assign(game.late.takeUnit(kind, spec), { kind: kind === 'jet' ? 'air' : kind }); enemies.add(unit.root); unit.root.visible = true; return unit; });
  /** 표적 하나를 찍어 [three.js 가 보낸 것, 고른 조각 모두]의 드로우콜과 삼각형을 준다. 화면 밖 판정을 끄던 때에는 고른 조각을 모두 보냈다. */
  function photograph(target) {
    subjects.placeTarget({ target, phase: 'live' });
    set.frame(target);
    const chosen = subjects.group.children.filter(({ visible }) => visible), each = ({ geometry: { index, attributes, drawRange }, count = 1 }) => Math.min(index?.count ?? attributes.position.count, drawRange.count) / 3 * count;
    renderer.info.reset();
    set.ground.visible = false;
    try { renderer.render(set.scene, set.camera); } finally { subjects.hide(); set.ground.visible = true; }
    return [[renderer.info.render.calls, renderer.info.render.triangles], [chosen.length, chosen.reduce((sum, mesh) => sum + each(mesh), 0)]];
  }
  const stand = (x, z) => units.forEach(({ root, turretGrp }, i) => { root.position.set(x + i * 14, i % 5, z - i * 9); root.rotation.y = i * .7 + x; if (turretGrp) turretGrp.rotation.y = x / 90; root.updateMatrixWorld(true); });
  const seen = [];
  // 옮겨 가는 동안 궤도가 구르고, 멀어져 낮은 단계의 도형으로 바뀐다. 건카메라는 언제나 가까운 단계로 찍는다.
  for (const [x, z, level] of [[-60, -40, 0], [140, -40, 0], [140, -240, 2]]) {
    stand(x, z);
    for (const { root, track, trackShoeMesh } of units) {
      if (track && trackShoeMesh) layShoes(track, trackShoeMesh, x / 7);
      root.traverse(mesh => { const levels = gunDetail(mesh)?.levels; if (levels) mesh.geometry = levels[level] ?? levels[0]; });
    }
    main.position.set(x + 20, 25, z + 90);
    // 게임은 표적을 찍기 전에 본 화면에서 적을 그린다. 공은 그때 처음 잰다.
    main.lookAt(x + 100, 0, z - 80); renderer.render(enemies, main);
    units.forEach((unit, i) => { const [sent, chosen] = photograph(unit); assert.deepEqual(sent, chosen, `${list[i].spec.id} ${x}, ${z}`); (seen[i] ??= []).push(sent[1]); });
  }
  assert.ok(seen.every(([first, ...rest]) => first > 500 && rest.every(n => n === first)), '옮겨 가도 보내는 삼각형이 같다: ' + JSON.stringify(seen));
  assert.ok(units.filter(({ trackShoeMesh }) => trackShoeMesh).length > 4);
});
