// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 적의 길, 등장, 움직임이 같은 난수에서 같은 값을 내는지 본다. 일부러 바꿨으면 node verification/battle-roads/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/battle-roads/record.mjs';

test('지어낸 동네 열두 판에서 적의 자리와 길, 등장 순서, 셈한 수가 걸음마다 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-roads/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  assert.equal(now.length, known.length);
  for (let i = 0; i < known.length; i++) assert.equal(now[i], known[i], known[i].split(' |')[0] + ' 부터 다르다');
});
