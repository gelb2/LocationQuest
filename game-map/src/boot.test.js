// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mountBoot } from './boot.js';
import { coverLoading } from './shared/loading-cover.js';
import { openDocument } from '../../verification/explore-page/dom.mjs';
import { prepareAmbience } from './sound/ambience-synth.js';
import { ui as en } from './shared/copy/common/en.js';
import { ui as ja } from './shared/copy/common/ja.js';
import { ui as de } from './shared/copy/common/de.js';

const origin = 'https://quest.test';
const markup = name => readFileSync(new URL(name, import.meta.url), 'utf8');

function page(t, { state = null, storage = new Map(), stopped = false, decode = () => Promise.resolve(), standalone } = {}) {
  const document = openDocument('<html><head><title></title></head><body>' + markup('./boot.inc') + '</body></html>');
  document.querySelector('img').decode = decode;
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), { animate: () => ({ finished: Promise.resolve(), cancel() {} }) });
  const went = [], put = (name, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  };
  put('document', document);
  put('matchMedia', () => ({ matches: stopped }));
  put('navigator', { connection: {} });
  put('history', { state, replaceState(next) { this.state = next; } });
  const location = standalone ? new URL('tauri://localhost/game-map/home.html') : { href: origin + '/', pathname: '/', search: '', assign: href => went.push(href) };
  put('location', location);
  put('fetch', async () => new Response());
  put('sessionStorage', { getItem: key => storage?.get(key) ?? null, setItem(key, value) {
    if (!storage) throw new Error('Storage blocked');
    storage.set(key, value);
  }, removeItem: key => storage?.delete(key) });
  const window = { location, history, sessionStorage };
  window.top = window;
  if (standalone) {
    Object.defineProperty(window, '__LQ_ENTRY_MODE__', { value: standalone });
    window.fetch = async (_path, request) => { went.push(JSON.parse(request.body).url); return { ok: true }; };
  }
  put('window', window);
  const boot = mountBoot(), press = entry => document.querySelector('[data-entry=' + entry + ']').click();
  t.after(boot.close);
  const menu = document.querySelector('nav');
  return { boot, document, menu, went, press, storage };
}

test('첫 HTML 로딩은 선택을 잠그고 비행의 첫 그림이 준비되면 연다', async t => {
  const image = Promise.withResolvers(), { boot, menu, went, press } = page(t, { decode: () => image.promise });
  assert.match(markup('./boot.inc'), /<section id="boot"[^>]* data-loading>/);
  assert.match(markup('./boot.inc'), /NOW LOADING/);
  assert.ok(boot.loading && menu.inert);
  press('battle');
  assert.deepEqual(went, []);
  let flights = 0;
  const ready = boot.ready({ flyingOver: true, startFlight() { flights++; } });
  assert.equal(flights, 0);
  image.resolve();
  await ready;
  assert.equal(flights, 1);
  assert.equal(menu.inert, false);
  assert.deepEqual(went, [], '준비하는 동안 누른 투입은 실행하지 않는다');
});

test('고른 도시에 따라 새 문서를 열고 출발 중의 누름은 듣지 않는다', async t => {
  const { boot, document, went, press } = page(t);
  await boot.ready();
  document.querySelector('.boot-turn').click();
  press('explore');
  press('battle');
  assert.equal(went.length, 1);
  assert.equal(went[0], origin + '/game-map/explore.html?city=gwangju&view=3d');
  assert.equal(boot.loading, true);
});

for (const [standalone, description] of [
  ['explore', '서울과 경기도 광주시를 둘러봅니다.'],
  ['battle', '서울과 경기도 광주시에서 아르고스 전투를 시작합니다.'],
]) test(`${standalone} keeps its own launch button, city selector, settings and live flyover`, async t => {
  const { boot, document, menu, press, storage, went } = page(t, { standalone });
  assert.deepEqual(menu.querySelectorAll('[data-entry]').map(button => button.dataset.entry), [standalone]);
  const help = document.querySelector('.boot-description');
  assert.equal(help.dataset.say, description);
  assert.equal(help.textContent, description);
  for (const copy of [en, ja, de]) assert.ok(copy[description]?.trim());
  assert.ok(document.querySelector('.boot-settings').disabled);
  let flights = 0;
  await boot.ready({ flyingOver: true, startFlight() { flights++; } });
  assert.equal(flights, 1);
  assert.ok(document.getElementById('boot').hasAttribute('data-live'));
  assert.equal(document.querySelector('.boot-settings').disabled, false);
  document.querySelector('.boot-turn').click();
  press(standalone);
  const query = 'city=gwangju&view=3d' + (standalone === 'battle' ? '&battle=1' : '');
  const address = `tauri://localhost/game-map/${standalone}.html?${query}`;
  assert.deepEqual(went, [address]);
  const pass = JSON.parse(storage.get('lq:entry-pass'));
  assert.equal(pass.href, address);
  assert.equal(pass.mode, standalone);
  assert.equal(pass.homeBehind, true);
});

test('받은 링크는 둘러보기에서만 쓰고 읽은 뒤에 지운다', async t => {
  const place = '/game-map/index.html?view=3d&spot=37.41%2C127.25&name=x', state = { entryPlace: place };
  const { boot, went, press } = page(t, { state });
  await boot.ready();
  press('explore');
  assert.deepEqual(went, [origin + place.replace('index', 'explore')]);
  assert.equal(history.state, null);
});

test('서울·광주 투입은 누른 뒤 통행증을 발급하고 저장이 막히면 홈에 남는다', async t => {
  for (const city of ['seoul', 'gwangju']) await t.test(city, async t => {
    const { boot, document, press, went, storage } = page(t);
    await boot.ready();
    if (city === 'gwangju') document.querySelector('.boot-turn').click();
    assert.equal(storage.size, 0);
    press('battle');
    assert.deepEqual(went, [origin + '/game-map/battle.html?city=' + city + '&view=3d&battle=1']);
    assert.equal(JSON.parse(storage.get('lq:entry-pass')).href, went[0]);
  });
  await t.test('저장 거부', async t => {
    const { boot, document, press, went } = page(t, { storage: null });
    await boot.ready();
    press('explore'); press('battle');
    assert.deepEqual(went, []);
    assert.equal(boot.loading, false);
    assert.match(document.querySelector('.boot-entry-error').textContent, /탭 저장소/);
  });
});

test('움직임 줄이기는 정지 포스터로 열고 실패 뒤에 도착한 준비는 화면을 열지 않는다', async t => {
  const { boot, document, press, went } = page(t, { stopped: true });
  assert.equal(boot.still, true);
  boot.failed();
  await boot.ready({ get flyingOver() { assert.fail('이미 실패한 화면'); } });
  assert.equal(document.querySelector('#boot').hasAttribute('data-error'), true);
  assert.equal(document.querySelector('.boot-retry').hidden, false);
  press('battle');
  assert.deepEqual(went, []);
});

test('첫 입력으로 소리를 내기 전에 바람의 표본을 만들고 다음 시간대도 재사용한다', t => {
  let created = 0;
  globalThis.AudioBuffer = class {
    constructor({ length }) { this.data = new Float32Array(length); created++; }
    getChannelData() { return this.data; }
  };
  t.after(() => { delete globalThis.AudioBuffer; });
  const first = prepareAmbience();
  assert.equal(first.data.length, 48000 * 5.3);
  assert.ok(first.data.some(sample => sample !== 0));
  assert.equal(prepareAmbience(), first);
  assert.equal(created, 1);
});


test('새 문서의 로딩 막을 두 번 닫아도 한 번 걷고 다시 덮을 수 있다', t => {
  const markup = readFileSync(new URL('./shared/loading.inc', import.meta.url), 'utf8');
  globalThis.document = openDocument('<html><body>' + markup + '<template id="loading-template">' + markup + '</template></body></html>');
  t.after(() => { delete globalThis.document; });
  const cover = coverLoading(true);
  assert.match(document.querySelector('.boot-phase').textContent, /전투/);
  assert.equal(document.querySelector('#boot-poster'), null);
  cover.phase('models', { total: 32, done: 12 });
  assert.equal(document.querySelector('[data-work=models] span').textContent, '12 / 32');
  cover.close(); cover.close();
  assert.equal(document.querySelector('#boot'), null);
  assert.ok(!('boot' in document.body.dataset));
  const next = coverLoading(true, true);
  assert.ok(!('boot' in document.body.dataset));
  next.close();
});

test('atlas.sass.studio와 breach.sass.studio 호스트는 각 앱의 단일 진입 단추와 제목만 보여준다', async t => {
  const { webStandaloneMode, webStandaloneTitle } = await import('./shared/entry-pass.js');
  assert.equal(webStandaloneMode('atlas.sass.studio'), 'explore');
  assert.equal(webStandaloneMode('breach.sass.studio'), 'battle');
  assert.equal(webStandaloneMode('locationquest.rainmaker8492.workers.dev'), undefined);
  assert.equal(webStandaloneTitle('explore'), 'Seoul Atlas');
  assert.equal(webStandaloneTitle('battle'), 'Seoul Breach');
});

for (const [hostname, title] of [['atlas.sass.studio', 'Seoul Atlas'], ['breach.sass.studio', 'Seoul Breach'], ['quest.test', 'LocationQuest · 서울 탐색과 ARGOS']]) {
  test(`${hostname} 의 탭 제목`, t => {
    const { document } = page(t);
    window.location.hostname = hostname;
    t.after(mountBoot().close);
    assert.equal(document.title, title);
  });
}
