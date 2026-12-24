// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
// 호위전차 네 대가 같은 난수에서 같은 자리로 가는지 본다. 일부러 바꿨으면 node verification/battle-escort/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/battle-escort/record.mjs';

test('거리, 다리, 도하와 뒤처진 장면에서 호위전차의 자리와 판단이 5초마다 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-escort/golden.txt', import.meta.url), 'utf8')).split('\n'), now = scenes().split('\n');
  assert.equal(now.length, known.length);
  now.forEach((line, i) => assert.equal(line, known[i]));
});
