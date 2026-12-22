// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { weaveQueue } from './battle/weave-queue.js';

function setup() {
  let clock = 0;
  const woven = [], done = [];
  const queue = weaveQueue(batch => {
    batch.traverse(object => { woven.push(object.name); clock += 1; });
    return new Promise(resolve => done.push(resolve));
  }, () => clock);
  const part = names => { const group = new Group(); for (const name of names) { const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); mesh.name = name; group.add(mesh); } return group; };
  return { queue, woven, done, part, settle: async () => { done.splice(0).forEach(resolve => resolve()); await null; await null; } };
}

test('새 조각의 셰이더를 기한만큼씩 나눠 엮고, 다 준비된 뒤에 보인다', async () => {
  const { queue, woven, part, settle } = setup(), group = part(['a', 'b', 'c', 'd', 'e']);
  queue.hold({ state: 'built' }, group);
  assert.equal(group.visible, false);
  queue.advance(2);
  assert.deepEqual(woven, ['a', 'b']);
  await settle();
  assert.equal(group.visible, false, '남은 물체가 있는데 보였다');
  queue.advance(2); queue.advance(2);
  assert.deepEqual(woven, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(group.visible, false, '셰이더가 준비되기 전에 보였다');
  await settle();
  assert.equal(group.visible, true);
  assert.equal(queue.length, 0);
});

test('이미 엮은 재질만 쓰는 조각은 숨기지 않고, 인스턴스는 따로 엮는다', () => {
  const { queue, woven, part } = setup(), first = part(['a']), { material, geometry } = first.children[0];
  queue.hold({ state: 'built' }, first);
  queue.advance(9);
  const again = new Group().add(new Mesh(geometry, material));
  queue.hold({ state: 'built' }, again);
  assert.equal(again.visible, true);
  const many = new InstancedMesh(geometry, material, 2);
  many.name = 'many';
  queue.hold({ state: 'built' }, new Group().add(many));
  queue.advance(9);
  assert.deepEqual(woven, ['a', 'many']);
});

test('떠난 조각은 건너뛰고, 버퍼를 보내는 중이면 숨긴 채 두며, 전투가 끝나면 모두 보인다', async () => {
  const { queue, woven, part, settle } = setup(), gone = part(['x']), sending = part(['y']), left = part(['z']);
  queue.hold({ state: 'gone' }, gone);
  sending.userData.sending = true;
  queue.hold({ state: 'built' }, sending);
  queue.advance(1);
  assert.deepEqual(woven, ['y']);
  await settle();
  assert.equal(sending.visible, false);
  queue.hold({ state: 'built' }, left);
  queue.close();
  assert.equal(left.visible, true);
});
