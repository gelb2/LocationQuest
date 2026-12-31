// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { roadSession } from './battle/road-session.js';
import index from '../public/cities/seoul/tiles/index.json' with { type: 'json' };

const hook = registerHooks({ resolve(name, context, next) {
  return name.endsWith('.css') ? { shortCircuit: true, url: 'data:text/javascript,' } : next(name, context);
} });
await import('./shared/copy/language.fixture.js');
const { prepareOperation } = await import('./battle/operation.js').finally(() => hook.deregister());
const base = '/game-map/cities/seoul/';

function fixture(t) {
  const original = globalThis.fetch;
  const workers = [], fetched = [];
  globalThis.location = new URL('http://localhost/');
  globalThis.fetch = async url => {
    const file = new URL(url, location).pathname.split('/').at(-1);
    assert.ok(['dongs.json.gz', 'roads.bin.gz'].includes(file));
    fetched.push(file);
    return new Response(await readFile(new URL('../public/cities/seoul/navigation/' + file, import.meta.url)));
  };
  globalThis.Worker = class {
    messages = [];
    constructor() { workers.push(this); }
    terminate() { this.closed = true; }
    postMessage(data) { this.messages.push(data); }
    answer(data) { this.onmessage({ data }); }
  };
  t.after(() => {
    delete globalThis.location; delete globalThis.Worker; globalThis.fetch = original;
    delete globalThis.self; delete globalThis.Path2D; delete globalThis.OffscreenCanvas;
  });
  const controller = new AbortController();
  t.after(() => controller.abort());
  return { controller, workers, fetched };
}

test('작전 화면과 공용 지도에서 도로망·경로·동 이름·그림을 공유하고 마지막 화면을 닫을 때 해제한다', async t => {
  const { workers, fetched, controller } = fixture(t);
  let closed = 0;
  const first = prepareOperation({ index, base, signal: controller.signal });
  const game = roadSession(base);
  t.after(game.close);
  const worker = workers[0];
  globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
  globalThis.OffscreenCanvas = class {
    getContext() { return { setTransform() {}, fill() {}, stroke() {} }; }
    transferToImageBitmap() { return { close() { closed++; } }; }
  };
  globalThis.self = { postMessage(data) { worker.answer(data); } };
  await import('./battle/navigation-worker.js');
  const map = game.picture();
  const names = game.dongs([30, -80]);
  assert.equal(worker.messages.length, 2);
  await Promise.all(worker.messages.map(data => self.onmessage({ data })));
  const prepared = await first;
  assert.equal(prepared.raster, await map);
  assert.equal(prepared.defaults.routes.length, 4);
  for (const route of prepared.defaults.routes) assert.ok(route.paths.length > 0 && route.metres > 0);
  const [x, z] = prepared.origin;
  const at = prepared.dongs.at(x, z);
  assert.ok(at && prepared.dongs.name(at));
  assert.equal((await names).at(x + 30, z - 80), at);
  assert.deepEqual(fetched.sort(), ['dongs.json.gz', 'roads.bin.gz']);
  controller.abort();
  assert.equal(closed, 0);
  const request = game.request({ from: [x, z], stops: [] });
  await self.onmessage({ data: worker.messages.at(-1) });
  assert.deepEqual((await request).paths, []);
  const from = [x + .125, z - .375], grid = [32000.5, -19000.7], scene = [from[0] + grid[0], from[1] + grid[1]];
  const fields = { from, stops: [[x + 500, z - 250, 50]] };
  const full = game.request(fields), distance = game.request({ ...fields, distance: { grid, from: scene } });
  await self.onmessage({ data: worker.messages.at(-1) });
  const { paths } = await full;
  assert.equal(paths.length, 1);
  let metres = 0, last = scene;
  for (const [px, pz] of paths[0]) {
    const point = [px + grid[0], pz + grid[1]];
    metres += Math.hypot(point[0] - last[0], point[1] - last[1]); last = point;
  }
  const { id } = worker.messages.at(-1);
  await self.onmessage({ data: worker.messages.at(-1) });
  assert.deepEqual(await distance, { id, metres });
  assert.equal(workers.length, 1);
  game.close(); game.close();
  assert.equal(closed, 2);
  assert.equal(worker.closed, true);
});

test('거리를 표시할 지도에서 나가거나 다시 열면 대기 중인 옛 요청을 작업자에게 보내지 않는다', async t => {
  const { workers } = fixture(t), game = roadSession(base);
  t.after(game.close);
  const old = new AbortController(), latest = new AbortController();
  const drive = game.request({ stops: [] }), worker = workers[0];
  const label = (n, signal) => game.request({ distance: { grid: [0, 0], from: [0, 0] }, stops: [[n, 0]] }, signal);
  const stale = [label(10, old.signal), label(20, old.signal)];
  assert.equal(worker.messages.length, 1);
  old.abort();
  for (const request of stale) await assert.rejects(request, { name: 'AbortError' });
  const a = label(30, latest.signal), b = label(40, latest.signal);
  worker.answer({ id: worker.messages[0].id, paths: [] });
  await drive;
  assert.deepEqual(worker.messages.at(-1).stops, [[30, 0]]);
  assert.equal(worker.messages.length, 2);
  latest.abort();
  await assert.rejects(b, { name: 'AbortError' });
  const replacement = label(50);
  assert.equal(worker.messages.length, 2, '한 건이 끝날 때까지 다음 거리는 페이지에서 기다린다');
  worker.answer({ id: worker.messages[1].id, metres: 30 });
  await a;
  assert.deepEqual(worker.messages.at(-1).stops, [[50, 0]]);
  worker.answer({ id: worker.messages[2].id, metres: 50 });
  assert.equal((await replacement).metres, 50);
});

test('도로망을 처음 받는 동안 지도를 닫으면 거리 계산을 시작하지 않는다', async t => {
  const { workers } = fixture(t), game = roadSession(base), view = new AbortController();
  t.after(game.close);
  const fields = { distance: { grid: [0, 0], from: [0, 0] }, stops: [[15, 0]] };
  const distance = game.request(fields, view.signal), worker = workers[0];
  assert.deepEqual(worker.messages.map(({ ready, stops }) => [ready, stops]), [[true, undefined]]);
  view.abort();
  await assert.rejects(distance, { name: 'AbortError' });
  worker.answer({ id: worker.messages[0].id });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(worker.messages.length, 1);
  const next = game.request(fields);
  assert.deepEqual(worker.messages[1].stops, fields.stops);
  worker.answer({ id: worker.messages[1].id, metres: 15 });
  assert.equal((await next).metres, 15);
});

test('도로망 작업자가 멈추면 대기 중인 지도와 경로를 함께 거부하고 새 요청은 다시 시작한다', async t => {
  const { workers } = fixture(t);
  const game = roadSession(base);
  t.after(game.close);
  const map = game.picture(), travel = game.request({ stops: [] });
  workers[0].onerror();
  await assert.rejects(map, /도로망/);
  await assert.rejects(travel, /도로망/);
  assert.equal(workers[0].closed, true);
  const later = game.request({ stops: [] });
  assert.equal(workers.length, 2);
  game.close();
  await assert.rejects(later, { name: 'AbortError' });
  assert.ok(workers[1].closed);
});

test('한 화면에서 빠진 응답은 다른 화면의 요청으로 처리하지 않고 늦은 그림 둘을 닫는다', async t => {
  const { workers } = fixture(t);
  const other = roadSession('/game-map/cities/gwangju/'), game = roadSession(base);
  t.after(game.close); t.after(other.close);
  const seen = [], request = game.picture(), later = other.request({ stops: [] });
  assert.equal(workers.length, 2);
  game.close();
  await assert.rejects(request, { name: 'AbortError' });
  workers[0].answer({ id: 1, map: { image: { close: () => seen.push(1) }, large: { close: () => seen.push(2) } } });
  assert.deepEqual(seen, [1, 2]);
  workers[1].answer({ id: 1, paths: [[1, 3]] });
  assert.deepEqual((await later).paths, [[1, 3]]);
});
