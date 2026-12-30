// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three';
import { wallCracks, wallDamage } from './battle/wall-damage.js';

function house(key) {
  return { key, state: 'intact', hp: 150, maxHp: 150, damageStage: 0, pushed: 0, leanAngle: 0,
    targetLean: 0, leanAxis: new Vector3(1, 0, 0), tiers: [{ grp: new Group() }, { grp: new Group() }] };
}

test('떠난 건물의 체력과 기울기를 같은 조각의 새 건물에만 잇는다', () => {
  const walls = wallDamage();
  const old = house('-15_9|7');
  Object.assign(old, { hp: 29, damageStage: 2, pushed: 1.3, hold: 4, push: [.8, .6], targetLean: .11, leanAngle: .103 });
  old.leanAxis.set(-.6, 0, .8);
  walls.leave(old);
  old.hp = 0;
  old.push[0] = 0;
  old.leanAxis.set(1, 0, 0);
  assert.equal(walls.open(house('-16_9|7')), false);
  const current = house(old.key);
  assert.ok(walls.open(current));
  assert.notEqual(current.tiers[0].grp, old.tiers[0].grp);
  assert.equal(current.hp, 29);
  assert.equal(current.damageStage, 2);
  assert.equal(current.pushed, 1.3);
  assert.equal(current.hold, 4);
  assert.equal(current.targetLean, .11);
  assert.equal(current.leanAngle, .103);
  assert.deepEqual(current.push, [.8, .6]);
  assert.deepEqual(current.leanAxis.toArray(), [-.6, 0, .8]);
  assert.equal(walls.open(house(old.key)), false);
  current.hp = 4;
  walls.leave(current);
  walls.clear();
  assert.equal(walls.open(house(old.key)), false);
});

test('잔해와 온전한 건물은 별개로 다루고 첫 피격도 기억한다', () => {
  const marks = wallDamage(), b = house('1|a');
  marks.leave(b);
  assert.equal(marks.open(b), false);
  b.hp -= 1;
  marks.leave(b);
  assert.ok(marks.open(b));
  b.state = 'ruined';
  marks.leave(b);
  assert.equal(marks.open(b), false);
});

const drawn = count => new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial(), count);
function mounted(cracks, mesh) {
  const parent = new Group();
  let close;
  cracks.mount(parent, { defer(fn) { close = fn; } });
  return {
    check(mark, carrier) {
      parent.updateMatrixWorld();
      assert.equal(mesh.parent, parent);
      assert.equal(mark.visible, Boolean(carrier));
      if (carrier) {
        carrier.updateWorldMatrix(true, false);
        assert.deepEqual(mark.matrixWorld.elements, new Matrix4().multiplyMatrices(carrier.matrixWorld, mark.matrix).elements);
      }
    },
    close,
  };
}

test('벽에 붙인 금은 조각을 떠났다가 돌아와도 자리를 지키며 이미 재사용한 금은 가져오지 않는다', () => {
  const slot = new Group(), other = new Group(), mesh = drawn(2), cracks = wallCracks([slot, other], mesh);
  const { check, close } = mounted(cracks, mesh);
  const old = house('1|a'), next = house('2|a'), restored = house('1|a');
  old.tiers[1].grp.position.set(5, 4, 1);
  next.tiers[1].grp.position.set(12, 5, 2);
  restored.tiers[1].grp.rotation.z = .63;
  cracks.take(old, 0);
  cracks.take(old, 1).position.set(-4, 2, 8);
  check(slot, old.tiers[0].grp);
  check(other, old.tiers[1].grp);
  cracks.leave(old);
  check(slot);
  check(other);
  assert.equal(cracks.take(next, 1), slot);
  cracks.open(restored);
  check(slot, next.tiers[1].grp);
  check(other, restored.tiers[1].grp);
  assert.deepEqual(other.position.toArray(), [-4, 2, 8]);
  cracks.clear();
  cracks.open(restored);
  check(slot);
  check(other);
  assert.equal(cracks.counts().active, 0);
  assert.equal(cracks.take(next, 0), slot);
  check(slot, next.tiers[0].grp);
  close();
  assert.equal(mesh.parent, null);
});

test('가벼운 손상으로 생긴 금을 카메라가 돌아오거나 조각을 다시 열 때 복원한다', () => {
  const mark = new Group(), mesh = drawn(1), cracks = wallCracks([mark], mesh), walls = wallDamage();
  const { check, close } = mounted(cracks, mesh);
  const first = house('-12_-1|17');
  first.hp = 125;
  first.tiers[1].grp.position.set(-11, 8, 9);
  cracks.take(first, 1).position.set(3, 2, -5);
  check(mark, first.tiers[1].grp);
  cracks.leave(first);
  cracks.watch(first);
  assert.equal(cracks.nextVisible(() => false), undefined);
  check(mark);
  assert.equal(cracks.nextVisible(() => true), first);
  cracks.open(first);
  assert.equal(cracks.nextVisible(() => true), undefined);
  check(mark, first.tiers[1].grp);

  cracks.leave(first);
  cracks.watch(first);
  walls.leave(first);
  cracks.forget(first);
  assert.equal(cracks.nextVisible(() => true), undefined);
  const again = house(first.key);
  again.tiers[1].grp.position.set(27, 1, -11);
  again.tiers[1].grp.rotation.y = .3;
  assert.ok(walls.open(again));
  assert.equal(again.damageStage, 0);
  assert.equal(again.hp, 125);
  cracks.watch(again);
  assert.equal(cracks.nextVisible(() => true), again);
  cracks.open(again);
  check(mark, again.tiers[1].grp);
  assert.deepEqual(mark.position.toArray(), [3, 2, -5]);
  cracks.clear();
  check(mark);
  assert.equal(cracks.take(first, 0), mark);
  check(mark, first.tiers[0].grp);
  close();
  assert.equal(mesh.parent, null);
});

test('새 건물이 금을 빌리면 이전 주인의 마지막 금까지 넘어간 뒤에만 복원을 취소한다', () => {
  const cracks = wallCracks([new Group(), new Group()], drawn(2));
  const a = house('1|a'), b = house('2|a');
  cracks.take(a, 0);
  cracks.take(a, 1);
  cracks.leave(a);
  cracks.watch(a);
  cracks.take(b, 0);
  assert.equal(cracks.nextVisible(() => true), a);
  cracks.watch(a);
  cracks.take(b, 0);
  assert.equal(cracks.nextVisible(() => true), undefined);
  cracks.watch(a);
  assert.equal(cracks.nextVisible(() => true), undefined);
  cracks.leave(b);
  cracks.watch(b);
  cracks.clear();
  assert.equal(cracks.nextVisible(() => true), undefined);
});

test('지면이 아직 없는 조각의 금은 보류하고, 보이는 벽 한 채씩만 다시 나눈다', () => {
  const cracks = wallCracks([new Group(), new Group(), new Group()], drawn(3));
  const [a, b, c] = ['a', 'b', 'c'].map(house);
  for (const h of [a, b, c]) {
    h.tile = { state: 'building', group: new Group() };
    cracks.take(h, 0);
    cracks.leave(h);
    cracks.watch(h);
  }
  a.tile.group.visible = false;
  b.tile.state = 'gone';
  assert.equal(cracks.nextVisible(() => true), c);
  assert.equal(cracks.nextVisible(() => true), undefined);
  a.tile.group.visible = true;
  assert.equal(cracks.nextVisible(() => true), a);
  assert.equal(cracks.nextVisible(() => true), undefined);
});

test('금은 한 번에 그리고, 120m 밖과 화면 밖의 금은 보내지 않으며 먼 금부터 적는다', async () => {
  const { view } = await import('./render/effect-view.js');
  const { Frustum } = await import('three');
  const marks = Array.from({ length: 5 }, () => new Group()), mesh = drawn(5), cracks = wallCracks(marks, mesh);
  const { close } = mounted(cracks, mesh), b = house('1|a');
  [[0, 0, -30], [0, 0, -90], [0, 0, -60], [0, 0, -140], [200, 0, -30]].forEach(([x, y, z]) => { const mark = cracks.take(b, 0); mark.position.set(x, y, z); mark.scale.setScalar(6); });
  mesh.parent.updateMatrixWorld();
  const camera = new PerspectiveCamera(44, 1, .5, 1000);
  camera.updateMatrixWorld();
  const seen = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  view.look(camera, 663);
  try {
    assert.equal(mesh.intersectsFrustum(seen), true);
    assert.deepEqual(Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 14]), [-90, -60, -30]);
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld();
    view.look(camera, 663);
    assert.equal(mesh.intersectsFrustum(seen.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))), false);
    assert.equal(mesh.count, 0);
  } finally { view.rest(); close(); }
});
