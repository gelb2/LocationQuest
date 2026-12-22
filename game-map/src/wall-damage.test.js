// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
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

test('벽에 붙인 금은 조각을 떠났다가 돌아와도 자리를 지키며 이미 재사용한 금은 가져오지 않는다', () => {
  const slot = new Group(), other = new Group(), cracks = wallCracks([slot, other]);
  const old = house('1|a'), next = house('2|a'), restored = house('1|a');
  cracks.take(old, 0);
  cracks.take(old, 1).position.set(-4, 2, 8);
  cracks.leave(old);
  assert.equal(slot.parent, null);
  assert.equal(other.parent, null);
  assert.equal(cracks.take(next, 1), slot);
  cracks.open(restored);
  assert.equal(slot.parent, next.tiers[1].grp);
  assert.equal(other.parent, restored.tiers[1].grp);
  assert.deepEqual(other.position.toArray(), [-4, 2, 8]);
  cracks.clear();
  cracks.open(restored);
  assert.equal(slot.parent, null);
  assert.equal(other.parent, null);
});
