// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferPool, mapBuffers } from './mapped/buffer-pool.js';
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

test('유휴 시간이 지나면 넘친 배열만 비우고 재사용 배열과 대여 중인 배열을 보존한다', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const bytes = 65536, pool = new BufferPool({ limit: bytes, largest: bytes, surplus: bytes * 2, surplusIdle: 1500 });
  const lent = pool.array(Uint8Array, bytes).fill(7);
  const returned = Array.from({ length: 3 }, () => pool.take(bytes));
  pool.give(returned[0]); pool.give(returned[1]);
  t.mock.timers.tick(1000);
  pool.give(returned[2]);
  t.mock.timers.tick(1499);
  assert.equal(pool.surplusHeld, bytes * 2);
  t.mock.timers.tick(1);
  assert.deepEqual([pool.held, pool.surplusHeld, pool.dropped], [bytes, 0, 2]);
  assert.ok(lent.length === bytes && lent.every(n => n === 7));
  pool.trimSurplus();
  assert.equal(pool.take(bytes).byteLength, bytes);
  assert.equal(pool.reused, 1);
  pool.recycle(lent);
  pool.clear();
});
