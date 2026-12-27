import assert from 'node:assert/strict';
import test from 'node:test';
import { openShares } from './cheat/parts/shares.js';

test('일마다 제 안에서 쓴 시간만 세고, 한 장으로 나누고, 끝나면 함수를 되돌린다', () => {
  let at = 0;
  const pass = ms => { at += ms; }, foes = [{ hpGroup: 1 }, { hpGroup: 2 }];
  const field = { decks() { pass(2); } }, renderer = { render() { pass(5); return 'drawn'; } };
  const battle = { step() { pass(3); field.decks(); foes.forEach(foe => { if (foe.hpGroup) pass(1); }); foes.forEach(() => pass(.5)); } };
  const plain = [battle.step, field.decks, renderer.render], shares = openShares([['걸음', battle, ['step']], ['상판', field, ['decks', 'none']], ['그리기', renderer, ['render']]], { cost: () => 1, now: () => at, foes });
  shares.start();
  for (let i = 0; i < 4; i++) { battle.step(); assert.equal(renderer.render(), 'drawn'); }
  // 걸음의 3ms 와 이름 없는 forEach 의 1ms 에서 게임이 잰 HUD 1ms 를 뺀다.
  assert.deepEqual(shares.stop(), { 상판: 2, '적의 걸음': 2, 걸음: 3, '로그와 HUD': 1, 그리기: 5 });
  assert.deepEqual([battle.step, field.decks, renderer.render], plain);
  assert.equal(Object.hasOwn(foes, 'forEach'), false);
});
