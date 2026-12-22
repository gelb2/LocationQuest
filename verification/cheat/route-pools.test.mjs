// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import test from 'node:test';
import assert from 'node:assert/strict';
import { watchPools, checkPools } from './route-pools.mjs';

test('같은 조각을 반복해서 봐도 다른 조각이 칸을 이어받을 때만 다시 센다', () => {
  const a = {}, b = {}, tiles = new Map([['강북', { slot: a }], ['강남', { slot: b }]]);
  const units = { kinds: 32, free: 230, active: 2, resetting: 0, wrecks: 1, taken: 3, returned: 1, reused: 1 };
  const page = { __battle: { field: { tiles }, units: { inventory: () => ({ ...units }) } } };
  watchPools(page);
  const first = page.lapPools();
  assert.deepEqual(first.slots, { assigned: 2, reused: 0, unique: 2 });
  assert.deepEqual(page.lapPools(), first);
  checkPools(first);
  assert.throws(() => checkPools(first, true), /칸을 다시/);
  tiles.delete('강북');
  tiles.set('마포', { slot: a });
  const last = page.lapPools();
  assert.deepEqual(last.slots, { assigned: 3, reused: 1, unique: 2 });
  checkPools(last, true);
  assert.throws(() => checkPools({ ...last, units: { ...units, reused: 0 } }, true), /적 사본/);
  assert.throws(() => checkPools({ ...last, units: { ...units, returned: 2 } }), /반납/);
  assert.throws(() => checkPools({ ...last, units: { ...units, free: 229 } }), /사본 수/);
  for (let i = 0; i < 15; i++) tiles.set(i, { slot: {} });
  assert.throws(() => checkPools(page.lapPools()), /칸 수/);
});
