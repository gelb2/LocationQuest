// 정본: [명령 메뉴](../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 메뉴가 키와 손가락마다 같은 것을 적고 전투에 같은 일을 시키는지 본다. 일부러 바꿨으면 node verification/battle-command/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/battle-command/record.mjs';

test('명령 메뉴를 키·칸·손가락으로 열고 고르고 닫는 동안 적은 것이 같다', async () => {
  const known = (await readFile(new URL('../../verification/battle-command/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
