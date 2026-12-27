// 정본: [음악 플레이어](../../design/BATTLE-CANON.md#음악-플레이어)
// 음악 플레이어가 누름·유튜브 액자의 말·시간마다 같은 것을 적고 시키는지 본다. 일부러 바꿨으면 node verification/music-player/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/music-player/record.mjs';

test('곡을 고르고 틀고 끊기고 옮기는 동안 플레이어가 적고 시킨 것이 같다', async () => {
  const known = (await readFile(new URL('../../verification/music-player/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
