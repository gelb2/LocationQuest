// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 작은 부품의 거리 단계: 나누기 전에 적은 기록과 같은지 본다. 일부러 바꿨으면 node verification/detail-range/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/detail-range/record.mjs';

test('카메라와 전차가 움직이는 동안 그린 묶음과 칸이 같다', async () => {
  const known = (await readFile(new URL('../../verification/detail-range/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
