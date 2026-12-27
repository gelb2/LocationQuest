import assert from 'node:assert/strict';
import test from 'node:test';
import './battle-unit-stock.fixture.mjs';
import { clashes, switchOf } from './cheat/parts/kinds.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { openWreckActs } = await import('./cheat/gate/wreck-acts.js');

/** `units` 는 게임이 검사용으로 내놓는 유닛의 대역이다. */
function opened(t, units) {
  const before = globalThis.__battle, acts = new Set(), hide = new Set(), told = [];
  globalThis.__battle = { units };
  t.after(() => { globalThis.__battle = before; });
  return { acts, hide, told, wrecks: openWreckActs({ acts, hide, count: (name, n = 1) => told.push(name + ' ' + n), unitShade: { rest() {}, stir() {} } }) };
}

test('묶어 그리는 코드가 없는 판에서는 없는 스위치로 나오고, 켜도 아무 일도 하지 않는다', t => {
  const { acts, told, wrecks } = opened(t, {});
  assert.equal(wrecks.has('wrecksBatch'), false);
  assert.equal(wrecks.has('unitEye'), undefined, '여기 일이 아니면 답하지 않는다');
  acts.add('wrecksBatch'); wrecks.changed(); wrecks.step();
  assert.deepEqual(told, []);
  acts.add('wrecksRest'); wrecks.changed(); wrecks.step();
  assert.deepEqual(told, ['wrecksRest 0'], '그림자를 쉬게 하는 스위치는 그대로 돈다');
  wrecks.close();
});

test('묶어 그리는 코드가 있으면 켜고 끄고, 닫으면 처음 값으로 되돌린다', t => {
  const grouping = { wrecks: false, rest: false, resting: 7, hidden: { enemies: false, wrecks: false } };
  let joined = 0;
  const { acts, hide, told, wrecks } = opened(t, { grouping, drawWith() { joined++; return () => { joined--; }; } });
  assert.equal(joined, 1);
  assert.equal(wrecks.has('wrecksBatch'), true);
  acts.add('wrecksBatch').add('wrecksRest'); hide.add('wrecks'); wrecks.changed(); wrecks.step();
  assert.deepEqual(grouping, { wrecks: true, rest: true, resting: 7, hidden: { enemies: false, wrecks: true } });
  assert.deepEqual(told, ['wrecksRest 7', 'wrecksBatch 1']);
  wrecks.close();
  assert.deepEqual(grouping, { wrecks: false, rest: false, resting: 7, hidden: { enemies: false, wrecks: false } });
  assert.equal(joined, 0);
});

test('묶어 그리기는 잔해나 그 그림자를 빼는 것, 그림 한 장으로 바꾸는 것과 함께 켜지 않는다', () => {
  assert.deepEqual(switchOf('wrecks.batch').acts, ['wrecksBatch']);
  for (const other of ['5.wrecks', '5.wreckShadow', 'wrecks.card']) assert.equal(clashes(['wrecks.batch', other]).length, 1, other);
  for (const other of ['wrecks.rest', 'wrecks.lowest', 'wrecks.half', 'units.eye', 'enemies.card', 'shadow.dirty']) assert.equal(clashes(['wrecks.batch', other]).length, 0, other);
});
