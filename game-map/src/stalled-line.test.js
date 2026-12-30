// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { arrived, awaited, expecting, watchQuiet } from '../../game-mode/src/arrivals.js';
import { fetchAgain } from '../../game-mode/src/fetch-again.js';
import { coverLoading } from './shared/loading-cover.js';
import { openFailure, shouldReload } from './mapped/open-failure.js';
import { mapOverlay } from './mapped/overlay.js';
import { steadyFetch } from './mapped/steady-fetch.js';
import { whileLoading } from './shared/while-loading.js';

const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(setImmediate); };
const pass = async (t, ms) => { for (let left = ms; left > 0; left -= 250) { t.mock.timers.tick(250); await settle(); } };
const clock = t => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
const page = Object.assign(new EventTarget(), { hidden: false });

/** 시험이 응답과 본문을 보내는 회선. 보내지 않으면 연결만 된 채 멈춘다. */
function line(t) {
  const calls = [], original = globalThis.fetch;
  const fetcher = (url, { signal } = {}) => new Promise((resolve, reject) => {
    let body;
    signal?.addEventListener('abort', () => { reject(signal.reason); try { body?.error(signal.reason); } catch { /* 다 받은 본문 */ } });
    calls.push({ url,
      answer: () => resolve(new Response(new ReadableStream({ start(controller) { body = controller; } }))),
      send: text => body.enqueue(new TextEncoder().encode(text)), end: () => body.close() });
  });
  globalThis.fetch = fetcher;
  t.after(() => { globalThis.fetch = original; });
  return { calls, fetcher };
}

test('답이 오지 않으면 10초 뒤에 한 번 알리고, 다시 오기 시작하면 거둔다', async t => {
  clock(t);
  const { calls } = line(t), told = [], stop = watchQuiet(on => told.push(on), { page });
  t.after(stop);
  const file = fetchAgain('/a.bin').then(answer => answer.text());
  await pass(t, 9500);
  assert.deepEqual(told, []);
  await pass(t, 1000);
  assert.deepEqual(told, [true]);
  calls[0].answer(); await settle();
  await pass(t, 250);
  assert.deepEqual(told, [true, false]);
  calls[0].send('자료'); calls[0].end();
  assert.equal(await file, '자료');
  assert.equal(calls.length, 1, '알린다고 다시 받지 않는다');
});

test('느려도 조금씩 오고 있으면 알리지 않고, 기다리는 파일이 없으면 준비가 길어도 알리지 않는다', async t => {
  clock(t);
  const { calls } = line(t), told = [], stop = watchQuiet(on => told.push(on), { page });
  t.after(stop);
  const file = fetchAgain('/a.bin').then(answer => answer.text());
  calls[0].answer();
  for (let i = 0; i < 6; i++) { await pass(t, 9000); calls[0].send('1'); await settle(); }
  calls[0].end();
  assert.equal(await file, '111111');
  assert.equal(awaited(), false);
  await pass(t, 60_000);
  assert.deepEqual(told, []);
});

test('화면이 오래 멈췄거나 탭을 숨긴 동안은 세지 않는다', async t => {
  clock(t);
  line(t);
  const told = [], tab = { hidden: true }, ticks = [];
  const stop = watchQuiet(on => told.push(on), { page: tab, every: tick => ticks.push(tick), stop() {} }), halt = new AbortController();
  t.after(stop);
  const file = fetchAgain('/a.bin', { signal: halt.signal }).catch(() => {});
  for (let i = 0; i < 100; i++) ticks[0]();
  assert.deepEqual(told, []);
  tab.hidden = false;
  // 20초를 붙잡은 일은 밀린 한 번으로만 온다.
  t.mock.timers.tick(20_000);
  ticks[0]();
  assert.deepEqual(told, []);
  halt.abort();
  await file;
  assert.equal(awaited(), false);
});

test('다시 받으려고 쉬거나 멈춘 요청을 끊어도 안내를 거두지 않는다', async t => {
  clock(t);
  const { calls, fetcher } = line(t), told = [], stop = watchQuiet(on => told.push(on), { page });
  t.after(stop);
  const file = fetchAgain('/a.bin', { fetcher: steadyFetch({ fetcher, now: () => Date.now() }) }).catch(error => error);
  await pass(t, 39_000);
  assert.deepEqual(told, [true]);
  assert.equal(calls.length, 2);
  await pass(t, 2000);
  assert.equal((await file).name, 'TimeoutError');
  assert.equal(calls.length, 2, '멈춘 전송은 전처럼 한 번만 더 받는다');
  assert.equal(awaited(), false);
});

test('지도 자료가 늦어도 소리가 오고 있으면 끊지 않는다', async t => {
  clock(t);
  const { calls, fetcher } = line(t), steady = steadyFetch({ fetcher, now: () => Date.now() });
  let ended;
  steady('/tile').then(() => { ended = true; }, () => { ended = true; });
  const sound = fetchAgain('/sound');
  calls[1].answer();
  for (let i = 0; i < 6; i++) { await pass(t, 9000); calls[1].send('1'); await settle(); }
  assert.equal(ended, undefined);
  calls[1].end();
  await sound;
  await pass(t, 21_000);
  assert.equal(ended, true, '모두 멎으면 끊는다');
});

test('읽지 않고 둔 응답은 끊은 뒤 기다리는 파일로 세지 않는다', async t => {
  clock(t);
  const { calls, fetcher } = line(t);
  const answer = steadyFetch({ fetcher, now: () => Date.now() })('/a');
  calls[0].answer();
  await answer;
  assert.equal(awaited(), true);
  await pass(t, 11_000);
  assert.equal(awaited(), false);
});

test('준비는 자료가 오는 동안 기다리고, 받기가 멎으면 30초 안에 끝난다', async t => {
  clock(t);
  let failed;
  const waiting = whileLoading(() => new Promise(() => {}), undefined, page).catch(error => { failed = error; });
  for (let i = 0; i < 5; i++) { await pass(t, 20_000); arrived(); }
  assert.equal(failed, undefined);
  await pass(t, 29_500);
  assert.equal(failed, undefined);
  await pass(t, 750);
  await waiting;
  assert.match(failed.message, /멈췄습니다/);
  assert.deepEqual(openFailure(failed), { title: '지도 자료를 열 수 없습니다.' }, '받는 파일이 없었으면 통신 탓으로 알리지 않는다');
});

test('통신 때문에 끝난 실패는 인터넷 연결을 확인하라고 알리고 저절로 새로 열지 않는다', async t => {
  clock(t);
  line(t);
  const halt = new AbortController(), file = fetchAgain('/a.bin', { signal: halt.signal }).catch(() => {});
  let failed;
  const waiting = whileLoading(() => new Promise(() => {}), undefined, page).catch(error => { failed = error; });
  await pass(t, 30_500);
  await waiting;
  halt.abort();
  await file;
  const lost = [failed, new DOMException('지도 자료의 전송이 멈췄습니다.', 'TimeoutError'), new TypeError('Failed to fetch'), new TypeError('Load failed')];
  globalThis.fetch = async () => { throw new TypeError('Load failed'); };
  const again = fetchAgain('/b.bin').catch(error => error);
  await pass(t, 4500);
  lost.push(await again);
  for (const error of lost) {
    assert.match(openFailure(error).title, /파일을 받지 못했습니다/, error.message);
    assert.match(openFailure(error).action, /인터넷 연결/);
    assert.equal(openFailure(error).reload, true);
    assert.equal(shouldReload(error, { page: { querySelector: () => ({ getAttribute: () => '/a.js' }) }, store: () => assert.fail('저장소를 보지 않는다') }), false);
  }
});

/** 글과 단추만 있는 막. */
function curtain() {
  const nodes = { '.boot-phase': { dataset: {} }, '.boot-stalled': { textContent: '' }, '.boot-retry': Object.assign(new EventTarget(), { hidden: true }), '#boot-poster': { remove() {} } };
  return { nodes, querySelector: name => nodes[name], querySelectorAll: () => [], setAttribute() {}, remove() {} };
}

test('덮은 로딩 막은 통신이 멈추면 안내와 다시 시도 단추를 보이고, 다시 오면 거둔다', async t => {
  clock(t);
  const { calls } = line(t), copy = curtain(), { nodes } = copy;
  let reloads = 0;
  globalThis.location = { reload: () => reloads++ };
  globalThis.localStorage = { getItem: () => 'ko' };
  globalThis.document = { hidden: false, body: { dataset: {}, append() {} }, getElementById: id => id === 'loading-template' && ({ content: { firstElementChild: { cloneNode: () => copy } } }) };
  t.after(() => { delete globalThis.document; delete globalThis.location; delete globalThis.localStorage; });
  const cover = coverLoading(true), file = fetchAgain('/a.bin');
  await pass(t, 10_500);
  assert.match(nodes['.boot-stalled'].textContent, /통신이 멈췄습니다/);
  assert.equal(nodes['.boot-retry'].hidden, false);
  nodes['.boot-retry'].dispatchEvent(new Event('click'));
  assert.equal(reloads, 1);
  calls[0].answer(); await settle();
  await pass(t, 250);
  assert.equal(nodes['.boot-stalled'].textContent, '');
  assert.equal(nodes['.boot-retry'].hidden, true);
  cover.close();
  await pass(t, 20_000);
  assert.equal(nodes['.boot-retry'].hidden, true, '걷은 막은 더 세지 않는다');
  calls[0].end();
  await file;
});

test('막이 없는 데스크톱도 지도를 여는 중에 멈추면 알리고, 연 뒤에는 알리지 않는다', async t => {
  clock(t);
  line(t);
  const element = tag => ({ tag, dataset: {}, children: [], textContent: '', append(...nodes) { for (const node of nodes) node.remove = () => { this.children = this.children.filter(child => child !== node); }; this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = nodes; } });
  globalThis.document = { hidden: false, createElement: element };
  globalThis.location = { reload() {} };
  t.after(() => { delete globalThis.document; delete globalThis.location; });
  const host = element('div'), overlay = mapOverlay(host, () => false), halt = new AbortController();
  overlay.show('3D 지도 여는 중');
  host.append(element('progress'));
  const file = fetchAgain('/a.bin', { signal: halt.signal }).catch(() => {});
  await pass(t, 10_500);
  assert.deepEqual(host.children.map(node => node.tag), ['h2', 'progress', 'p', 'p', 'button'], '판에 있던 막대는 그대로 둔다');
  assert.match(host.children[2].textContent, /통신이 멈췄습니다/);
  arrived();
  await pass(t, 250);
  assert.deepEqual(host.children.map(node => node.tag), ['h2', 'progress']);
  overlay.hide();
  await pass(t, 20_000);
  assert.equal(host.hidden, true);
  assert.equal(host.children.length, 2);
  halt.abort();
  await file;
});

test('스크립트만 남았으면 20초를 기다리고, 다른 파일도 기다리면 10초 뒤에 알린다', async t => {
  clock(t);
  line(t);
  const told = [], stop = watchQuiet(on => told.push(on), { page }), script = Promise.withResolvers();
  t.after(stop);
  const code = expecting(script.promise);
  await pass(t, 19_500);
  assert.deepEqual(told, []);
  await pass(t, 1000);
  assert.deepEqual(told, [true]);
  arrived();
  await pass(t, 250);
  const halt = new AbortController(), file = fetchAgain('/a.bin', { signal: halt.signal }).catch(() => {});
  await pass(t, 10_250);
  assert.deepEqual(told, [true, false, true]);
  halt.abort(); script.resolve();
  await Promise.all([file, code]);
});

test('덮은 막은 번역 파일을 받지 못해도 전투와 탐색 모두 고른 언어로 알린다', async t => {
  clock(t);
  line(t);
  let copy;
  globalThis.localStorage = { getItem: () => tongue };
  globalThis.document = { hidden: false, body: { dataset: {}, append() {} }, getElementById: id => id === 'loading-template' && ({ content: { firstElementChild: { cloneNode: () => copy = curtain() } } }) };
  t.after(() => { delete globalThis.document; delete globalThis.localStorage; });
  const halt = new AbortController(), file = fetchAgain('/a.bin', { signal: halt.signal }).catch(() => {}), said = [];
  let tongue;
  for ([tongue] of [['ko'], ['en'], ['ja'], ['de']]) {
    const cover = coverLoading(true);
    await pass(t, 10_250);
    said.push(copy.nodes['.boot-stalled'].textContent);
    assert.equal(copy.nodes['.boot-stalled'].lang, tongue);
    cover.close();
  }
  assert.equal(new Set(said).size, 4);
  const cover = coverLoading(false);
  await pass(t, 10_250);
  assert.equal(copy.nodes['.boot-stalled'].textContent, said[3]);
  cover.close();
  halt.abort();
  await file;
});

test('기다리는 일은 실패해도 셈에서 빠진다', async () => {
  await assert.rejects(expecting(Promise.reject(new Error('못 받음'))), /못 받음/);
  assert.equal(awaited(), false);
});
