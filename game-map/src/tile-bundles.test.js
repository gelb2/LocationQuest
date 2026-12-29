// 정본: [클라우드플레어 워커](../../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { packRest } from '../tools/pack-rest.mjs';
import { fetchPacked } from './mapped/load-scene.js';
import { mapShelf, splitPack } from './mapped/map-shelf.js';
import { tileBundles } from './mapped/tile-bundles.js';

const base = 'https://lq.test/game-map/cities/seoul/';
const surface = 'tiles/1_1/surface-aaaaaaaaaaaa.bin.gz', edge = 'tiles/1_1/edge-cccccccccccc.json', mesh = 'buildings/meshes/1_1-bbbbbbbbbbbb.bin.gz';
const model = 'buildings/models/dddddddddddd.json.gz';
function pack(files) {
  const head = Buffer.from(JSON.stringify(files.map(([name, data]) => [name, data.length]))), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, ...files.map(([, data]) => Buffer.from(data))]);
}
const body = pack([[model, 'model'], [surface, 'surface'], [edge, '{}'], [mesh, 'mesh']]), file = 'rest/1_1-111111111111.bin';
function server({ list = { v: 1, tiles: { '1_1': file } }, pieces = {} } = {}) {
  const asked = [], sent = [];
  const fetcher = async (url, options) => {
    const name = url.replace(base, '');
    asked.push(name); sent.push(options);
    if (pieces[name]) return pieces[name](options);
    if (name === 'tiles/bundles.json') return list ? Response.json(list) : new Response(null, { status: 404 });
    if (name === file) return new Response(body);
    return new Response('낱개 ' + name);
  };
  return { asked, sent, fetcher };
}
const text = async response => (await response).text();

test('조각의 파일은 묶음 하나를 받아 모두 꺼내 주고, 부품 모형도 거기서 나온다', async () => {
  const { asked, fetcher } = server(), bundled = tileBundles({ fetcher, split: splitPack });
  assert.deepEqual(await Promise.all([text(bundled(base + surface)), text(bundled(base + edge))]), ['surface', '{}']);
  assert.equal(await text(bundled(base + mesh)), 'mesh');
  assert.equal(await text(bundled(base + model)), 'model');
  assert.deepEqual(asked, ['tiles/bundles.json', file]);
  assert.equal(await text(bundled(base + 'tiles/index.json')), '낱개 tiles/index.json');
});

test('원본만 담긴 작은 층은 서버에 압축본을 묻지 않는다', async () => {
  const { asked, fetcher } = server(), bundled = tileBundles({ fetcher, split: splitPack });
  const bytes = await fetchPacked(base + edge, bundled, undefined, 100);
  assert.equal(Buffer.from(bytes).toString(), '{}');
  assert.deepEqual(asked, ['tiles/bundles.json', file]);
});

test('첫 로딩 묶음에서 원본만 꺼낸 층도 압축본을 서버에 묻지 않는다', async () => {
  const asked = [], shelf = mapShelf({ store: undefined, fetcher: async url => { asked.push(url.replace(base, '')); return new Response(pack([[edge, '{}']])); } });
  await shelf.receive(base, [{ file: 'flight/1_1-222222222222.bin', bytes: 2, tiles: ['1_1'] }]);
  assert.equal(Buffer.from(await fetchPacked(base + edge, shelf.fetch, undefined, 100)).toString(), '{}');
  assert.deepEqual(asked, ['flight/1_1-222222222222.bin']);
});

test('목록이 없는 서버와 목록에 없는 조각은 이름 그대로 받는다', async () => {
  const none = server({ list: null }), bundled = tileBundles({ fetcher: none.fetcher, split: splitPack });
  assert.equal(await text(bundled(base + surface)), '낱개 ' + surface);
  assert.equal(await text(bundled(base + mesh)), '낱개 ' + mesh);
  assert.deepEqual(none.asked, ['tiles/bundles.json', surface, mesh]);
  const other = server(), again = tileBundles({ fetcher: other.fetcher, split: splitPack });
  assert.equal(await text(again(base + 'tiles/2_2/surface-aaaaaaaaaaaa.bin.gz')), '낱개 tiles/2_2/surface-aaaaaaaaaaaa.bin.gz');
});

test('앞 배포에서 연 페이지의 옛 파일 이름과 없어진 묶음은 낱개로 받는다', async () => {
  const old = 'tiles/1_1/surface-000000000000.bin.gz';
  const { asked, fetcher } = server(), bundled = tileBundles({ fetcher, split: splitPack });
  assert.equal(await text(bundled(base + old)), '낱개 ' + old);
  assert.deepEqual(asked, ['tiles/bundles.json', file, old]);
  const gone = server({ pieces: { [file]: () => new Response(null, { status: 404 }) } }), later = tileBundles({ fetcher: gone.fetcher, split: splitPack });
  assert.equal(await text(later(base + surface)), '낱개 ' + surface);
});

test('서버 오류는 그대로 알리고 다음 부름에 묶음을 다시 받는다', async () => {
  let fail = 1;
  const { asked, fetcher } = server({ pieces: { [file]: () => fail-- > 0 ? new Response(null, { status: 503 }) : new Response(body) } });
  const bundled = tileBundles({ fetcher, split: splitPack });
  assert.equal((await bundled(base + surface)).status, 503);
  assert.equal(await text(bundled(base + surface)), 'surface');
  assert.deepEqual(asked, ['tiles/bundles.json', file, file]);
});

test('기다리던 곳이 모두 그만두면 묶음 받기를 끊는다', async () => {
  let started;
  const coming = new Promise(resolve => { started = resolve; });
  const { sent, fetcher } = server({ pieces: { [file]: ({ signal }) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); started(); }) } });
  const bundled = tileBundles({ fetcher, split: splitPack }), one = new AbortController(), two = new AbortController();
  const first = bundled(base + surface, { signal: one.signal }), second = bundled(base + mesh, { signal: two.signal });
  await coming;
  one.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.equal(sent[1].signal.aborted, false);
  two.abort();
  await assert.rejects(second, { name: 'AbortError' });
  assert.equal(sent[1].signal.aborted, true);
});

test('해시가 다른 조각은 브라우저 캐시를 지나 다시 받는다', async () => {
  const { sent, fetcher } = server(), bundled = tileBundles({ fetcher, split: splitPack });
  await bundled(base + surface);
  bundled.forget('1_1');
  await bundled(base + surface);
  assert.equal(sent.at(-1).cache, 'reload');
});

test('첫 로딩에 없는 조각도 모두 묶고 묶음 이름을 적는다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-rest-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (name, data) => { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), data); };
  const layers = { surface: ['a'.repeat(64), 500, 'a'.repeat(12)] };
  write('tiles/1_1/surface-aaaaaaaaaaaa.bin.gz', 'one'); write('tiles/2_1/surface-aaaaaaaaaaaa.bin.gz', 'two');
  write('tiles/index.json', JSON.stringify({ tiles: { '1_1': { layers }, '2_1': { layers } }, flight: { packs: [{ file: 'flight/1_1-333333333333.bin', tiles: ['1_1'] }] } }));
  const rest = packRest(root), list = JSON.parse(readFileSync(join(root, 'tiles/bundles.json')));
  assert.deepEqual(rest.map(({ tiles }) => tiles), [['2_1']]);
  assert.deepEqual(list, { v: 1, tiles: { '1_1': 'flight/1_1-333333333333.bin', '2_1': rest[0].file } });
});

test('닫은 지도의 목록이 늦게 와도 다시 받기를 시작하지 않는다', async () => {
  const list = Promise.withResolvers(), paths = [];
  const bundled = tileBundles({ fetcher: url => { paths.push(url); return list.promise; }, split: splitPack });
  const waiting = bundled(base + edge);
  bundled.clear();
  list.resolve(Response.json({ v: 1, tiles: { '1_1': file } }));
  await assert.rejects(waiting, { name: 'AbortError' });
  assert.deepEqual(paths, [base + 'tiles/bundles.json']);
  assert.equal(bundled.stats().bundles, 0);
});

test('묶음을 푸는 도중 지도를 닫으면 대기를 풀고 뒤늦은 모형과 조각을 버린다', async () => {
  const ready = Promise.withResolvers(), release = Promise.withResolvers(), ended = Promise.withResolvers();
  const { fetcher } = server();
  const bundled = tileBundles({ fetcher, async split(body, handlers) {
    ready.resolve();
    await release.promise;
    try { handlers.file(model, new Uint8Array(100)); } finally { ended.resolve(); }
  } });
  const waiting = bundled(base + mesh);
  await ready.promise;
  bundled.clear();
  await assert.rejects(waiting, { name: 'AbortError' });
  release.resolve();
  await ended.promise;
  assert.deepEqual(bundled.stats(), { bundles: 0, models: 0, bytes: 0, limit: 8e6 });
});
