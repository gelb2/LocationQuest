// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { battlePresence } from './battle/presence.js';
import { weaveQueue } from './battle/weave-queue.js';

function setup() {
  let clock = 0;
  const woven = [], done = [];
  const queue = weaveQueue(batch => {
    batch.traverse(object => { woven.push(object.name); clock += 1; });
    return new Promise(resolve => done.push(resolve));
  }, () => clock);
  queue.open();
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

test('탐색 중에 들어온 조각은 숨기지 않는다. 전투에 들어가기 전에도, 나온 뒤에도 같다', () => {
  const { queue, part } = setup(), before = part(['a']), during = part(['b']), after = part(['c']);
  queue.close();
  queue.hold({ state: 'built' }, before);
  assert.equal(before.visible, true, '전투 전에 숨겼다');
  assert.equal(before.userData.weaving, undefined);
  queue.open();
  queue.hold({ state: 'built' }, during);
  assert.equal(during.visible, false);
  queue.close();
  assert.equal(during.visible, true, '전투가 물러났는데 숨어 있다');
  assert.equal(during.userData.weaving, undefined);
  queue.hold({ state: 'built' }, after);
  assert.equal(after.visible, true, '전투가 물러난 뒤에 숨겼다');
  queue.open();
  queue.hold({ state: 'built' }, part(['d']));
  assert.equal(queue.length, 1, '다시 투입한 전투가 새 조각을 줄에 세우지 않는다');
});

test('전투는 화면에 들어올 때 셰이더 줄을 열고 물러날 때 닫는다', async () => {
  const { queue, part } = setup(), solid = [{ visible: false }], drawn = [{ visible: false }];
  const presence = battlePresence({ weaveOpen: queue.open, weaveClose: queue.close }, solid, drawn), tile = part(['a']);
  presence.enter();
  assert.deepEqual([solid[0].visible, drawn[0].visible], [true, false], '그릴 것이 없는 풀까지 켰다');
  queue.hold({ state: 'built' }, tile);
  assert.equal(tile.visible, false, '전투 중에 줄을 세우지 않는다');
  drawn[0].visible = true;
  presence.leave();
  assert.deepEqual([solid[0].visible, drawn[0].visible, tile.visible], [false, false, true]);
  const later = part(['b']);
  queue.hold({ state: 'built' }, later);
  assert.equal(later.visible, true, '물러난 뒤에 숨겼다');
  const source = await readFile(new URL('./battle/index.js', import.meta.url), 'utf8');
  assert.match(source, /\n    enter\(\) \{\n\s*presence\.enter\(\);/);
  assert.match(source, /\n    dispose\(\) \{\n\s*presence\.leave\(\);/);
});
