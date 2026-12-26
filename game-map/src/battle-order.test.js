// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 전투를 열고 투입하고 치울 때 조립이 다른 모듈을 부르는 차례와 건네는 값이 그대로인지 본다.
// 일부러 바꿨으면 node verification/battle-open/record.mjs 로 다시 적고, 달라진 줄을 커밋에서 읽는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/battle-open/scenes.mjs';
import { read } from '../../verification/tile-world/record.mjs';

const known = read(await readFile(new URL('../../verification/battle-open/golden.txt', import.meta.url), 'utf8'));

for (const [name, scene] of Object.entries(scenes)) test(name, async () => {
  const lines = await scene(), before = known.get(name);
  const first = lines.findIndex((line, i) => line !== before[i]);
  assert.equal(first, -1, `${first + 1}번째 일이 다르다: "${before[first]}" 이어야 하는데 "${lines[first]}" 이다. 바로 앞: ${lines.slice(Math.max(0, first - 3), first).join(' / ')}`);
  assert.equal(lines.length, before.length);
});
