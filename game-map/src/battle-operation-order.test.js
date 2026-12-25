// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전 화면이 손짓마다 같은 글을 적고 같은 지도를 그리는지 본다. 일부러 바꿨으면 node verification/battle-operation/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/battle-operation/record.mjs';

test('작전 화면을 열고, 길을 고르고, 지도를 끌고, 출발하는 동안 적은 것이 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-operation/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
