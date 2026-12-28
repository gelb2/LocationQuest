// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { coverLoading, keepLoadingScreen, mountBoot } from './boot.js';
import { prepareAmbience } from './sound/ambience-synth.js';

function fixture(t, still = false, turn = null) {
  t.mock.method(globalThis, 'setInterval', () => 0);
  const tags = new Set(), menu = { querySelector: name => name === '.boot-turn' ? turn : null }, steps = {};
  const retry = new EventTarget(), entry = new EventTarget(), counts = {};
  retry.hidden = counts.hidden = true;
  const names = ['models', 'effects'];
  counts.querySelectorAll = () => names.map(work => {
    const elements = steps[work] = { span: {}, progress: {} };
    return { dataset: { work }, querySelector: name => elements[name] };
  });
  const nodes = {
    '.boot-counts': counts, '.boot-retry': retry, '.boot-phase': { dataset: {} }, '.boot-stalled': {}, '.boot-loading strong': { dataset: {} },
    img: { decode: () => Promise.resolve() }, nav: menu,
  };
  entry.dataset = { entry: 'battle' };
  const screen = {
    dataset: {}, isConnected: true, hidden: false, querySelector: name => nodes[name],
    querySelectorAll: () => [entry],
    hasAttribute: name => tags.has(name), toggleAttribute: (name, on) => on ? tags.add(name) : tags.delete(name),
  };
  globalThis.document = { body: { dataset: {} }, getElementById: id => id === 'boot' ? screen : null };
  globalThis.matchMedia = () => ({ matches: still });
  t.after(() => { delete globalThis.document; delete globalThis.matchMedia; delete globalThis.location; });
  let flights = 0, opens = 0;
  const boot = mountBoot(), scene = { flyingOver: true, mode: { battleReady: true }, startFlight() { flights++; } };
  boot.choose = key => { assert.equal(key, 'battle'); opens++; };
  return { screen, nodes, boot, entry, menu, retry, scene, steps,
    click() { entry.dispatchEvent(new Event('click', { cancelable: true })); return opens; },
    flights() { return flights; },
    fill() {
      boot.phase('models', { done: 32, total: 32 });
      boot.phase('effects', { done: 163, total: 163 });
    },
  };
}

test('첫 HTML부터 로딩을 표시하고 메뉴를 잠근다', () => {
  const source = readFileSync(new URL('./boot.inc', import.meta.url), 'utf8');
  assert.match(source, /<section id="boot"[^>]* data-loading>/);
  assert.match(source, /NOW LOADING/);
  assert.equal(source.match(/<nav [^>]* inert>/g)?.length, 1);
  assert.equal(source.match(/<nav /g).length, 1);
  for (const key of ['models', 'effects']) assert.match(source, new RegExp('data-work="' + key + '"'));
});

test('모형·효과음·음악·화면이 모두 준비되면 첫 장면과 두 선택지를 함께 연다', async t => {
  const f = fixture(t), { boot, menu, scene } = f;
  assert.ok(boot.loading && menu.inert);
  assert.equal(f.click(), 0);
  boot.phase('models', { done: 32, total: 32 });
  boot.phase('effects', { done: 44, total: 163 });
  assert.equal(f.steps.effects.span.textContent, '44 / 163');
  await assert.rejects(boot.ready(scene), /효과음/);
  f.fill();
  await assert.rejects(boot.ready({ ...scene, mode: { battleReady: false } }), /장면/);
  const audio = Promise.withResolvers();
  boot.audioReady = audio.promise;
  const open = boot.ready(scene);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(boot.loading && menu.inert);
  assert.equal(f.flights(), 0);
  audio.resolve();
  await open;
  assert.equal(f.flights(), 1);
  assert.ok(!boot.loading && !menu.inert);
  assert.equal(f.click(), 1);
  boot.leave();
  assert.equal(boot.onScreen, false);
  boot.returning();
  assert.ok(boot.loading && boot.looking && boot.onScreen);
  await boot.ready(scene);
  assert.equal(f.flights(), 2);
});

/** 도시를 고른 첫 화면. `state` 는 방문 기록의 값, `disk`·`tab` 은 저장소다. `tab` 이 없으면 저장을 거부하는 브라우저다. */
async function menuAt(t, { city = 'seoul', entry = 'explore', state = null, tab = new Map(), disk = new Map() } = {}) {
  const turn = Object.assign(new EventTarget(), { dataset: { city }, querySelector: () => ({ children: [] }) }), f = fixture(t, false, turn), went = [], chose = [];
  const box = kept => ({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) });
  const put = (name, value) => { const own = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]); };
  put('location', { href: 'https://quest.test/', pathname: '/', search: '', assign: href => went.push(href) });
  put('history', { state, replaceState(next) { this.state = next; } });
  put('localStorage', box(disk));
  put('sessionStorage', tab ? box(tab) : { getItem() { throw new Error('막힘'); }, setItem() { throw new Error('막힘'); } });
  f.entry.dataset = { entry };
  f.boot.choose = key => { chose.push(key); };
  f.click();
  assert.deepEqual([went, chose], [[], []], '로딩 중에는 눌리지 않는다');
  f.fill();
  await f.boot.ready(f.scene);
  return { ...f, turn, went, chose, tab, disk };
}
const origin = 'https://quest.test', linked = '/game-map/index.html?view=3d&spot=37.41%2C127.25&name=x';

test('둘러보기 단추 하나가 고른 도시로 간다', async t => {
  const f = await menuAt(t);
  f.click();
  assert.deepEqual([f.went, f.chose], [[], ['explore']], '서울은 이 페이지에서 연다');
  await new Promise(setImmediate);
  f.turn.dataset.city = 'gwangju';
  f.click(); f.click();
  assert.deepEqual([f.went, f.chose], [[origin + '/game-map/index.html?city=gwangju&view=3d'], ['explore']], '두 번 눌러도 한 번만 간다');
  assert.ok(f.boot.loading && f.menu.inert, '떠나는 동안 다른 단추를 누르지 못한다');
});

test('누른 단추의 일이 끝날 때까지 다른 단추를 듣지 않고, 첫 화면으로 돌아오면 다시 듣는다', async t => {
  const f = await menuAt(t), chose = [], work = Promise.withResolvers();
  f.boot.choose = key => { chose.push(key); return work.promise; };
  f.click();
  f.entry.dataset = { entry: 'battle' };
  f.click();
  assert.deepEqual(chose, ['explore']);
  f.boot.leave(); f.boot.rest();
  f.click();
  assert.deepEqual(chose, ['explore', 'battle']);
  work.resolve();
});

test('받은 링크의 장소는 둘러보기를 눌렀을 때만 열리고 한 번 쓰면 지운다', async t => {
  const f = await menuAt(t, { city: 'gwangju', state: { entryPlace: linked, homeBehind: true } });
  f.click();
  assert.deepEqual(f.went, [origin + linked]);
  assert.deepEqual(history.state, { homeBehind: true });
});

test('도시를 직접 고르거나 모드에서 돌아오면 받은 링크의 장소로 가지 않는다', async t => {
  const other = await menuAt(t, { city: 'seoul', state: { entryPlace: linked } });
  other.click();
  assert.deepEqual([other.went, other.chose], [[], ['explore']], '고른 도시가 링크의 도시와 다르다');
  other.boot.leave(); other.boot.rest();
  assert.equal(history.state, null);
});

test('저장을 거부하는 브라우저는 다른 도시로 떠나지 않고 서울의 단추는 그대로 쓴다', async t => {
  const f = await menuAt(t, { city: 'gwangju', tab: null });
  f.click();
  assert.deepEqual([f.went, f.chose, f.boot.loading], [[], [], false]);
  await new Promise(setImmediate);
  f.turn.dataset.city = 'seoul';
  f.click();
  assert.deepEqual(f.chose, ['explore']);
});

test('갑자기 닫힌 전투는 투입을 눌렀을 때만 잇고, 둘러보기는 그 기록을 건드리지 않는다', async t => {
  const search = '?city=seoul&view=3d&battle=1', kept = left => new Map([['lq:argos-return', JSON.stringify({ tab: 'a', path: '/game-map/index.html', search, left,
    checkpoint: { there: [37.5, 127], start: { at: [1, 2], navigation: { stops: [] } } } })]]), tab = () => new Map([['lq:argos-tab', 'a']]);
  const look = await menuAt(t, { disk: kept(false), tab: tab() });
  look.click();
  assert.deepEqual([look.went, look.chose, look.disk.size], [[], ['explore'], 1]);
  const again = await menuAt(t, { entry: 'battle', disk: kept(false), tab: tab() });
  again.click();
  assert.deepEqual([again.went, again.chose], [[origin + '/game-map/index.html' + search], []]);
  const fresh = await menuAt(t, { entry: 'battle', disk: kept(true), tab: tab() });
  fresh.click();
  assert.deepEqual([fresh.went, fresh.chose, fresh.disk.size], [[], ['battle'], 0], '스스로 떠난 전투는 지우고 작전을 새로 고른다');
});

test('투입은 고른 도시의 전투를 연다. 광주는 탐색과 작전 고르기를 거치지 않고, 두 도시의 기록을 섞지 않는다', async t => {
  const path = '/game-map/index.html', gwangju = '?city=gwangju&view=3d&battle=1', seoul = '?city=seoul&view=3d&battle=1';
  const kept = (search, left) => new Map([['lq:argos-return', JSON.stringify({ tab: 'a', path, search, left, checkpoint: { there: [37.4, 127.2], start: { at: [1, 2], navigation: { stops: [] } } } })]]);
  const press = async (city, disk) => { const f = await menuAt(t, { city, entry: 'battle', disk, tab: new Map([['lq:argos-tab', 'a']]) }); f.click(); return [f.went, f.chose, f.disk.size]; };
  const opened = [origin + path + gwangju];
  assert.deepEqual(await press('gwangju', new Map()), [opened, [], 0]);
  assert.deepEqual(await press('gwangju', kept(seoul, false)), [opened, [], 1], '서울의 기록은 그대로 두고 광주의 새 전투를 연다');
  assert.deepEqual(await press('seoul', kept(gwangju, false)), [[], ['battle'], 1], '광주의 기록은 그대로 두고 서울의 작전을 고른다');
  assert.deepEqual(await press('gwangju', kept(gwangju, false)), [opened, [], 1], '갑자기 닫힌 광주 전투를 잇는다');
  assert.deepEqual(await press('gwangju', kept(gwangju, true)), [opened, [], 0], '스스로 떠난 광주 전투의 자리는 지운다');
});

test('저장을 거부하는 브라우저는 광주의 투입에서 서울의 작전을 열지 않는다', async t => {
  const f = await menuAt(t, { city: 'gwangju', entry: 'battle', tab: null });
  f.click();
  assert.deepEqual([f.went, f.chose, f.boot.loading], [[], [], false]);
});

test('동작 줄이기는 준비 후에도 비행을 재생하지 않는다', async t => {
  const f = fixture(t, true);
  f.fill();
  await f.boot.ready(f.scene);
  assert.equal(f.flights(), 0);
  assert.equal(f.click(), 1);
});

test('준비 실패는 뒤늦게 온 완료 알림으로 사라지지 않고 다시 시도만 허용한다', async t => {
  const f = fixture(t), told = [];
  let retries = 0;
  globalThis.location = { search: '', reload: () => retries++ };
  t.mock.method(globalThis, 'fetch', async (url, { body }) => { told.push([url, JSON.parse(body).failures]); });
  f.boot.failed();
  assert.deepEqual(told, [['/api/failures', ['map_failed game-map']]]);
  const before = f.nodes['.boot-phase'].textContent;
  f.fill();
  await f.boot.ready(f.scene);
  assert.equal(f.nodes['.boot-phase'].textContent, before);
  assert.equal(f.click(), 0);
  assert.ok(f.boot.loading && !f.retry.hidden);
  f.retry.dispatchEvent(new Event('click'));
  assert.equal(retries, 1);
});

test('서 있는 지도 위에 메뉴를 띄우면 로딩 막 없이 바로 눌리고, 고르면 표지를 거둔다', async t => {
  const f = fixture(t), { boot, menu, screen } = f;
  f.fill();
  await boot.ready(f.scene);
  boot.leave();
  assert.ok(screen.hidden && !boot.onScreen);
  boot.rest();
  assert.deepEqual([screen.hidden, boot.loading, menu.inert, boot.onScreen, boot.looking, screen.dataset.rest], [false, false, false, true, true, '']);
  assert.ok(f.nodes['.boot-counts'].hidden);
  assert.equal(f.click(), 1);
  assert.ok(!('live' in screen.dataset), '지도가 다시 움직일 때까지 배경 그림을 둔다');
  boot.live();
  assert.deepEqual([screen.dataset.live, boot.loading, boot.still], ['', false, false], '로딩 막 없이 배경 그림만 걷는다');
  boot.leave();
  assert.ok(screen.hidden && !('rest' in screen.dataset) && !boot.looking);
  delete screen.dataset.live;
  boot.live();
  assert.ok(!('live' in screen.dataset), '이미 나간 뒤에 늦게 온 그림은 버린다');
});

test('움직임 줄이기를 켰으면 메뉴 뒤의 지도를 다시 움직이지 않는다', t => {
  assert.equal(fixture(t, true).boot.still, true);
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

test('모드를 새로 여는 동안 같은 로딩 막으로 덮고 닫으면 걷는다', t => {
  const phase = { dataset: {} }, tags = new Set(), calls = [];
  const copy = {
    querySelector: name => name === '.boot-phase' ? phase : name === '.boot-retry' ? new EventTarget() : { remove: () => calls.push(name) },
    setAttribute: name => tags.add(name), remove: () => calls.push('screen'), querySelectorAll: () => [],
  };
  let template;
  globalThis.document = { body: { dataset: {}, append: node => calls.push(node === copy) }, getElementById: id => id === 'boot-template' ? template : null };
  t.after(() => { delete globalThis.document; });
  assert.equal(coverLoading(true), undefined);
  template = { content: { firstElementChild: { cloneNode: () => copy } } };
  const cover = coverLoading(true);
  assert.match(phase.textContent, /전투/);
  assert.ok(tags.has('data-loading') && 'boot' in document.body.dataset);
  cover.close();
  assert.deepEqual(calls, ['#boot-poster', true, 'screen']);
  assert.ok(!('boot' in document.body.dataset));
  // 열린 지도 위에 덮은 막은 화면 배치를 바꾸지 않고, 두 번 닫아도 한 번만 걷는다.
  calls.length = 0;
  const over = coverLoading(true, true);
  assert.ok(!('boot' in document.body.dataset));
  over.close();
  over.close();
  assert.equal(calls.filter(call => call === 'screen').length, 1);
});

test('터치 기기는 첫 화면 위에 전투 준비 막을 한 문구로 덮고 걷은 뒤 되돌린다', t => {
  const page = fixture(t), boot = mountBoot();
  boot.leave();
  const cover = boot.cover();
  assert.ok(boot.loading && boot.onScreen && boot.lent, '빌려 쓴 막이라 지도 실패를 첫 화면의 실패로 알리지 않는다');
  assert.match(page.nodes['.boot-phase'].textContent, /전투와 효과음/);
  cover.count('models', { done: 3, total: 32 });
  assert.match(page.nodes['.boot-phase'].textContent, /전투와 효과음/);
  assert.equal(page.steps.models.span.textContent, '3 / 32');
  cover.close();
  cover.close();
  assert.ok(!boot.loading && !boot.onScreen && !boot.lent);
  assert.ok(page.nodes['.boot-counts'].hidden);
});

test('첫 화면을 띄우지 않는 페이지는 그 화면을 로딩 막의 원본으로 남기고, 원본이 이미 있으면 지운다', t => {
  t.after(() => { delete globalThis.document; });
  let removed = 0;
  const kept = [], screen = { remove() { removed++; } }, ids = { boot: screen };
  globalThis.document = {
    getElementById: id => ids[id] ?? null,
    createElement: () => ({ content: { append: node => kept.push(node) } }),
    body: { append(node) { ids[node.id] = node; } },
  };
  keepLoadingScreen();
  assert.deepEqual(kept, [screen]);
  assert.ok(ids['boot-template']);
  assert.equal(removed, 0);
  keepLoadingScreen();
  assert.equal(removed, 1);
  assert.equal(kept.length, 1);
});
