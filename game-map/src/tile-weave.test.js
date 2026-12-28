// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, BufferGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { shownParts } from './world-real/tile-shown.js';
import { weaveQueue } from './world-real/tile-weave.js';

function setup() {
  let clock = 0;
  const woven = [], done = [], hiding = shownParts();
  const queue = weaveQueue(batch => {
    batch.traverse(object => { woven.push(object.name); clock += 1; });
    return new Promise(resolve => done.push(resolve));
  }, hiding, () => clock);
  const part = names => { const group = new Group(); for (const name of names) { const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); mesh.name = name; group.add(mesh); } return group; };
  return { queue, hiding, woven, done, part, settle: async () => { done.splice(0).forEach(resolve => resolve()); await null; await null; } };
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
  assert.equal(queue.hidden, 0);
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

test('떠난 조각은 건너뛰고, 버퍼를 보내는 중이면 셰이더가 준비돼도 숨긴 채 둔다', async () => {
  const { queue, hiding, woven, part, settle } = setup(), gone = part(['x']), sending = part(['y']);
  queue.hold({ state: 'gone' }, gone);
  queue.hold({ state: 'built' }, sending);
  hiding.hold(sending, 'sending');
  assert.equal(queue.hidden, 2);
  queue.advance(1);
  assert.deepEqual(woven, ['y']);
  await settle();
  assert.equal(queue.hidden, 0);
  assert.equal(sending.visible, false);
  hiding.free(sending, 'sending');
  assert.equal(sending.visible, true);
});

test('막 뒤에서 장면 전체를 준비하면 기다리던 묶음을 모두 보이고, 늦게 온 완료가 다시 세지 않는다', async () => {
  const { queue, part, settle } = setup(), half = part(['a', 'b', 'c']), left = part(['d']);
  queue.hold({ state: 'built' }, half);
  queue.hold({ state: 'built' }, left);
  queue.advance(1);
  queue.release();
  assert.deepEqual([half.visible, left.visible, queue.hidden], [true, true, 0]);
  await settle();
  assert.equal(queue.hidden, 0);
});

test('묶음은 숨길 까닭이 모두 풀려야 보인다', () => {
  const { hold, free, put } = shownParts(), group = new Group();
  free(group, 'sending');
  assert.equal(group.visible, true);
  hold(group, 'warming');
  assert.equal(put(group, 'far', false), false, '가까워졌다고 준비 중인 묶음을 켰다');
  assert.equal(put(group, 'far', true), false);
  free(group, 'warming');
  assert.equal(group.visible, false, '먼 차를 켰다');
  assert.equal(put(group, 'far', false), true);
});

test('공용 지도가 탐색·전투·비행의 프레임마다 줄을 엮고, 숨은 묶음이 남으면 그림을 이어 그린다', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const world = await read('./world-real/tile-world.js'), between = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
  const update = between('    update(seconds, camera, reduced', '\n    },\n');
  assert.match(update, /^    update\([^\n]*\n      retire\.advance\(\);\n      weaveParts\(camera\);/);
  assert.match(update, /return weaving\.hidden > 0;$/);
  assert.match(between('  function overlook(camera, target, seconds', '\n  }\n'), /\n    weaveParts\(camera\);/);
  for (const one of ['fly', 'hover']) assert.match(between(`    ${one}(camera, target, seconds`, '\n    },\n'), /\n      overlook\(camera, target, seconds/);
  // 묶음의 visible 은 tile-shown.js 만 적는다. 조각 전체와 명소 묶음은 이름이 따로 있다.
  assert.doesNotMatch(world, /(?<![\w.])group\.visible = /);
  // 나온 묶음의 그림자는 그때 그린다. 거리로 켜고 끄는 차는 뺀다.
  assert.equal(world.match(/hiding\.free\(/g).length, 1);
  assert.match(world, /function reveal\(group, why\) \{\n    hiding\.free\(group, why\);\n    if \(group\.visible && group\.parent\?\.visible\) recast\(renderer, lighting\.sun, group\);/);
  assert.match(world, /\{ hold: hiding\.hold, free: reveal \}/);
  assert.doesNotMatch(world, /userData\.(weaving|warming|sending)/);
  assert.doesNotMatch(await read('./battle/field.js'), /weav(ing|eQueue|eNext)|group\.visible = /);
});

test('모형이 아직 없는 소품은 엮지 않고, 모형이 선 것은 엮는다', () => {
  const { queue, woven, part } = setup(), group = part(['a', 'b']), [empty, built] = group.children;
  empty.geometry = new BufferGeometry();
  for (const mesh of [empty, built]) mesh.userData.make = () => new BoxGeometry();
  queue.hold({ state: 'built' }, group);
  queue.advance(9);
  assert.deepEqual(woven, ['b']);
});
