// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { wholeWait } from './mapped/whole-wait.js';

/** 그만두라고 할 때까지 조각이 다 서지 않는 지도. */
const endless = asked => ({ whole: (told, signal) => new Promise((_, fail) => { asked.push(signal); signal.addEventListener('abort', () => fail(signal.reason), { once: true }); }) });
const turns = (away = () => false, log = []) => wholeWait({ away, cover: () => { log.push('덮음'); }, uncover: () => log.push('걷음') });

test('여는 중에 투입하면 하던 기다림을 그만두고, 투입이 끝날 때까지 새로 기다리지 않는다', async t => {
  const errors = t.mock.method(console, 'error', () => {}), standing = turns(), life = new AbortController(), asked = [], map = endless(asked);
  const waiting = standing.whole(map, life.signal);
  standing.hurry();
  await waiting;
  assert.equal(asked[0].aborted, true);
  await standing.whole(map, life.signal);
  assert.equal(asked.length, 1);
  assert.equal(errors.mock.callCount(), 0);
});

test('투입이 실패해 탐색에 남으면 건너뛴 조각을 마저 세우고, 전투로 갔거나 건너뛴 것이 없으면 세우지 않는다', async () => {
  for (const [fighting, waited, expected] of [[false, true, 1], [true, true, 0], [false, false, 0]]) {
    let battle = false, stood = 0;
    const standing = turns(() => battle), { signal } = new AbortController(), map = { whole: async () => { stood++; } };
    await standing.whole(map, signal);
    standing.hurry();
    if (waited) await standing.whole(map, signal);
    battle = fighting; stood = 0;
    await standing.calm(map, signal);
    assert.equal(stood, expected);
    battle = false;
    await standing.whole(map, signal);
    assert.equal(stood, expected + 1, '투입이 끝난 뒤에는 다시 기다린다');
  }
});

test('조각이 다 서도 옮긴 구역의 자료를 다 받을 때까지 판을 걷지 않고, 그 사이에 투입하면 기다리지 않는다', async () => {
  const log = [], { signal } = new AbortController(), map = { whole: async () => { log.push('조각'); } };
  let arrive;
  const standing = wholeWait({ away: () => false, cover: () => log.push('덮음'), also: () => new Promise(done => { arrive = done; }), uncover: () => log.push('걷음') });
  const moving = standing.whole(map, signal, { back: true });
  await new Promise(setImmediate);
  assert.deepEqual(log, ['덮음', '조각']);
  arrive(); await moving;
  assert.deepEqual(log, ['덮음', '조각', '걷음']);
  standing.hurry();
  await standing.whole(map, signal, { back: true });
  assert.deepEqual(log, ['덮음', '조각', '걷음', '걷음']);
});

test('이미 연 지도에서 자리를 옮길 때만 판을 덮고 걷는다', async () => {
  const log = [], standing = turns(undefined, log), { signal } = new AbortController();
  await standing.whole({ whole: async () => {} }, signal);
  assert.deepEqual(log, []);
  await standing.whole({ whole: async () => {} }, signal, { back: true });
  assert.deepEqual(log, ['덮음', '걷음']);
});

test('지도를 닫으면 함께 그만두고, 짓다가 난 오류는 남기고 지도를 연다', async t => {
  const errors = t.mock.method(console, 'error', () => {}), standing = turns(), life = new AbortController();
  const waiting = standing.whole(endless([]), life.signal);
  life.abort();
  await waiting;
  assert.equal(errors.mock.callCount(), 0);
  await standing.whole({ whole: async () => { throw new Error('조각을 읽지 못했습니다.'); } }, new AbortController().signal);
  assert.equal(errors.mock.callCount(), 1);
});
