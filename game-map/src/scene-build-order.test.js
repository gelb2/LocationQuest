// 정본: [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
// 구역 장면의 조립이 모듈을 같은 차례와 같은 인자로 부르는지 본다. 일부러 바꿨으면 node verification/scene-build/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/scene-build/record.mjs';

test('구역 장면을 짓고, 둘레를 붙이고, 빛과 걸음을 받는 차례가 같다', async () => {
  const known = (await readFile(new URL('../../verification/scene-build/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await scenes()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
