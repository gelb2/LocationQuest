// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeAnswers } from './battle/operation/answers.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));

test('자동 출발을 세는 동안에는 그 출발지만 짓고, 멈추면 고른 자리를 짓는다', async () => {
  const first = { at: [1, 1] }, here = { at: [50, 50] }, defaults = { snapped: [1, 2], routes: [] }, built = [];
  const draft = { origin: here, at: 0, plans: () => [], untouched: from => draft.origin === from };
  let counting = true;
  const answers = routeAnswers({ roads: { request: async () => ({ snapped: [51, 50], routes: [] }) }, first, defaults, draft, signal: new AbortController().signal,
    counting: () => counting, answered() {}, lost() {}, built() {} });
  answers.follow(async at => { built.push(at.join()); });
  answers.ask();
  await settle();
  assert.deepEqual(built, ['1,2'], '지금 자리를 함께 짓지 않는다');
  assert.equal(answers.elsewhere, true, '고른 자리가 아니므로 출발을 켜지 않는다');
  counting = false;
  answers.again();
  await settle();
  assert.deepEqual(built, ['1,2', '51,50']);
  assert.equal(answers.elsewhere, false);
});
