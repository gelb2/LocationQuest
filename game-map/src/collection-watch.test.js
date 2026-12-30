import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionWatch } from './collection-watch.js';

function world(options) {
  const marks = [], sizes = [];
  let collected;
  class Registry { constructor(done) { collected = done; } register(target, mark) { marks.push(mark); } }
  const watch = collectionWatch({ short: 3, wait: 100, whole: 8, settle: 2, bytes: 100, most: 3, every: 1, Registry, allocate: size => sizes.push(size), ...options });
  const [young, old] = marks.map(mark => mark.kind), last = kind => marks.findLast(mark => mark.kind === kind);
  const leave = n => { for (let i = 0; i < n; i++) watch.left(); }, frames = (n, now) => { for (let i = 0; i < n; i++) watch.advance(now); };
  return { watch, marks, sizes, leave, frames, short: () => collected(last(young)), whole: () => collected(last(old)), late: mark => collected(mark) };
}

test('브라우저가 제때 수거하면 아무 배열도 잡지 않는다', () => {
  const { leave, frames, short, whole, sizes, watch } = world();
  for (let i = 0; i < 12; i++) { leave(2); frames(5, i * 90); short(); if (i % 3 === 2) whole(); }
  assert.equal(sizes.length, 0);
  assert.deepEqual([watch.counts.short, watch.counts.whole], [12, 4]);
});

test('짧은 수거가 멈추면 조각 몇 개 만에 부르고, 수거가 돌면 그친다', () => {
  const { leave, frames, short, late, marks, sizes, watch } = world();
  const first = marks[0];
  short(); leave(3); frames(1);
  assert.deepEqual(sizes, [100]);
  late(first); frames(1);
  assert.equal(sizes.length, 2, '지난 표식의 늦은 소식은 세지 않는다');
  short(); frames(5);
  assert.equal(sizes.length, 2);
  assert.equal(watch.counts.shortCalls, 1);
});

test('짧은 수거만 돌고 전체 수거가 없으면 전체 수거를 부른다', () => {
  const { leave, frames, short, whole, sizes, watch } = world();
  for (let i = 0; i < 8; i++) { leave(1); short(); }
  frames(1); short(); frames(1);
  assert.equal(sizes.length, 2, '짧은 수거로는 그치지 않는다');
  whole(); frames(3);
  assert.equal(sizes.length, 2);
  assert.deepEqual([watch.counts.shortCalls, watch.counts.wholeCalls], [0, 1]);
});

test('전투에서는 조각이 바뀌지 않아도 시간으로 부르고, 전투 밖에서는 시간을 세지 않는다', () => {
  const { frames, sizes } = world();
  frames(1, 0); frames(1, 99); frames(1); frames(1, 150); frames(1, 240);
  assert.equal(sizes.length, 0);
  frames(1, 250);
  assert.equal(sizes.length, 1);
});

test('정한 횟수까지 불러도 수거가 없으면 쉬고 다음 조각들에서 다시 부른다', () => {
  const { leave, frames, sizes } = world();
  leave(3); frames(20);
  assert.equal(sizes.length, 3);
  leave(3); frames(20);
  assert.equal(sizes.length, 6);
});

test('배열을 잡지 못하거나 지도를 닫으면 멈춘다', () => {
  let tries = 0;
  const full = world({ allocate() { tries++; throw new RangeError('메모리'); } });
  full.leave(3); full.frames(5);
  assert.equal(tries, 1);
  const closed = world();
  closed.leave(3); closed.watch.dispose(); closed.short(); closed.leave(9); closed.frames(5, 1e6);
  assert.equal(closed.sizes.length, 0);
  assert.doesNotThrow(() => { const none = collectionWatch({ Registry: null }); none.left(); none.advance(0); });
});

test('로딩 끝에서는 전체 수거를 한 번 불러내고 끝날 때까지만 기다린다', async () => {
  const { watch, sizes, whole } = world({ most: 9 });
  let frames = 0;
  await watch.whole(async () => { if (++frames === 2) whole(); });
  assert.deepEqual([frames, sizes.length, watch.counts.whole], [2, 2, 1]);
  await watch.whole(async () => { frames++; }, 4);
  assert.equal(frames, 6, '수거가 오지 않으면 정한 프레임 뒤에 연다');
});

test('투입한 뒤 256장 동안 수거 통지가 없어도 요청 한 번 뒤에는 배열을 더 잡지 않는다', () => {
  const { watch, sizes, whole, frames } = world({ most: 64, every: 4 });
  assert.equal(watch.requestWhole(), undefined);
  frames(256);
  assert.deepEqual([sizes, watch.counts.wholeCalls, watch.counts.whole], [[100], 1, 0]);
  whole();
  assert.equal(watch.counts.whole, 1, '늦은 통지도 기록한다');
  watch.requestWhole();
  assert.deepEqual(sizes, [100, 100], '재출격도 한 번만 요청한다');
  watch.dispose();
  watch.requestWhole();
  assert.equal(sizes.length, 2);
});

test('이미 조각 정리 중이면 전투 진입 때 수거 호출의 간격과 상한을 유지한다', () => {
  for (const n of [3, 8]) {
    const { watch, sizes, leave, frames } = world({ every: 4 });
    leave(n);
    frames(1);
    watch.requestWhole();
    frames(3);
    assert.equal(sizes.length, 1);
    frames(1);
    assert.equal(sizes.length, 2);
    frames(12);
    assert.equal(sizes.length, 3);
  }
});

test('빈 배열은 정한 프레임마다 하나만 잡아, 수거가 끝날 때 살아 있는 배열을 늘리지 않는다', () => {
  const { watch, sizes } = world({ every: 4 });
  for (let i = 0; i < 3; i++) watch.left();
  for (let i = 0; i < 4; i++) watch.advance();
  assert.equal(sizes.length, 1);
  watch.advance();
  assert.equal(sizes.length, 2);
});

test('기본 설정은 거대 ArrayBuffer.transfer(0) 할당 없이 FinalizationRegistry 감시와 정리 콜백만 유지한다', async t => {
  const marks = [];
  let collected, reclaimed = 0, transfers = 0;
  class Registry { constructor(done) { collected = done; } register(target, mark) { marks.push(mark); } }
  const origTransfer = ArrayBuffer.prototype.transfer;
  t.after(() => { ArrayBuffer.prototype.transfer = origTransfer; });
  ArrayBuffer.prototype.transfer = function (...args) { transfers++; return origTransfer.apply(this, args); };

  const watch = collectionWatch({ short: 2, wait: 50, whole: 4, settle: 1, Registry, reclaim: () => reclaimed++ });
  for (let i = 0; i < 4; i++) watch.left();
  for (let i = 0; i < 16; i++) watch.advance(i * 20);
  watch.requestWhole();
  let frames = 0;
  await watch.whole(async () => { frames++; });
  collected(marks.at(-1));
  assert.equal(transfers, 0);
  assert.equal(watch.counts.allocated, 0);
  assert.ok(watch.counts.shortCalls >= 1);
  assert.ok(watch.counts.wholeCalls >= 1);
  assert.ok(watch.counts.whole >= 1);
  assert.ok(reclaimed >= 1);
  assert.ok(frames <= 4, '대기 프레임이 짧게 제한된다');
});
