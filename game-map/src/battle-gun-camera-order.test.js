// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
// 건카메라가 데우기와 교전 장면마다 같은 것을 같은 자리에 그리고 렌더러를 되돌리는지 본다. 일부러 바꿨으면 node verification/gun-camera/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/gun-camera/record.mjs';

test('건카메라가 고른 적과 그린 순서, 돌려놓은 렌더러 상태가 같다', async () => {
  const known = (await readFile(new URL('../../verification/gun-camera/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
