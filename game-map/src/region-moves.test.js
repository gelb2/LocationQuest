// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ui as de } from './battle/copy/de.js';
import { ui as en } from './battle/copy/en.js';
import { ui as ja } from './battle/copy/ja.js';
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

test('못 옮긴 안내는 네 언어로 있고 상태 줄에 낸다', () => {
  const explorer = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  const text = explorer.match(/status\.textContent=say\('([^']+)',\{NAME:placeName\(/)?.[1];
  assert.ok(text);
  for (const pack of [en, ja, de]) assert.match(pack[text] ?? '', /\{NAME\}/);
});

test('구역 목록은 이 순서로 옮긴다', () => {
  const explorer = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  assert.match(explorer, /if\(renderer\?\.tiled&&!board\)return moveRegion\(chosen\);/);
  assert.match(explorer, /const moveRegion=regionMoves\(\{/);
});
