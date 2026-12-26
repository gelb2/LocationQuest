// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 무장고를 열어 고르고, 사고, 끼우고, 끌고, 말을 바꾸고, 닫는 차례가 같은지 본다. 일부러 바꿨으면 node verification/armory/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/armory/record.mjs';

test('무장고를 쓰는 다섯 장면에서 부르는 차례와 화면·시점·전차 관절의 값이 같다', async () => {
  const known = (await readFile(new URL('../../verification/armory/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  let scene, step;
  for (let i = 0; i < Math.max(known.length, now.length); i++) {
    if (known[i]?.startsWith('# ')) scene = known[i]; else if (known[i]?.startsWith('· ')) step = known[i];
    assert.equal(now[i], known[i], `${scene} ${step} (${i + 1}번째 줄)`);
  }
});
