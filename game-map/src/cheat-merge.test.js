import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mergeParts } from './cheat/parts/merge.js';

test('창구의 조각을 합칠 때 읽는 속성을 그대로 옮기고, 이름이 겹치면 멈춘다', () => {
  let at = 1;
  const gate = mergeParts({ look: () => 'camera' }, { get spot() { return at; } });
  at = 2;
  assert.deepEqual([gate.look(), gate.spot], ['camera', 2]);
  assert.throws(() => mergeParts({ look() {} }, { fell() {} }, { look() {} }), /겹친다: look/);
  assert.match(readFileSync(new URL('./cheat/gate.js', import.meta.url), 'utf8'), /return mergeParts\(\{/);
});
