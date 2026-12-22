import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionWatch } from './collection-watch.js';

function world(options) {
  const marks = [], sizes = [];
  let collected;
  class Registry { constructor(done) { collected = done; } register(target, mark) { marks.push(mark); } }
  const watch = collectionWatch({ every: 4, settle: 2, bytes: 100, most: 3, Registry, allocate: size => sizes.push(size), ...options });
  const leave = n => { for (let i = 0; i < n; i++) watch.left(); }, frames = n => { for (let i = 0; i < n; i++) watch.advance(); };
  return { watch, marks, sizes, leave, frames, collect: () => collected(marks.at(-1)), late: mark => collected(mark) };
}

test('브라우저가 제때 수거하면 아무 배열도 잡지 않는다', () => {
  const { leave, frames, collect, sizes, watch } = world();
  for (let i = 0; i < 5; i++) { leave(3); frames(10); collect(); }
  assert.equal(sizes.length, 0);
  assert.equal(watch.counts.seen, 5);
});

test('조각이 떠나도 수거가 없으면 프레임마다 하나씩 잡고, 수거가 끝나면 멈춘다', () => {
  const { leave, frames, collect, late, sizes, watch } = world();
  leave(4); frames(2);
  assert.deepEqual(sizes, [100, 100]);
  late(0); frames(1);
  assert.equal(sizes.length, 3, '지난 표식의 늦은 소식은 세지 않는다');
  collect(); leave(3); frames(5);
  assert.equal(sizes.length, 3);
  assert.equal(watch.counts.called, 1);
});

test('정한 횟수까지 불러도 수거가 없으면 쉬고 다음 조각들에서 다시 부른다', () => {
  const { leave, frames, sizes } = world();
  leave(4); frames(20);
  assert.equal(sizes.length, 3);
  leave(4); frames(20);
  assert.equal(sizes.length, 6);
});

test('배열을 잡지 못하거나 지도를 닫으면 멈춘다', () => {
  let tries = 0;
  const full = world({ allocate() { tries++; throw new RangeError('메모리'); } });
  full.leave(4); full.frames(5);
  assert.equal(tries, 1);
  const closed = world();
  closed.leave(4); closed.watch.dispose(); closed.collect(); closed.frames(5);
  assert.equal(closed.sizes.length, 0);
  assert.doesNotThrow(() => { const none = collectionWatch({ Registry: null }); none.left(); none.advance(); });
});
