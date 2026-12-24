// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { regionMoves } from './mapped/region-moves.js';

/** 구역마다 자료가 오는 때를 시험이 정한다. */
function site() {
  const waits = {}, shown = [], failures = [];
  const load = id => (waits[id] = Promise.withResolvers()).promise;
  const move = regionMoves({ load, show: (id, found) => shown.push([id, found]), failed: id => failures.push(id) });
  return { waits, shown, failures, move };
}

test('두 구역을 잇달아 고르면 먼저 고른 자료가 늦게 와도 마지막 구역에 머문다', async () => {
  const { waits, shown, move } = site();
  const first = move('jamsil'), second = move('hongdae');
  waits.hongdae.resolve('홍대');
  await second;
  waits.jamsil.resolve('잠실');
  await first;
  assert.deepEqual(shown, [['hongdae', '홍대']]);
});

test('먼저 고른 자료가 먼저 와도 마지막 구역만 연다', async () => {
  const { waits, shown, move } = site();
  const first = move('jamsil'), second = move('hongdae');
  waits.jamsil.resolve('잠실');
  await first;
  assert.deepEqual(shown, []);
  waits.hongdae.resolve('홍대');
  await second;
  assert.deepEqual(shown, [['hongdae', '홍대']]);
});

test('구역 목록은 이 순서로 옮긴다', () => {
  const explorer = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  assert.match(explorer, /if\(renderer\?\.tiled&&!board\)return moveRegion\(chosen\);/);
  assert.match(explorer, /const moveRegion=regionMoves\(\{/);
});
