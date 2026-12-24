// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
// 먼 땅의 도형·셰이더·값과 고른 건물 상자가 같은지 본다. 일부러 바꿨으면 node verification/far-ground/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/far-ground/record.mjs';

test('먼 땅이 화면마다 같은 도형과 셰이더, 같은 건물 상자를 낸다', async () => {
  const known = (await readFile(new URL('../../verification/far-ground/golden.txt', import.meta.url), 'utf8')).split('\n'), now = scenes().split('\n');
  assert.equal(now.length, known.length);
  now.forEach((line, i) => assert.equal(line, known[i]));
});
