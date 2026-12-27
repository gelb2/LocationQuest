// 정본: [유닛의 그림자](../../design/BATTLE-CANON.md#유닛의-그림자)
// 내 전차, 호위전차, 부포, 강하 컨테이너의 그림자 도형이 모형의 그림자와 같은지, 서 있는 것만 한 번씩 드리우는지 본다.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';
import made from './battle/shadow-own.json' with { type: 'json' };
import { compare } from '../../game-mode/tools/unit-factory/shades/shrink.mjs';
import { unpack } from '../../game-mode/tools/unit-factory/shades/make.mjs';
import { shades } from './shared/draw-rules.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { camera, drawn, scene } = await import('./battle/scene.js'), { ownShades } = await import('./battle/shadow-own.js'), { openEscort } = await import('./battle/escort.js'), { fuseTank } = await import('./battle/units.js');
const { openShadowSight } = await import('./battle/shadow-sight.js'), hull = await import('../../game-mode/src/tank/hull.js'), { weaponModules } = await import('../../game-mode/src/tank/modules.js'), { SECONDARY_IDS } = await import('../../game-mode/src/weapons/catalog.js');
const { own, facesOf, viewsOf } = await import('../../game-mode/tools/unit-factory/shades/own.mjs');
// 게임을 불러 읽는 준비가 대신 세운 장면에 단 것을 전투의 장면으로 옮긴다.
for (const root of [hull.tankRoot, ...weaponModules.filter(({ parent }) => parent?.isScene)]) scene.draw(root);
const models = own(), gone = [], lifetime = { defer: run => gone.push(run) };
after(() => { for (const run of gone.reverse()) run(); });

test('지어 둔 도형의 그림자는 지금 모형의 그림자와 같다', () => {
  assert.deepEqual(Object.keys(made).sort(), ['tank', 'escort', 'pod', 'door', ...SECONDARY_IDS].sort());
  const off = [];
  after(() => console.log('도형마다 세모 수와 다른 칸의 몫(%)', off.join(', ')));
  for (const [id, [bones, most, few, skip]] of Object.entries(models)) {
    const { names, faces } = facesOf(bones, { skip }), views = viewsOf(bones), body = few === shades.far;
    assert.deepEqual(made[id].bones, names);
    // 부포는 작아서 그림자가 몇 칸뿐이다. 한 칸의 차이가 크게 나온다.
    for (const [part, texel, count, limit] of [['near', .127, most, body ? .04 : .1], ['far', .273, few, body ? .05 : .2]]) {
      const shape = unpack(made[id][part]), picture = compare(faces, views, texel);
      picture.change([], shape);
      off.push([id, part, shape.length, Math.round(picture.share() * 1000) / 10].join(' '));
      assert.ok(shape.length <= count, `${id} ${part} 의 세모 ${shape.length}개`);
      assert.ok(picture.share() < limit, `${id} ${part} 의 그림자가 모형과 ${(picture.share() * 100).toFixed(1)}% 다르다. 모형을 고쳤으면 도형을 다시 짓는다(game-mode/README.md#그림자-도형)`);
    }
  }
});

test('서 있는 것만 한 줄씩 드리우고, 먼 그림자에서는 모두 한 번에 그린다', () => {
  let ahead;
  const sight = openShadowSight(), casts = ownShades({ camera, scene, shadows: { ahead(call) { ahead = call; return () => { ahead = undefined; }; } }, lifetime });
  fuseTank();
  for (const root of [hull.tankRoot, ...weaponModules]) root.traverse(object => assert.ok(!object.castShadow && !object.userData.shadowOnly, '원래 도형도 그림자를 드리운다: ' + object.name));
  const escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime }), { tanks, drop: { pods } } = escort;
  casts.join(escort);
  assert.ok(escort.draw.meshes.every(({ name }) => !name.includes('shadow')));
  camera.position.set(0, 60, 60); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const cast = half => {
    const sun = new T.OrthographicCamera(-half, half, half, -half, 1, 4000);
    sun.position.set(300, 900, 200); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
    for (const root of [...tanks.map(({ root }) => root), ...pods.flatMap(({ root, frontDoor }) => [root, frontDoor])]) root.updateMatrixWorld(true);
    drawn.begin();
    const listed = scene.children.filter(mesh => mesh.userData.shadowOnly);
    sight.take(camera, sun, 2048); ahead(sight);
    drawn.end();
    const lists = [...casts.near, casts.far];
    assert.equal(listed.length, lists.length, '그릴 목록에 다섯 묶음이 모두 든다');
    assert.deepEqual(lists.map(({ meshes: [mesh] }) => mesh.visible), lists.map(({ count }) => count > 0));
    return lists.map(({ count }) => count);
  };
  const guns = weaponModules.filter(module => { let up = module; while (up !== scene && up?.visible) up = up.parent; return up === scene; }).length;
  assert.deepEqual(cast(130), [1, 0, 0, guns, 0]);
  tanks.forEach(({ root }, i) => { root.visible = true; root.position.set(i * 12 - 18, 0, -14); });
  pods.forEach(({ root, frontDoor }, i) => { root.visible = frontDoor.visible = true; root.position.set(i * 12 - 18, 0, 14); frontDoor.position.set(i * 12 - 18, 0, 20); });
  const armed = tanks.filter(({ slotMod }) => slotMod).length;
  assert.deepEqual(cast(130), [1, 4, 4, guns + armed + 4, 0]);
  assert.deepEqual(cast(280), [0, 0, 0, 0, 1 + 4 + 4 + guns + armed + 4]);
  // 표에 옮긴 자리로 셰이더가 놓는 정점은 무리의 행렬로 옮긴 것과 같다.
  cast(130);
  const [{ place: { array }, meshes: [{ geometry, material: { uniforms: { poses, shapes } } }] }] = casts.near, { data, width } = poses.value.image, { data: cells } = shapes.value.image, p = new T.Vector3(), q = new T.Vector3();
  const objects = casts.casters[0].bones, tail = made.tank.near.tri.length;
  for (let i = 0; i < tail; i++) {
    const at = i * 4, line = (array[0] * width + 1 + 3 * cells[at + 3]) * 4;
    p.set(cells[at], cells[at + 1], cells[at + 2]).multiplyScalar(.01);
    q.set(...[0, 1, 2].map(k => data[line + k * 4] * p.x + data[line + k * 4 + 1] * p.y + data[line + k * 4 + 2] * p.z + data[line + k * 4 + 3])).applyMatrix4(casts.group.matrixWorld);
    assert.ok(q.distanceTo(p.applyMatrix4(objects[cells[at + 3]].matrixWorld)) < 1e-3);
  }
  assert.ok(geometry.drawRange.count === tail);
  // 전투를 닫고 탐색으로 돌아가면 아무것도 드리우지 않는다.
  casts.group.visible = false; drawn.begin();
  assert.equal(scene.children.filter(mesh => mesh.userData.shadowOnly).length, 0);
  drawn.end(); casts.group.visible = true;
  // 화면에서 멀리 떨어진 그림자는 보내지 않는다.
  camera.position.set(3000, 30, 3000); camera.lookAt(6000, 0, 6000); camera.updateMatrixWorld();
  assert.deepEqual(cast(130), [0, 0, 0, 0, 0]);
});
