// 정본: [지도 전투](../../design/BATTLE-CANON.md#지도-전투)
// 전투 한 걸음이 같은 난수에서 같은 값을 내는지 본다. 일부러 바꿨으면 node verification/battle-frame/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { read, scenes } from '../../verification/battle-frame/record.mjs';

test('전차, 포탑, 적, 탄, 카메라, 조종판의 값이 걸음마다 같다', async () => {
  const known = read(await readFile(new URL('../../verification/battle-frame/golden.txt', import.meta.url), 'utf8')), now = read((await scenes()).join('\n'));
  assert.deepEqual([...now.keys()], [...known.keys()]);
  for (const [step, line] of now) assert.equal(line, known.get(step), step + ' 걸음부터 다르다');
});
