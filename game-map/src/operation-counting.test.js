// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeAnswers } from './battle/operation/answers.js';
import { departureCountdown } from './battle/operation/countdown.js';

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

test('10초가 지나도 출발지를 짓는 중이면 다 지은 뒤에 자동으로 출발하고, 30초를 넘기지 않는다', t => {
  let now = 0, building = true;
  const before = globalThis.document;
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  t.after(() => { globalThis.document = before; });
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const to = seconds => { while (now < seconds * 1000) { now += 100; t.mock.timers.tick(100); } };
  const open = () => {
    const seen = { left: 0, waited: 0 }, controller = new AbortController();
    now = 0;
    const countdown = departureCountdown({ write() {}, stopped() {}, expire() { seen.left++; }, signal: controller.signal, building: () => building, waiting() { seen.waited++; } });
    countdown.start();
    return seen;
  };
  let seen = open();
  to(10.5);
  assert.equal(seen.left, 0, '짓는 중에는 출발하지 않는다');
  assert.ok(seen.waited > 0, '기다리는 까닭을 적는다');
  building = false;
  to(11);
  assert.equal(seen.left, 1);
  building = true;
  seen = open();
  to(39.5);
  assert.equal(seen.left, 0);
  to(41);
  assert.equal(seen.left, 1, '끝나지 않으면 로딩 막 뒤에서 이어 짓는다');
  building = false;
  seen = open();
  to(10.2);
  assert.deepEqual(seen, { left: 1, waited: 0 }, '다 지어 두었으면 바로 출발한다');
});
