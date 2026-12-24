// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작은 지도와 큰 지도가 손짓과 시간마다 같은 것을 그리고 적는지 본다. 일부러 바꿨으면 node verification/navigation-maps/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/navigation-maps/record.mjs';

test('작은 지도와 큰 지도를 열고 찍고 끌고 출발하는 동안 그린 것이 같다', async () => {
  const known = (await readFile(new URL('../../verification/navigation-maps/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  now.forEach((line, i) => assert.equal(line, known[i]));
  assert.equal(now.length, known.length);
});
