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

test('마지막에 고른 구역의 자료를 못 받으면 알리고, 다시 고르면 옮긴다', async () => {
  const { waits, shown, failures, move } = site();
  const first = move('jamsil');
  waits.jamsil.reject(new TypeError('끊김'));
  await first;
  assert.deepEqual([failures, shown], [['jamsil'], []]);
  const again = move('jamsil');
  waits.jamsil.resolve('잠실');
  await again;
  assert.deepEqual([failures, shown], [['jamsil'], [['jamsil', '잠실']]]);
});

test('다른 구역을 고른 뒤 온 실패는 알리지 않는다', async () => {
  const { waits, shown, failures, move } = site();
  const first = move('jamsil'), second = move('hongdae');
  waits.jamsil.reject(new TypeError('끊김'));
  await first;
  waits.hongdae.resolve('홍대');
  await second;
  assert.deepEqual([failures, shown], [[], [['hongdae', '홍대']]]);
});

test('탐색 상태 줄은 고른 언어와 상관없이 한국어로 적는다', () => {
  const explorer = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  assert.match(explorer, /status\.textContent=`\$\{title\} 지도 자료를 받지 못해 옮기지 못했습니다\. 목록에서 다시 고르세요\.`;/);
  assert.doesNotMatch(explorer, /status\.textContent=[^;]*\bsay\(/);
  assert.doesNotMatch(explorer, /tellTongue/);
});

test('구역 목록은 이 순서로 옮긴다', () => {
  const explorer = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  assert.match(explorer, /if\(renderer\?\.tiled&&!board\)return moveRegion\(chosen\);/);
  assert.match(explorer, /const moveRegion=regionMoves\(\{/);
});
