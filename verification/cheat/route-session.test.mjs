import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { watchLap } from './route-session.mjs';

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = new EventEmitter(), evidence = [], rows = [];
  const frame = { evaluate: async () => true };
  const start = { tick: 12, frame: 3, x: 15 };
  const pending = Promise.withResolvers();
  page.mainFrame = () => frame;
  page.close = async () => { page.closed = true; pending.reject(Error('닫힌 문서')); };
  const ctx = { page, position: row => rows.push(row), record: (step, row) => evidence.push([step, row]) };
  let sample;
  const result = watchLap(ctx, ({ position }) => { sample = position; return pending.promise; });
  t.after(() => {
    assert.equal(page.listenerCount('crash'), 0);
    assert.equal(page.listenerCount('framenavigated'), 0);
  });
  return { page, frame, start, sample, rows, evidence, result, pending };
}

test('첫 출발을 기다리거나 같은 문서에서 주소를 바꿔도 주행을 계속 검사한다', async t => {
  const { page, frame, start, sample, rows, evidence, result, pending } = fixture(t);
  page.emit('framenavigated', frame);
  t.mock.timers.tick(120000);
  sample(start);
  page.emit('framenavigated', frame);
  page.emit('framenavigated', {});
  t.mock.timers.tick(27000);
  sample({ ...start, tick: 14, frame: 6 });
  t.mock.timers.tick(27000);
  await Promise.resolve();
  pending.resolve(123);
  assert.equal(await result, 123);
  assert.equal(rows.length, 2);
  assert.deepEqual(evidence, []);
  assert.ok(!page.closed);
});

test('문서 자동 재열림 뒤 이전 응답이 돌아오지 않아도 실패하고 마지막 주행을 보존한다', async t => {
  const { page, frame, start, sample, evidence, result } = fixture(t);
  sample(start);
  frame.evaluate = async () => false;
  page.emit('framenavigated', frame);
  await assert.rejects(result, /문서가 교체됨/);
  assert.deepEqual(evidence, [['중단 전 마지막 주행', start]]);
  assert.ok(page.closed);
});

test('같은 화면이나 멈춘 틱을 새로 받아도 대기 시간을 연장하지 않는다', async t => {
  const { start, sample, result, evidence } = fixture(t);
  sample(start);
  t.mock.timers.tick(29000);
  sample({ ...start, tick: 40 });
  sample({ ...start, frame: 40 });
  t.mock.timers.tick(1000);
  await assert.rejects(result, /30초/);
  assert.deepEqual(evidence[0][1], start);
});

test('탭이 중단되면 뒤따른 종료 오류가 최초 원인을 덮지 않는다', async t => {
  const { page, result } = fixture(t);
  page.emit('crash');
  await assert.rejects(result, /브라우저가 중단됨/);
  assert.ok(page.closed);
});
