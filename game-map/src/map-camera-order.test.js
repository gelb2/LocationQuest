// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 지도 카메라: 나누기 전에 적은 기록과 같은지 본다. 일부러 바꿨으면 node verification/map-camera/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/map-camera/record.mjs';

test('손가락·단추·비행으로 움직인 카메라의 자리가 같다', async () => {
  const known = (await readFile(new URL('../../verification/map-camera/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
