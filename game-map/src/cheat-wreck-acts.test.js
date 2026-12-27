import assert from 'node:assert/strict';
import test from 'node:test';
import './battle-unit-stock.fixture.mjs';
import { clashes, switchOf } from './cheat/parts/kinds.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { openWreckActs } = await import('./cheat/gate/wreck-acts.js'), { unitDraw } = await import('./battle/unit-draw.js');

/** `units` 는 게임이 검사용으로 내놓는 유닛의 대역이다. */
function opened(t, units) {
  const before = globalThis.__battle, acts = new Set(), hide = new Set(), told = [];
  globalThis.__battle = { units };
  t.after(() => { globalThis.__battle = before; });
  return { acts, hide, told, wrecks: openWreckActs({ acts, hide, count: name => told.push(name) }) };
}
const off = { enemies: false, wrecks: false, wreckShadows: false }, game = { wrecks: true, enemies: true, rest: true, spare: true, resting: 0, hidden: off };

test('묶어 그리지 않는 판에서는 없는 스위치로 나오고, 켜도 아무 일도 하지 않는다', t => {
  const { acts, told, wrecks } = opened(t, {});
  assert.equal(wrecks.has('wreckLoose'), false);
  assert.equal(wrecks.has('wreckHalf'), undefined, '여기 일이 아니면 답하지 않는다');
  acts.add('wreckLoose'); wrecks.changed(); wrecks.step(); wrecks.close();
  assert.deepEqual(told, []);
});

test('게임은 묶어 그리는 것이 기본이고, 스위치마다 하나씩만 끄며, 닫으면 게임의 값으로 되돌린다', t => {
  assert.deepEqual(unitDraw, game);
  const grouping = structuredClone(game), { acts, hide, told, wrecks } = opened(t, { grouping });
  for (const [id, change] of [['wrecks.loose', { wrecks: false }], ['enemies.loose', { enemies: false }], ['wrecks.recast', { rest: false }], ['units.shadeAll', { spare: false }], ['wrecks.card', { wrecks: false }], ['enemies.card', { enemies: false }],
    ['shadow.dirty', { spare: false }], ['5.wreckShadow', { hidden: { ...off, wreckShadows: true } }], ['5.wrecks', { hidden: { ...off, wrecks: true } }]]) {
    acts.clear(); hide.clear();
    for (const name of switchOf(id).acts ?? []) acts.add(name);
    for (const name of switchOf(id).hide ?? []) hide.add(name);
    wrecks.changed();
    assert.deepEqual(grouping, { ...game, ...change }, id);
  }
  acts.clear(); hide.clear(); acts.add('wreckLoose').add('wreckRecast'); wrecks.changed(); wrecks.step();
  assert.deepEqual(told, ['wreckLoose', 'wreckRecast']);
  wrecks.close();
  assert.deepEqual(grouping, game);
});

test('부품마다 그리는 스위치는 그 종류를 빼는 것, 그림 한 장으로 바꾸는 것과 함께 켜지 않는다', () => {
  for (const other of ['5.wrecks', 'wrecks.card']) assert.equal(clashes(['wrecks.loose', other]).length, 1, other);
  for (const other of ['5.foes', 'enemies.card']) assert.equal(clashes(['enemies.loose', other]).length, 1, other);
  for (const other of ['enemies.loose', 'wrecks.recast', 'wrecks.lowest', 'wrecks.half', 'enemies.card', 'shadow.dirty']) assert.equal(clashes(['wrecks.loose', other]).length, 0, other);
});
