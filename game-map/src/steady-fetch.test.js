// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadTile, tileLayers } from './mapped/load-tiles.js';
import { steadyFetch } from './mapped/steady-fetch.js';
import { fetchTileInputs, streamRequests } from './world-real/tile-stream.js';

const limits = { answer: 20_000, body: 10_000 };
const settings = { tileSettings: async () => ({}) };

/** 요청마다 첫 응답과 본문을 시험이 보내는 회선. 끊으면 실제 `fetch` 처럼 요청과 본문이 실패한다. */
function line() {
  const calls = [];
  const fetcher = (url, { signal }) => new Promise((resolve, reject) => {
    let body;
    signal.addEventListener('abort', () => { reject(signal.reason); try { body?.error(signal.reason); } catch { /* 다 받은 본문 */ } });
    calls.push({ url, signal,
      answer: () => resolve(new Response(new ReadableStream({ start(controller) { body = controller; } }))),
      send: text => body.enqueue(new TextEncoder().encode(text)),
      end: () => body.close() });
  });
  return { calls, fetcher };
}
/** 약속과 스트림이 다 돌 때까지 기다린다. */
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(setImmediate); };
async function pass(t, ms) { for (let left = ms; left > 0; left -= 500) { t.mock.timers.tick(Math.min(500, left)); await settle(); } }
function clock(t) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); return () => Date.now(); }
const watched = promise => { const seen = {}; promise.then(value => { seen.value = value; }, error => { seen.error = error.name; }); return seen; };

test('첫 응답이 끝내 오지 않으면 끊는다', async t => {
  const now = clock(t), { calls, fetcher } = line(), seen = watched(steadyFetch({ limits, fetcher, now })('a'));
  await pass(t, 19_500);
  assert.deepEqual(seen, {});
  await pass(t, 1000);
  assert.equal(seen.error, 'TimeoutError');
  assert.equal(calls[0].signal.aborted, true);
});

test('받는 도중 자료가 멈추면 첫 응답보다 짧게 기다리고 끊는다', async t => {
  const now = clock(t), { calls, fetcher } = line(), seen = watched(steadyFetch({ limits, fetcher, now })('a').then(response => response.text()));
  await pass(t, 15_000);
  calls[0].answer(); await settle();
  calls[0].send('가'); await settle();
  await pass(t, 9500);
  assert.deepEqual(seen, {});
  await pass(t, 1000);
  assert.equal(seen.error, 'TimeoutError');
});

test('느려도 자료가 오고 있으면 다 받는다', async t => {
  const now = clock(t), { calls, fetcher } = line(), seen = watched(steadyFetch({ limits, fetcher, now })('a').then(response => response.text()));
  await pass(t, 19_000);
  calls[0].answer(); await settle();
  for (let i = 0; i < 30; i++) { await pass(t, 9000); calls[0].send('1'); await settle(); }
  calls[0].end(); await settle();
  assert.equal(seen.value, '1'.repeat(30));
});

test('앞 파일이 회선을 다 쓰는 동안 첫 응답을 기다리는 파일을 끊지 않는다', async t => {
  const now = clock(t), { calls, fetcher } = line(), steady = steadyFetch({ limits, fetcher, now });
  watched(steady('a').then(response => response.text()));
  const waiting = watched(steady('b').then(response => response.text()));
  calls[0].answer(); await settle();
  for (let i = 0; i < 20; i++) { await pass(t, 5000); calls[0].send('1'); await settle(); }
  assert.deepEqual(waiting, {});
  calls[1].answer(); await settle();
  calls[1].send('나'); calls[1].end(); await settle();
  assert.equal(waiting.value, '나');
});

test('조각이 떠나면 시간 제한과 관계없이 바로 끊는다', async t => {
  const now = clock(t), { calls, fetcher } = line(), leave = new AbortController();
  const seen = watched(steadyFetch({ limits, fetcher, now })('a', { signal: leave.signal }));
  leave.abort(); await settle();
  assert.equal(seen.error, 'AbortError');
  assert.equal(calls[0].signal.aborted, true);
});

test('응답이 멈춘 조각 셋이 요청 한도를 놓아 다른 조각을 받고, 때가 되면 다시 받는다', async t => {
  const now = clock(t), text = '{}', digest = createHash('sha256').update(text).digest('hex');
  const layers = Object.fromEntries(tileLayers.map(name => [name, [digest, text.length]]));
  let broken = true;
  const steady = steadyFetch({ limits, now, fetcher: (url, { signal }) => broken
    ? new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))) : Promise.resolve(new Response(text)) });
  const tiles = new Map(), asked = [];
  const request = tile => fetchTileInputs(tile, { settings, wait: async () => {}, layers: ({ id, controller }) =>
    loadTile('/', { tiles: { [id]: { layers } } }, id, { fetcher: steady, signal: controller.signal }) }).then(found => { if (found) tile.state = 'reading'; }, () => {});
  const open = id => { const slot = {}, tile = { id, slot, controller: new AbortController() }; slot.tile = tile; tiles.set(id, tile); asked.push(id); request(tile); return true; };
  const wanted = ['1_1', '2_1', '3_1', '4_1'];
  streamRequests(tiles, wanted, 3, open, request, now());
  await settle();
  streamRequests(tiles, wanted, 3, open, request, now());
  assert.deepEqual(asked, ['1_1', '2_1', '3_1']);
  await pass(t, 41_000);
  assert.deepEqual([...tiles.values()].map(tile => tile.state), ['failed', 'failed', 'failed']);
  broken = false;
  await pass(t, 1000);
  for (let turn = 0; turn < 3; turn++) { streamRequests(tiles, wanted, 3, open, request, performance.now() + 9000); await settle(); }
  assert.deepEqual([...tiles.values()].map(tile => [tile.id, tile.state]), wanted.map(id => [id, 'reading']));
});

test('지도 조각과 건물 설정은 멈춘 전송을 끊는 요청으로 받는다', () => {
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  // 저장소에 없는 파일은 저장소가 이 요청으로 받는다.
  const shelf = readFileSync(new URL('./mapped/map-shelf.js', import.meta.url), 'utf8');
  assert.match(shelf, /const served = tileBundles\(\{ fetcher: mapFetch,/);
  assert.match(shelf, /export function mapShelf\(\{[^}]*fetcher = served,/);
  assert.match(world, /loadBuildingSettings\(\{ base, signal, fetcher: shelf\.fetch,/);
  const request = readFileSync(new URL('./world-real/tile-request.js', import.meta.url), 'utf8');
  assert.match(world, /tileRequest\(base, index, \{ signal, shelf, unpack: unpackInWorker \}\)/);
  assert.match(world, /fetchTileInputs\(tile, \{ layers: requestLayers,/);
  assert.match(request, /loadTile\(base, \{ tiles: \{ \[id\]: entry \} \}, id, \{ signal, packedLayers, fetcher: shelf\.fetch, unpack \}\)/);
});
