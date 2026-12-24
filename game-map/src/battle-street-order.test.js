// 정본: [지도 전투](../../design/BATTLE-CANON.md#지도-전투)
// 거리의 파괴가 같은 난수에서 같은 값을 내는지 본다. 일부러 바꿨으면 node verification/battle-streets/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { read, scenes } from '../../verification/battle-streets/record.mjs';

test('쓰러진 나무와 시설, 눌린 차, 난간과 전선, 비켜선 사람의 값이 걸음마다 같다', async () => {
  const known = read(await readFile(new URL('../../verification/battle-streets/golden.txt', import.meta.url), 'utf8')), now = read(await scenes());
  assert.deepEqual([...now.keys()], [...known.keys()]);
  for (const [step, line] of now) assert.equal(line, known.get(step), step + ' 걸음부터 다르다');
});
