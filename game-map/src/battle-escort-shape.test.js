// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 부품마다 자리·도형·재질이 같은지 본다. 일부러 바꿨으면 node verification/battle-frame/escort-shape.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { shapes } from '../../verification/battle-frame/escort-shape.mjs';

test('호위전차의 부품이 적어 둔 모양과 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-frame/escort-shape.txt', import.meta.url), 'utf8')).split('\n'), now = (await shapes()).split('\n');
  assert.equal(now.length, known.length);
  now.forEach((line, i) => assert.equal(line, known[i]));
});
