// 정본: [수동 전술 지정 타격](../../design/BATTLE-CANON.md#수동-전술-지정-타격)
import assert from 'node:assert/strict';
import test from 'node:test';
import { breachStep, breachText, typeMs } from './battle/breach-label.js';

test('Breach 글자는 타이핑, 점 셋, recharging 두 번을 차례로 되풀이한다', () => {
  const label = 'Breach 25%', seen = [];
  let last;
  for (let time = 0; time < 9000; time += 10) {
    const text = breachText(breachStep(time, label.length), label);
    if (text !== last) seen.push(last = text);
  }
  const typed = word => Array.from(word, (_, i) => word.slice(0, i + 1));
  const round = [...typed(label), label + '.', label + '..', label + '...', '', ...typed('recharging'), '', ...typed('recharging'), ''];
  assert.deepEqual(seen.slice(0, round.length), round);
  assert.equal(seen[round.length], 'B');
  assert.equal(breachText(breachStep(typeMs * 3, label.length), label), 'Brea');
});
