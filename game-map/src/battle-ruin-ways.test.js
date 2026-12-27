// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ways } from '../../verification/cut-alloc/ways.mjs';

const golden = JSON.parse(readFileSync(new URL('../../verification/cut-alloc/golden-ways.json', import.meta.url)));

test('밀기·맞기·지나치기·닫았다 열기·되돌리기는 부른 차례와 지운 좌표까지 적어 둔 기록과 같다', async () => {
  const { random } = Math;
  try {
    const out = await ways();
    for (const [name, value] of Object.entries(golden)) assert.deepEqual(out[name], value, name);
  } finally { Math.random = random; }
});
