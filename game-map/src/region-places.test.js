// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fetchAgain } from '../../game-mode/src/fetch-again.js';
import { loadRegionPlaces } from './mapped/load-scene.js';
import { regionMoves } from './mapped/region-moves.js';

const base = 'https://map.test/data/gyeongan/', root = new URL('../public/data/gyeongan/', import.meta.url);
let day = 0;
/** `stalls` 번째까지의 요청은 응답이 오지 않는다. 뒤의 것은 저장소의 파일로 답한다. */
function line(t, stalls) {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url, { signal } = {}) => {
    if (calls++ < stalls) return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
    try { return new Response(await readFile(new URL(url.slice(base.length), root))); } catch { return new Response(null, { status: 404 }); }
  };
  t.after(() => { globalThis.fetch = original; });
  // 지도 전체가 마지막으로 자료가 온 때를 함께 센다. 시험마다 뒤의 시각에서 시작한다.
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: day += 1e6 });
  t.mock.method(performance, 'now', () => Date.now());
  return () => calls;
}
async function pass(t, ms) { for (let left = ms; left > 0; left -= 500) { t.mock.timers.tick(500); for (let i = 0; i < 20; i++) await new Promise(setImmediate); } }

test('구역의 장소 자료는 응답이 멈추면 끊고 다시 받는다', async t => {
  line(t, 1);
  let found;
  loadRegionPlaces(base).then(places => { found = places; });
  await pass(t, 19_000);
  assert.equal(found, undefined);
  await pass(t, 3000);
  for (let i = 0; i < 200 && !found; i++) await new Promise(setImmediate);
  assert.equal(found.manifest.id, 'gyeongan');
});

test('다시 받아도 멈춰 있으면 옮기지 못했다고 알린다', async t => {
  const calls = line(t, Infinity), failures = [];
  regionMoves({ load: () => loadRegionPlaces(base), show: () => assert.fail('받지 못한 구역'), failed: (id, error) => failures.push([id, error.name]) })('gyeongan');
  await pass(t, 43_000);
  assert.deepEqual(failures, [['gyeongan', 'TimeoutError']]);
  assert.equal(calls(), 2);
});

test('멈춘 전송은 한 번만 다시 받고, 끊긴 전송은 세 번 다시 받는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [error, expected] of [[new DOMException('멈춤', 'TimeoutError'), 2], [new TypeError('끊김'), 4]]) {
    let calls = 0;
    const seen = fetchAgain('/a', { fetcher: async () => { calls++; throw error; } }).catch(reason => reason);
    await pass(t, 6000);
    await seen;
    assert.equal(calls, expected);
  }
});
