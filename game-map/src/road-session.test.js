// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import index from '../public/cities/seoul/tiles/index.json' with { type: 'json' };

const originalMedia = globalThis.matchMedia;
globalThis.matchMedia = () => ({ matches: true });
const { roadSession } = await import('./battle/road-session.js');
if (originalMedia) globalThis.matchMedia = originalMedia; else delete globalThis.matchMedia;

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

test('작전 화면과 전투가 도로망을 공유하고 큰 그림과 작은 그림을 따로 만들고 닫는다', async t => {
  const { workers, fetched, controller } = fixture(t);
  let closed = 0;
  const bitmaps = [], transferred = [];
  const first = prepareOperation({ index, base, signal: controller.signal });
  const game = roadSession(base);
  t.after(game.close);
  const worker = workers[0];
  globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { Object.assign(this, { width, height }); }
    getContext() { return this.context = { setTransform() {}, fill() {}, stroke() {} }; }
    transferToImageBitmap() {
      const { width, height, context: { fillStyle, strokeStyle, lineWidth } } = this;
      const image = { width, height, fillStyle, strokeStyle, lineWidth, close() { closed++; } };
      bitmaps.push(image);
      return image;
    }
  };
  globalThis.self = { postMessage(data, transfer) { if (transfer) transferred.push(transfer); worker.answer(data); } };
  const isolated = registerHooks({ resolve(name, context, next) {
    if (name.endsWith('/arrivals.js') && context.parentURL?.endsWith('/navigation-worker.js')) {
      return { shortCircuit: true, url: 'data:text/javascript,export function onArrival() {}' };
    }
    return next(name, context);
  } });
  await import('./battle/navigation-worker.js').finally(() => isolated.deregister());
  const map = game.picture();
  const names = game.dongs([30, -80]);
  assert.deepEqual(worker.messages.map(({ map, largeMap }) => [map, largeMap]), [[undefined, true], [undefined, undefined], [0.5, undefined]]);
  await Promise.all(worker.messages.slice().reverse().map(data => self.onmessage({ data })));
  const small = await map;
  assert.equal(bitmaps.length, 2);
  assert.equal(small.large, undefined);
  assert.equal(small.image, bitmaps[0]);
  assert.deepEqual(bitmaps.map(({ width, height, fillStyle, strokeStyle, lineWidth }) => [width, height, fillStyle, strokeStyle, lineWidth]), [
    [1281, 1036, '#304e56', '#62736a', 20],
    [2561, 2072, '#285873', '#526662', 15],
  ]);
  assert.deepEqual(transferred, [[bitmaps[0]], [bitmaps[1]]]);
  const prepared = await first;
  const shared = await game.largePicture();
  assert.equal(shared.large, bitmaps[1]);
  assert.equal(shared.image, undefined);
  assert.deepEqual(shared.bounds, small.bounds);
  assert.equal(prepared.defaults.routes.length, 4);
  for (const route of prepared.defaults.routes) assert.ok(route.paths.length > 0 && route.metres > 0);
  const [x, z] = prepared.origin;
  const at = prepared.dongs.at(x, z);
  assert.ok(at && prepared.dongs.name(at));
  assert.equal((await names).at(x + 30, z - 80), at);
  assert.deepEqual(fetched.sort(), ['dongs.json.gz', 'roads.bin.gz']);
  controller.abort();
  assert.equal(closed, 0, '큰 지도를 쓰는 다른 화면이 남아 있다');
  game.releaseLargePicture();
  assert.equal(closed, 1);
  assert.equal(await game.picture(), small);
  const reopened = game.largePicture();
  await self.onmessage({ data: worker.messages.at(-1) });
  assert.equal((await reopened).large, bitmaps[2]);
  assert.deepEqual([bitmaps[2].width, bitmaps[2].height], [2561, 2072]);
  game.releaseLargePicture();
  assert.equal(closed, 2);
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
  assert.equal(closed, 3);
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

test('한 화면에서 빠진 응답은 다른 화면의 요청으로 처리하지 않고 늦은 그림을 닫는다', async t => {
  const { workers } = fixture(t);
  const other = roadSession('/game-map/cities/gwangju/'), game = roadSession(base);
  t.after(game.close); t.after(other.close);
  const seen = [], request = game.picture(), later = other.request({ stops: [] });
  assert.equal(workers.length, 2);
  game.close();
  await assert.rejects(request, { name: 'AbortError' });
  workers[0].answer({ id: 1, map: { image: { close: () => seen.push(1) } } });
  assert.deepEqual(seen, [1]);
  workers[1].answer({ id: 1, paths: [[1, 3]] });
  assert.deepEqual((await later).paths, [[1, 3]]);
});

test('큰 그림이 늦게 오면 닫고, 응답 전에 다시 열면 그 요청을 이어 쓴다', async t => {
  const { workers } = fixture(t), game = roadSession(base);
  t.after(game.close);
  const small = game.picture(), worker = workers[0];
  const image = { close() { this.closed = true; } };
  assert.deepEqual(worker.messages.map(({ map, largeMap }) => [map, largeMap]), [[0.5, undefined]]);
  worker.answer({ id: worker.messages[0].id, map: { image } });
  await small;
  const late = game.largePicture();
  game.releaseLargePicture();
  const bitmap = { close() { this.closed = true; } };
  worker.answer({ id: worker.messages.at(-1).id, map: { large: bitmap } });
  await late;
  assert.ok(bitmap.closed);
  assert.ok(!image.closed);
  const opening = game.largePicture();
  game.releaseLargePicture();
  assert.equal(game.largePicture(), opening);
  assert.equal(worker.messages.length, 3);
  const fresh = { close() { this.closed = true; } };
  worker.answer({ id: worker.messages.at(-1).id, map: { large: fresh } });
  assert.equal((await opening).large, fresh);
  assert.ok(!fresh.closed);
  game.releaseLargePicture();
  assert.ok(fresh.closed && !image.closed);
});
