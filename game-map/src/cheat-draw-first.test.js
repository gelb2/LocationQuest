import assert from 'node:assert/strict';
import test from 'node:test';
import { openDrawFirst } from './cheat/gate/draw-first.js';

test('켜면 그림을 먼저 보낸 뒤 걸음을 셈하고, 그리지 않은 장의 걸음도 남기며, 끄면 되돌린다', () => {
  const said = [], battle = { step(now) { said.push('걸음 ' + now); }, picture() { said.push('그림'); } }, plain = { ...battle };
  const draw = openDrawFirst({ battle, renderer: { getContext: () => ({ flush() { said.push('보냄'); } }) }, count() { said.push('셈'); } }), back = draw.start();
  battle.step(1); battle.picture();
  assert.deepEqual(said.splice(0), ['그림', '보냄', '셈', '걸음 1']);
  battle.step(2); battle.step(3); battle.picture();
  assert.deepEqual(said.splice(0), ['걸음 2', '그림', '보냄', '셈', '걸음 3']);
  battle.step(4); back();
  assert.deepEqual(said, ['걸음 4']);
  assert.deepEqual([battle.step, battle.picture], [plain.step, plain.picture]);
});
