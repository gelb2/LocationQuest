// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landingState, startQueue } from './battle/start-preparation.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));
/** 부른 자리마다 끝낼 시점을 시험이 정한다. */
function hand() {
  const calls = [];
  return { calls, prepare: (at, fill) => new Promise((resolve, reject) => { calls.push({ at, fill, resolve, reject }); }) };
}

test('다 지으면 출발을 켜고, 같은 자리를 다시 눌러도 다시 짓지 않는다', async () => {
  const { calls, prepare } = hand();
  const state = landingState(prepare, () => {});
  state.choose([1, 2]);
  assert.ok(state.busy);
  calls[0].fill(.5);
  assert.equal(state.part, .5);
  calls[0].resolve();
  await settle();
  assert.deepEqual([state.busy, state.failed, state.part], [false, false, 0]);
  state.choose([1, 2]);
  assert.equal(calls.length, 1);
});

test('통신이 끊겨 짓지 못하면 기다림을 끝내고, 같은 곳이나 다른 곳을 고르면 새로 시작한다', async t => {
  t.mock.method(console, 'error', () => {});
  const { calls, prepare } = hand();
  const state = landingState(prepare, () => {});
  state.choose([1, 2]);
  calls[0].reject(new Error('끊김'));
  await settle();
  assert.deepEqual([state.busy, state.failed], [false, true]);
  state.choose([1, 2]);
  assert.deepEqual([calls.length, state.busy, state.failed], [2, true, false]);
  calls[1].reject(new Error('끊김'));
  await settle();
  state.choose([3, 4]);
  calls[2].resolve();
  await settle();
  assert.deepEqual([calls.length, state.busy, state.failed], [3, false, false]);
});

test('앞서 고른 자리의 늦은 답과 실패는 새 자리의 상태를 바꾸지 않는다', async () => {
  const { calls, prepare } = hand();
  let told = 0;
  const state = landingState(prepare, () => told++);
  state.choose([1, 2]);
  state.choose([3, 4]);
  calls[0].fill(.9);
  calls[0].reject(new Error('늦은 실패'));
  await settle();
  assert.deepEqual([state.busy, state.failed, state.part, told], [true, false, 0, 0]);
  calls[1].resolve();
  await settle();
  assert.deepEqual([state.busy, state.failed, told], [false, false, 1]);
  // 닫은 뒤에 온 답도 버린다.
  state.choose([5, 6]);
  state.forget();
  calls[2].resolve();
  await settle();
  assert.equal(told, 1);
});

test('새로 고르면 하던 준비를 끊고, 그것이 끝난 뒤에 새 자리만 짓는다', async () => {
  const log = [], ends = {};
  const queue = startQueue(async (signal, { name }) => {
    log.push(name + ' 시작');
    await new Promise(resolve => { ends[name] = resolve; signal.addEventListener('abort', resolve); });
    if (signal.aborted) { log.push(name + ' 끊김'); signal.throwIfAborted(); }
    log.push(name + ' 끝');
  });
  const first = queue.begin({ at: [0, 0], name: '가' }), lost = assert.rejects(first, { name: 'AbortError' });
  await settle();
  const second = queue.begin({ at: [0, 0], name: '나' }), skipped = assert.rejects(second, { name: 'AbortError' }), third = queue.begin({ at: [0, 0], name: '다' });
  await lost; await skipped; await settle();
  ends.다();
  await third;
  assert.deepEqual(log, ['가 시작', '가 끊김', '다 시작', '다 끝']);
});

test('투입은 같은 자리를 짓던 일을 이어받고, 다른 자리면 그 일을 거둔 뒤에 시작한다', async () => {
  const log = [];
  let end;
  const queue = startQueue(async (signal, { at }) => {
    log.push(at.join() + ' 시작');
    await new Promise(resolve => { end = resolve; signal.addEventListener('abort', () => setTimeout(resolve, 5)); });
    log.push(at.join() + (signal.aborted ? ' 거둠' : ' 끝'));
    signal.throwIfAborted();
  });
  const here = { at: [1, 2] }, there = { at: [3, 4] };
  queue.begin(here);
  await settle();
  const same = queue.take({ at: [1, 2] });
  end();
  assert.equal(await same, true);
  assert.deepEqual(log, ['1,2 시작', '1,2 끝'], '같은 자리를 새로 시작하지 않는다');

  const dropped = assert.rejects(queue.begin(here), { name: 'AbortError' });
  await settle();
  assert.equal(await queue.take(there), false);
  assert.deepEqual(log.slice(2), ['1,2 시작', '1,2 거둠'], '거둔 뒤에야 넘긴다');
  await dropped;
});

test('같은 출발지에서 처음부터를 고르면 파괴 상태에 맞춰 다시 준비한다', async () => {
  const calls = [];
  const state = landingState((at, fill, fresh) => calls.push([at, fresh]), () => {});
  state.choose([1, 2], false);
  await settle();
  state.choose([1, 2], true);
  await settle();
  state.choose([1, 2], true);
  assert.deepEqual(calls, [[[1, 2], false], [[1, 2], true]]);
});

test('준비하던 자리와 같아도 처음부터와 이어서 선택이 다르면 투입에서 이어받지 않는다', async () => {
  const queue = startQueue(async () => {});
  await queue.begin({ at: [1, 2], fresh: false });
  assert.equal(await queue.take({ at: [1, 2], fresh: true }), false);
});
