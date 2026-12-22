// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { ReusePool } from '../../game-mode/src/reuse-pool.js';
import { createProjectilePool, projectileCapacity, releaseProjectileAt } from '../../game-mode/src/weapons/projectile-pool.js';
import { battleStorage } from './battle/storage.js';
import { journal } from './battle/argos/journal.js';

test('중간 반납 뒤 빈칸을 우선 쓰고, 가득 차면 가장 오래된 활성 칸만 덮는다', () => {
  for (const size of [1, 3, 16]) {
    const active = [], pool = new ReusePool(size, i => ({ i }), old => {
      assert.equal(old, active.shift());
      if (old.i % 2) pool.release(old);
    });
    for (let n = 0; n < 4000; ++n) {
      if (n % 4 === 3) {
        const index = Math.floor(active.length / 2);
        const [item] = active.splice(index, 1);
        assert.equal(pool.release(item), true);
        assert.equal(pool.release(item), false);
      }
      active.push(pool.dequeue());
      assert.equal(active.length, new Set(active).size);
      assert.equal(active[0], pool.items[pool.first]);
      assert.equal(active.length, pool.active);
    }
    pool.clear();
    assert.deepEqual(pool.counts(), { size, active: 0, peak: size, acquire: 4000, release: 4000, overflow: 3000 - size });
  }
});

test('8종이 가득 차도 기존 그룹·속도와 공격 순서를 보존하고 피격 이력을 지운다', () => {
  const scene = new T.Scene(), shots = [], shape = new T.Group();
  shape.add(new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()));
  const pool = createProjectilePool(scene, shots, () => shape);
  const total = Object.values(projectileCapacity).reduce((s, n) => s + n, 0);
  assert.equal(scene.children.length, total);
  assert.ok(scene.children.every(m => !m.visible));
  const pos = new T.Vector3(3, 4, 5), vel = new T.Vector3(4, -3, 0);
  const add = scene.add, remove = scene.remove;
  const clone = T.Object3D.prototype.clone, vector = T.Vector3.prototype.clone;
  const denied = () => assert.fail('발사 중 장면 변경 또는 복제');
  const fire = (kind, owner) => pool.fire(kind, pos, vel, !!owner, owner, -9.8, 3, owner, 'both', false);
  try {
    scene.add = scene.remove = T.Object3D.prototype.clone = T.Vector3.prototype.clone = denied;
    for (const [kind, size] of Object.entries(projectileCapacity)) {
      const first = fire(kind, { id: 1 }), before = first.vel;
      first.whizzed = true;
      first.nearest = 1;
      first.prevTargetDist = 10;
      first.age = 5;
      first.grp.rotation.x = .4;
      for (let n = 1; n < size; n++) fire(kind);
      const next = fire(kind, null);
      assert.equal(next, first);
      assert.equal(next.vel, before);
      assert.equal(next.whizzed, false);
      assert.equal(next.nearest, Infinity);
      assert.equal(next.prevTargetDist, null);
      assert.equal(next.owner, null);
      assert.equal(next.homingTarget, null);
      assert.equal(next.age, 0);
      assert.equal(next.speed, 5);
      assert.ok(next.grp.quaternion.w === 1 && next.grp.position.equals(pos) && next.vel.equals(vel));
      assert.equal(shots.at(-1), next);
    }
    assert.equal(shots.length, total);
    assert.equal(new Set(shots.map(s => s.grp)).size, total);
    for (const bin of Object.values(pool.inventory())) assert.equal(bin.overflow, 1);
    while (shots.length) releaseProjectileAt(shots, shots.length - 1);
    assert.ok(scene.children.every(m => !m.visible));
    assert.equal(scene.children.length, total);
    fire('main');
  } finally {
    scene.add = add; scene.remove = remove;
    T.Object3D.prototype.clone = clone; T.Vector3.prototype.clone = vector;
    pool.dispose(); pool.dispose();
  }
  assert.equal(scene.children.length, 0);
  assert.equal(shots.length, 0);
});

test('준비 실패·이전 세션 정리 때 다른 세션 발사체와 무관한 장면은 보존한다', () => {
  const scene = new T.Scene(), shape = new T.Group(), shots = [];
  scene.add(shape);
  const stock = () => createProjectilePool(scene, shots, () => shape, { main: 2 });
  const a = stock(), b = stock();
  const fire = pool => pool.fire('main', shape.position, shape.position, false, null, -1, 2, null, 'both');
  fire(a);
  const own = fire(b);
  assert.throws(() => createProjectilePool(scene, shots, k => {
    if (k === 'bad') throw new Error('원형 누락');
    return shape;
  }, { main: 3, bad: 2 }), /원형 누락/);
  a.dispose();
  assert.deepEqual(shots, [own]);
  assert.equal(scene.children.length, 3);
  b.dispose();
  assert.deepEqual(scene.children, [shape]);
});

test('연속 6천 회 변경에도 저장과 직렬화가 없고 일시정지에 최종 값만 저장한다', () => {
  let writes = 0, encoded = 0, count = 0, blocked = true;
  const data = new Map(), storage = battleStorage({
    getItem: key => data.get(key),
    setItem(key, value) { if (blocked) throw Error('저장 불가'); data.set(key, value); writes++; },
    removeItem(key) { data.delete(key); writes++; },
  });
  const history = journal(storage), encode = () => { encoded++; return String(count); };
  for (count = 0; count < 6000; count++) {
    storage.mark('hits', encode);
    history.append('log', String(count));
    storage.setItem('ratio', count);
  }
  assert.deepEqual([writes, encoded], [0, 0]);
  history.flush();
  assert.equal(writes, 0);
  storage.flush();
  assert.equal(storage.pending, 3);
  blocked = false;
  storage.flush();
  assert.equal(encoded, 2);
  assert.equal(data.get('hits'), '6000');
  assert.equal(data.get('ratio'), '5999');
  assert.equal(JSON.parse(data.get('lq:argos-journal')).log.at(-1), '5999');
  storage.flush();
  assert.equal(writes, 3);
});
