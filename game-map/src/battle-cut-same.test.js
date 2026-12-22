// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scenario, sections } from '../../verification/cut-alloc/scenario.mjs';

const golden = JSON.parse(readFileSync(new URL('../../verification/cut-alloc/golden.json', import.meta.url)));
const random = Math.random;

test('절단·단면 함수는 버퍼를 고정하기 전과 같은 값을 낸다', async () => {
  try { assert.deepEqual(await sections(), golden.sections); }
  finally { Math.random = random; }
});

test('실제 건물의 파괴는 절단면·파편 위치·색·먼지·난수 차례가 버퍼를 고정하기 전과 같다', async () => {
  try {
    const { out } = await scenario();
    for (const [name, value] of Object.entries(golden.battle)) assert.deepEqual(out[name], value, name);
    assert.equal(Object.keys(out).length, Object.keys(golden.battle).length);
  } finally { Math.random = random; }
});
