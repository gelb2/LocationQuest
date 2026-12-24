// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapShelf } from './mapped/map-shelf.js';

const base = 'https://lq.test/cities/seoul/';
function pack(name, files, tiles) {
  const head = Buffer.from(JSON.stringify(files.map(([file, data]) => [file, data.length]))), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const body = Buffer.concat([size, head, ...files.map(([, data]) => Buffer.from(data))]);
  return { file: name, bytes: body.length, tiles, body };
}
/** 브라우저 저장소를 흉내 낸다. */
function memory() {
  const kept = new Map(), key = each => new URL(each.url ?? each, base).pathname;
  return { kept, async open() { return {
    async match(path) { return kept.get(key(path))?.clone(); }, async put(path, response) { kept.set(key(path), response); },
    async keys() { return [...kept.keys()].map(path => ({ url: base.slice(0, -14) + path })); }, async delete(request) { return kept.delete(key(request)); },
  }; } };
}
const roads = ['tiles/1_1/roads-aaaaaaaaaaaa.bin.gz', 'road'.repeat(300)], mesh = ['buildings/meshes/2_1-bbbbbbbbbbbb.bin.gz', 'mesh'];
const one = pack('flight/0-111111111111.bin', [roads], ['1_1']), two = pack('flight/1-222222222222.bin', [mesh], ['2_1']);
/** 묶음을 잘게 나눠 보내는 서버. */
const server = (asked, before = () => {}) => async url => {
  asked.push(url.replace(base, ''));
  const found = [one, two].find(each => url.endsWith(each.file)), failed = await before(url);
  if (failed) return failed;
  if (!found) return new Response('서버');
  let at = 0;
  return new Response(new ReadableStream({ pull(control) { if (at >= found.body.length) control.close(); else control.enqueue(new Uint8Array(found.body.subarray(at, at += 7))); } }));
};

test('묶음에서 나눈 파일을 저장소에서 꺼내고, 다시 온 방문은 아무것도 받지 않는다', async () => {
  const store = memory(), asked = [], counts = [], shelf = mapShelf({ store, fetcher: server(asked) });
  shelf.watch(count => counts.push(count));
  // 받기 전에 부른 조각도 묶음을 기다린다. 따로 받지 않는다.
  const done = shelf.receive(base, [one, two]), early = shelf.fetch(base + mesh[0]);
  await done;
  assert.equal(await (await early).text(), 'mesh');
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, [one.file, two.file]);
  assert.deepEqual(counts.at(-1), { done: 1, total: 1 });
  const again = [], next = mapShelf({ store, fetcher: server(again) });
  await next.receive(base, [one, two]);
  assert.equal(await (await next.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(again, []);
});

test('새 배포에서 묶음이 바뀌면 그 묶음만 받고 옛 파일을 지운다', async () => {
  const store = memory(), asked = [];
  await mapShelf({ store, fetcher: server([]) }).receive(base, [one]);
  await mapShelf({ store, fetcher: server(asked) }).receive(base, [two]);
  assert.deepEqual(asked, [two.file]);
  assert.deepEqual([...store.kept.keys()].sort(), ['/cities/seoul/' + mesh[0], '/cities/seoul/' + two.file]);
});

test('저장소를 막은 브라우저도 이 페이지에서는 다시 받지 않는다', async () => {
  const asked = [], shelf = mapShelf({ store: { open: async () => { throw new Error('막힘'); } }, fetcher: server(asked) });
  await shelf.receive(base, [one]);
  for (let i = 0; i < 2; i++) assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, [one.file]);
});

test('끊긴 묶음은 다시 받고, 끝내 못 받으면 알리고 조각을 하나씩 받는다', async () => {
  let failures = 2;
  const asked = [], store = memory(), broken = () => failures-- > 0 && new Response(new ReadableStream({ start(control) { control.enqueue(new Uint8Array(one.body.subarray(0, 40))); control.close(); } }));
  const shelf = mapShelf({ store, fetcher: server(asked, broken), wait: async () => {} });
  await shelf.receive(base, [one]);
  assert.equal(asked.length, 3);
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  const lost = [], away = mapShelf({ store: memory(), fetcher: server(lost, url => url.endsWith('.bin') && new Response('', { status: 404 })), wait: async () => {} });
  await assert.rejects(away.receive(base, [one]));
  assert.equal(await (await away.fetch(base + roads[0])).text(), '서버');
});
