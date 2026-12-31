// 정본: [민간 차량](../../design/BATTLE-CANON.md#민간-차량)
// 민간 차량이 같은 난수에서 같은 값을 내는지 본다. 일부러 바꿨으면 node verification/battle-drivers/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { read, scenes } from '../../verification/battle-drivers/record.mjs';

test('차마다 자리, 방향, 속도, 상태와 고른 길이 1초마다 같다', async () => {
  const known = read(await readFile(new URL('../../verification/battle-drivers/golden.txt', import.meta.url), 'utf8')), now = read(await scenes());
  assert.deepEqual([...now.keys()], [...known.keys()]);
  for (const [step, line] of now) assert.equal(line, known.get(step), step + ' 때부터 다르다');
});
