// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapBuffers } from './mapped/buffer-pool.js';
import { settling } from './world-real/tile-memory.js';

test('데스크톱은 전투 화면을 열 때만 풀을 비우고 전체 수거를 한 번 하고, 터치 기기는 로딩의 끝에서만 수거한다', async () => {
  for (const [handheld, atLoading, atBattle] of [[false, 0, 1], [true, 1, 0]]) {
    let calls = 0, held;
    const { settleMemory, settleBattle } = settling({
      async whole() { assert.ok(handheld); calls++; held = mapBuffers.held; },
      requestWhole() { assert.ok(!handheld); calls++; held = mapBuffers.held; },
    }, handheld);
    mapBuffers.recycle(mapBuffers.array(Uint8Array, 100_000));
    const before = mapBuffers.held;
    assert.ok(before > 0);
    await settleMemory();
    assert.deepEqual([calls, mapBuffers.held], [atLoading, before], '첫 화면에서는 풀을 비우지 않는다');
    assert.equal(settleBattle(), undefined, '수거 통지를 기다리지 않는다');
    assert.deepEqual([calls - atLoading, mapBuffers.held], [atBattle, handheld ? before : 0]);
    if (!handheld) assert.equal(held, 0, '풀을 비운 뒤에 수거한다');
  }
});
