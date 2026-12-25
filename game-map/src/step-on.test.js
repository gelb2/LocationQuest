import assert from 'node:assert/strict';
import test from 'node:test';
import { stepOn } from './world-real/steps.js';

function* work(...values) { for (const value of values) yield value; }

test('만들 것이 없는 묶음은 한 차례에 지나가고, 물건은 한 차례에 하나만 만든다', t => {
  t.mock.method(performance, 'now', () => 0);
  const steps = work(undefined, undefined, 'a', undefined, 'b', undefined), made = [];
  assert.equal(stepOn(steps, made, () => false), false);
  assert.deepEqual(made, ['a']);
  assert.equal(stepOn(steps, made, () => false), false);
  assert.deepEqual(made, ['a', 'b']);
  assert.equal(stepOn(steps, made, () => false), true);
  assert.deepEqual(made, ['a', 'b']);
});

test('빈 묶음이 이어져도 2ms가 지나면 차례를 넘긴다', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now++);
  const steps = work(...Array(9)), made = [];
  assert.equal(stepOn(steps, made, () => false), false);
  assert.equal(steps.next().done, false);
});

test('조각이 떠났으면 더 만들지 않고 끝낸다', () => {
  const made = [];
  assert.equal(stepOn(work('a'), made, () => true), true);
  assert.deepEqual(made, []);
});
