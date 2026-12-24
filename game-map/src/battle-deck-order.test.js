// 정본: [다리 기둥 밀기](../../design/BATTLE-CANON.md#다리-기둥-밀기)
// 다리의 파괴가 같은 난수에서 같은 값을 내는지 본다. 일부러 바꿨으면 node verification/battle-decks/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { read, scenes } from '../../verification/battle-decks/record.mjs';

test('기둥 밀기, 끊긴 칸의 낙하, 다시 연 조각, 자동 주행의 비켜 가기가 걸음마다 같다', async () => {
  const known = read(await readFile(new URL('../../verification/battle-decks/golden.txt', import.meta.url), 'utf8')), now = read(await scenes());
  assert.deepEqual([...now.keys()], [...known.keys()]);
  for (const [step, line] of now) assert.equal(line, known.get(step), step + ' 걸음부터 다르다');
});
