// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 광주 일러스트 3D 지도: 나누기 전에 적은 기록과 같은지 본다. 일부러 바꿨으면 node verification/illustration-3d/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/illustration-3d/record.mjs';

test('장면의 물체와 빛, 누름과 치우기가 같다', async () => {
  const known = (await readFile(new URL('../../verification/illustration-3d/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
