// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import assert from 'node:assert/strict';
import test from 'node:test';
import { farLoading } from './world-real/far-loading.js';

/** `bad` 에 적힌 횟수만큼 그 이름의 받기가 실패한다. */
function city(bad = {}) {
  const asked = [], reports = [], grounds = [];
  let clock = 0;
  const get = (name, made = name) => async () => { asked.push(name); if (bad[name] > 0) { bad[name]--; throw new TypeError(name); } return made; };
  const far = farLoading({
    parts: { han: get('han'), landmarks: get('landmarks') },
    ground: async (parts, flight) => { await get('ground')(); return { flight, han: await parts.han, landmarks: await parts.landmarks }; },
    accept: made => grounds.push(made), wait: async () => {}, stopped: () => false, report: error => reports.push(error.message), now: () => clock,
  });
  return { far, asked, reports, grounds, count: name => asked.filter(each => each === name).length, later(ms) { clock += ms; } };
}

test('부품은 한 번만 받고, 땅을 다시 받을 때 이어 쓴다', async () => {
  const c = city();
  await c.far.open();
  await c.far.open();
  assert.deepEqual(c.asked, ['han', 'landmarks', 'ground', 'ground']);
  assert.equal(c.far.expanding, false);
  assert.equal(c.far.due, false);
});

test('한 번 끊긴 부품은 바로 다시 받아 첫 장면에 함께 나온다', async () => {
  const c = city({ landmarks: 1 });
  await c.far.open();
  assert.deepEqual(c.grounds, [{ flight: undefined, han: 'han', landmarks: 'landmarks' }]);
  assert.deepEqual(c.reports, []);
});

test('첫 화면의 비행도 땅이 한 번 끊기면 바로 다시 받는다', async () => {
  const c = city({ ground: 1 });
  await c.far.open(true);
  assert.deepEqual(c.grounds, [{ flight: true, han: 'han', landmarks: 'landmarks' }]);
  assert.equal(c.count('ground'), 2);
});

test('땅을 못 받으면 쉬었다가 다시 받는다', async () => {
  const c = city({ ground: 4 });
  await c.far.open();
  assert.equal(c.grounds.length, 0);
  assert.equal(c.count('ground'), 2);
  assert.equal(c.far.expanding, false);
  assert.equal(c.far.due, false);
  c.later(5000);
  assert.equal(c.far.due, true);
  await c.far.open();
  c.later(5000);
  assert.equal(c.far.due, false, '두 번째는 두 배 쉰다');
  c.later(5000);
  assert.equal(c.far.due, true);
  await c.far.open();
  assert.equal(c.grounds.length, 1);
  assert.equal(c.far.due, false);
});

test('부품을 못 받아도 땅은 나오고, 나중에 못 받은 부품만 다시 받는다', async () => {
  const c = city({ landmarks: 4 });
  await c.far.open();
  assert.deepEqual(c.grounds, [{ flight: undefined, han: 'han', landmarks: undefined }]);
  assert.deepEqual(c.reports, ['landmarks']);
  c.later(5000);
  assert.equal(await c.far.mend(), false);
  c.later(10000);
  assert.equal(c.far.due, true);
  assert.equal(await c.far.mend(), true);
  assert.equal(c.count('han'), 1);
  assert.equal(c.count('ground'), 1);
  assert.equal(c.far.due, false);
});
