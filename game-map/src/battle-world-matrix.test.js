// 정본: [숨긴 풀](../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
// 게임이 만든 유닛을 움직이며, 고친 방식이 맞춘 세계 행렬을 자리·회전·크기에서 새로 셈한 값과 장마다 모든 보이는 물체에서 견준다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

// 빌드처럼 게임과 지도가 three.js 를 고친 한 벌을 함께 쓴다.
const hook = registerHooks({ resolve: (id, context, next) => id.endsWith('/compat/three.js') ? next(new URL('./render/three.js', import.meta.url).href, context) : next(id, context) });
const { game, done, closeEnemySession } = await loadGame();
test.after(closeEnemySession);
const { fuse, fusedMaterial } = await import('./render/merge.js'), { updateShown, walkShown, locate } = await import('./battle/shown.js');
done(); hook.deregister();
const { createEnemyMesh, buildFighterJetMesh } = game;

/** three.js 의 식 그대로 뿌리부터 셈한다. 멈춰 둔 표시(matrixAutoUpdate)도 믿지 않는다. 손으로 세계 행렬을 쓰는 물체(떨어진 포탑)만 적힌 값에서 잇는다. */
function expected(object, above) {
  if (!object.matrixWorldAutoUpdate) return object.matrixWorld.clone();
  const own = new T.Matrix4().compose(object.position, object.quaternion, object.scale);
  return above ? new T.Matrix4().multiplyMatrices(above, own) : own;
}
function compare(root, frame) {
  let seen = 0;
  (function walk(object, above) {
    if (!object.visible) return;
    const want = expected(object, above);
    for (let i = 0; i < 16; i++) assert.ok(object.matrixWorld.elements[i] === want.elements[i], `${frame}번째 장 ${object.name || object.type}: ${object.matrixWorld.elements[i]} ≠ ${want.elements[i]}`);
    seen++;
    for (const child of object.children) walk(child, want);
  })(root);
  return seen;
}

const parts = ['bodyPivot', 'turretGrp', 'barrelRecoilGrp', 'chinGunGrp', 'mainRotor', 'upperRotor', 'tailRotor'];
function field() {
  const scene = new T.Group(), units = new T.Group();
  scene.updateMatrixWorld = function (force) { walkShown(this, force); };
  units.updateMatrixWorld = updateShown;
  scene.add(units);
  return { scene, units };
}
function enlist(units, make) {
  const unit = make(), moves = new Set(parts.map(key => unit[key]).filter(Boolean));
  const made = fuse(unit.root, { moves, fused: fusedMaterial('시험', new T.MeshStandardMaterial()) });
  units.add(unit.root);
  return { unit, made };
}

test('포탑·주퇴·날개가 도는 유닛과 숨었다 나온 유닛의 세계 행렬이 새로 셈한 값과 같다', () => {
  const { scene, units } = field(), crew = [];
  for (const kind of ['heavy', 'light', 'air']) for (let tier = 0; tier < 3; tier++) crew.push(enlist(units, () => createEnemyMesh(kind, tier)));
  crew.push(enlist(units, () => buildFighterJetMesh(0)));
  assert.ok(crew.every(({ made }) => made.length && made.every(mesh => !mesh.matrixAutoUpdate)), '합친 메시는 스스로 셈하지 않는다');
  let most = 0;
  for (let frame = 0; frame < 160; frame++) {
    crew.forEach(({ unit, made }, i) => {
      const { root } = unit;
      // 멈춰 선 유닛, 달리는 유닛, 몇 장마다 숨는 유닛, 다른 단계의 모형으로 바뀌는 유닛을 함께 둔다.
      if (i % 4) { root.position.set(Math.sin(frame * .1 + i) * 40, i, frame * .3); root.rotation.set(.01 * i, frame * .02, 0); }
      root.visible = i % 3 !== 1 || frame % 11 > 4;
      made[0].visible = frame % 7 > 2 || i % 2 === 0;
      if (unit.turretGrp && frame % 3) unit.turretGrp.rotation.y = frame * .05 + i;
      if (unit.barrelRecoilGrp) unit.barrelRecoilGrp.position.z = frame % 20 < 6 ? -.1 * (frame % 20) : 0;
      if (unit.mainRotor) unit.mainRotor.rotation.y += .9;
      if (unit.tailRotor) unit.tailRotor.rotation.x += .7;
    });
    // 게임이 한 유닛의 세계 자리를 먼저 물어도 그 아래까지 맞는다.
    const asked = crew[frame % crew.length].unit; (asked.turretGrp ?? asked.root).getWorldPosition(new T.Vector3());
    if (frame === 90) units.position.x = 500; // 원점이 옮겨진다
    scene.updateMatrixWorld();
    most = Math.max(most, compare(scene, frame));
  }
  assert.ok(most > 60, `${most}개를 견줬다`);
});

test('떨어져 나간 포탑은 세계 좌표로 날고, 다른 무리로 옮겨도 자식까지 맞는다', () => {
  const { scene, units } = field(), rubble = new T.Group(); rubble.updateMatrixWorld = updateShown; scene.add(rubble);
  const { unit } = enlist(units, () => createEnemyMesh('heavy', 0)), turret = unit.turretGrp;
  unit.root.position.set(30, 0, 10); scene.updateMatrixWorld(); compare(scene, 0);
  rubble.add(turret); turret.matrixWorldAutoUpdate = false;
  for (let frame = 1; frame < 40; frame++) {
    turret.position.set(30, frame * .4, 10); turret.rotation.x = frame * .1;
    turret.updateMatrix(); turret.matrixWorld.copy(turret.matrix); turret.matrixWorldNeedsUpdate = true;
    scene.updateMatrixWorld();
    compare(scene, frame);
  }
  turret.matrixWorldAutoUpdate = true; unit.root.add(turret); turret.position.set(0, 1, 0);
  scene.updateMatrixWorld(); compare(scene, 40);
});

test('벽 조각 수백 장이 같은 층을 물어도 부모는 한 장에 한 번만 셈하고, 다음 장에는 새 자리를 읽는다', () => {
  const { scene, units } = field(), house = new T.Group(), floors = [0, 1, 2].map(y => { const floor = new T.Group(); floor.position.y = y * 3; house.add(floor); return floor; });
  const count = new Map(), watch = object => { const real = object.updateMatrix; object.updateMatrix = function () { count.set(this, (count.get(this) ?? 0) + 1); real.call(this); }; };
  const shells = Array.from({ length: 300 }, (_, i) => {
    const shell = new T.Group(); shell.matrixAutoUpdate = false; shell.add(new T.Mesh());
    shell.updateMatrixWorld = function () { const floor = floors[i % 3]; locate(floor); this.matrix.copy(floor.matrixWorld); T.Group.prototype.updateMatrixWorld.call(this, true); };
    units.add(shell);
    return shell;
  });
  scene.add(house);
  for (const object of [house, ...floors]) watch(object);
  for (let frame = 0; frame < 20; frame++) {
    house.position.x = frame; floors[1].rotation.z = frame * .02; floors[2].position.y = 6 - frame * .1; count.clear();
    scene.updateMatrixWorld();
    shells.forEach((shell, i) => {
      const want = new T.Matrix4().makeTranslation(frame, 0, 0).multiply(new T.Matrix4().compose(floors[i % 3].position, floors[i % 3].quaternion, floors[i % 3].scale));
      assert.deepEqual(shell.children[0].matrixWorld.elements, want.elements);
    });
    // 조각이 물을 때 한 번, 장면을 훑을 때 한 번이다.
    for (const object of [house, ...floors]) assert.ok(count.get(object) <= 2, `${count.get(object)}번`);
  }
  // 훑는 중이 아니면 늘 지금 자리를 준다.
  floors[0].position.x = 7; locate(floors[0]); assert.equal(floors[0].matrixWorld.elements[12], 19 + 7);
  floors[0].position.x = 8; locate(floors[0]); assert.equal(floors[0].matrixWorld.elements[12], 19 + 8);
});
