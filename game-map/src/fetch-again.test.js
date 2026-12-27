import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchAgain, receivedAhead } from '../../game-mode/src/fetch-again.js';

function replies(t, ...list) {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { const reply = list[Math.min(calls++, list.length - 1)]; if (reply instanceof Error) throw reply; return typeof reply === 'function' ? reply() : reply; };
  t.after(() => { globalThis.fetch = original; });
  return () => calls;
}
const cut = () => new Response(new ReadableStream({ pull(c) { c.error(new TypeError('Load failed')); } }));

test('끊긴 전송과 5xx, 받다가 끊긴 본문은 다시 받는다', async t => {
  const calls = replies(t, new TypeError('Load failed'), new Response('', { status: 503 }), cut, new Response('자료'));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answer = fetchAgain('/a.bin');
  for (let i = 0; i < 60; i++) { await new Promise(setImmediate); t.mock.timers.tick(250); }
  assert.equal(await (await answer).text(), '자료');
  assert.equal(calls(), 4);
});
test('없는 파일은 한 번만 묻는다', async t => {
  const calls = replies(t, new Response('', { status: 404 }));
  assert.equal((await fetchAgain('/a.bin')).status, 404);
  assert.equal(calls(), 1);
});
test('끝내 못 받으면 파일 이름을 적어 실패한다', async t => {
  const calls = replies(t, new TypeError('Load failed'));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answer = assert.rejects(fetchAgain('/sfx/CannonBlast_v1.ogg'), /CannonBlast_v1\.ogg/);
  for (let i = 0; i < 60; i++) { await new Promise(setImmediate); t.mock.timers.tick(250); }
  await answer;
  assert.equal(calls(), 4);
});
test('화면을 떠나면 다시 받지 않는다', async t => {
  const calls = replies(t, new TypeError('Load failed')), leave = new AbortController();
  const answer = fetchAgain('/a.bin', { signal: leave.signal });
  setImmediate(() => leave.abort());
  await assert.rejects(answer, { name: 'AbortError' });
  assert.equal(calls(), 1);
});
test('로딩에서 받아 둔 파일은 서버에 묻지 않고, 따로 정한 방식이 있으면 그것을 따른다', async () => {
  const asked = [], fetcher = async (url, { signal, ...rest }) => { asked.push([url, rest]); return new Response('a'); };
  await fetchAgain('/sfx/one.ogg', { fetcher });
  receivedAhead('/sfx/one.ogg');
  for (const [url, options] of [['/sfx/one.ogg'], ['/sfx/two.ogg'], ['/sfx/one.ogg', { cache: 'no-cache' }]]) await fetchAgain(url, { ...options, fetcher });
  assert.deepEqual(asked, [['/sfx/one.ogg', {}], ['/sfx/one.ogg', { cache: 'force-cache' }], ['/sfx/two.ogg', {}], ['/sfx/one.ogg', { cache: 'no-cache' }]]);
});
