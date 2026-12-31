// 정본: [지도 전투](../../design/BATTLE-CANON.md#아르고스-기록)
// 아르고스의 무전·기록·말풍선이 같은 난수에서 같은 차례로 나오는지 본다. 일부러 바꿨으면 node verification/battle-argos/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/battle-argos/record.mjs';

test('작전 여덟 판의 무전, 기록, 장 열림과 저장한 값이 1분마다 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-argos/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await scenes()).split('\n');
  assert.equal(now.length, known.length);
  now.forEach((line, i) => assert.equal(line, known[i]));
});
