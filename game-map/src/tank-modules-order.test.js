// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포 다섯과 탄 둘의 모형이 부품·재질·꼭짓점까지 적어 둔 값과 같은지 본다. 일부러 바꿨으면 node verification/tank-modules/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { shapes } from '../../verification/tank-modules/record.mjs';

test('잔해로 여는 부포 다섯과 탄 둘의 모형이 부품마다 같다', async () => {
  const known = (await readFile(new URL('../../verification/tank-modules/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await shapes()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
