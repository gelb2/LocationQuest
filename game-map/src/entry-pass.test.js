// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { continueVisit, admitEntry, aimedPlace, allowReopen, chooseMode, forgetPlace, leaveMode, openBattle, openCity, standaloneMode, watchReturn } from './shared/entry-pass.js';
import { battlePage, explorePage, hasMapEntry, mapEntry, mapPage } from '../../src/shared/server/map-entry.mjs';
import { reloadInFront } from './mapped/open-failure.js';
import { pageLifetime, startPage } from './shared/page-entry.js';
import { bindCanvas, canvas } from './battle/host.js';

const origin = 'https://quest.test', map = '/game-map/index.html', home = '/game-map/home.html';
const seoul = explorePage + '?city=seoul&view=3d', battle = battlePage + '?city=seoul&view=3d&battle=1', gwangju = explorePage + '?city=gwangju&view=3d';
const legacy = address => address.replace(/^\/game-map\/(?:explore|battle)\.html/, map);

/** 주소 하나를 연 페이지. `store` 를 넘기면 같은 탭이다. */
function page(address, { state = null, store = new Map(), framed = false } = {}) {
  const calls = [], listeners = {};
  let url = new URL(address, origin);
  const made = {
    store, calls,
    location: {
      get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; },
      get protocol() { return url.protocol; }, get host() { return url.host; }, get hostname() { return url.hostname; },
      reload: () => calls.push('reload'), assign: href => calls.push(href), replace: href => calls.push(href),
    },
    history: { state, replaceState(next, _title, to) { this.state = next; if (to) url = new URL(to, url); } },
    sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) },
    addEventListener: (name, run) => { listeners[name] = run; },
    show: persisted => listeners.pageshow({ persisted }),
    get at() { return url.pathname + url.search; },
  };
  made.top = framed ? {} : made;
  return made;
}

function nativePage(mode, address, options) {
  const one = page(new URL(address, 'tauri://localhost/'), options);
  Object.defineProperty(one, '__LQ_ENTRY_MODE__', { value: mode });
  one.fetch = async (path, request) => {
    assert.equal(path, '/__app/open-page');
    one.calls.push(JSON.parse(request.body));
    return { ok: true };
  };
  return one;
}

test('standalone admission requires the document-start marker, exact origin and top-level page', () => {
  for (const [mode, address] of [['explore', seoul], ['battle', battle]]) {
    const native = nativePage(mode, address);
    assert.equal(standaloneMode(native), mode);
    assert.equal(admitEntry(native), 'home');
    assert.equal(native.calls[0].url, 'tauri://localhost' + home);
    const menu = nativePage(mode, home);
    assert.equal(admitEntry(menu), 'home');
    assert.deepEqual(menu.calls, []);
    assert.equal((mode === 'explore' ? openCity : openBattle)(address, menu), true);
    const entered = nativePage(mode, address, { store: menu.store });
    assert.equal(admitEntry(entered), mode);
    assert.deepEqual(entered.history.state, { homeBehind: true });
    assert.deepEqual(entered.calls, []);
    assert.equal(admitEntry(nativePage(mode, address, { store: menu.store })), 'home', 'a pass cannot be reused');
    const legacy = page(new URL(address + `&mode=${mode}`, 'tauri://localhost/'));
    legacy.__LQ_ENTRY_MODE__ = mode;
    legacy.fetch = async () => ({ ok: true });
    assert.equal(admitEntry(legacy), 'home');
    assert.equal(standaloneMode(nativePage(mode, address, { framed: true })), undefined);
    assert.equal(admitEntry(nativePage(mode, new URL(address, origin))), 'home');
    assert.equal(standaloneMode(nativePage(mode, new URL(address, 'tauri://localhost:8080/'))), undefined);
  }
});

test('standalone admission also accepts the Windows app origin and nothing that only resembles it', () => {
  for (const [mode, address] of [['explore', seoul], ['battle', battle]]) {
    const windows = 'http://tauri.localhost';
    const menu = nativePage(mode, windows + home);
    assert.equal(standaloneMode(menu), mode);
    assert.equal(admitEntry(menu), 'home');
    assert.equal((mode === 'explore' ? openCity : openBattle)(address, menu), true);
    assert.equal(menu.calls[0].url, windows + address);
    assert.equal(admitEntry(nativePage(mode, windows + address, { store: menu.store })), mode);
    for (const other of ['https://tauri.localhost', 'http://tauri.localhost:8080', 'http://tauri.localhost.example.com', 'http://localhost']) {
      assert.equal(standaloneMode(nativePage(mode, other + address)), undefined, other);
    }
    assert.equal(standaloneMode(nativePage(mode, windows + address, { framed: true })), undefined);
  }
});

test('standalone documents reject cross-mode paths, tools and invalid query values', () => {
  for (const [mode, valid, invalid] of [['explore', seoul, battle], ['battle', battle, seoul]]) {
    const blocked = ['operation=1', 'editor=argos', 'still=1', 'scene=illustration', '%64ebug=0', 'measure=1', 'tiles=0', 'argos=1', 'seed=2', 'cheat=1', 'tool=1'];
    for (const address of [invalid, map, '/?lang=en', ...['city=seoul', 'view=3d', ...blocked].flatMap(query => [valid + '&' + query, home + '?' + query])]) {
      const one = nativePage(mode, address);
      assert.equal(admitEntry(one), 'home', address);
      assert.equal(one.calls[0].url, 'tauri://localhost' + home, address);
    }
    for (const pass of [{ at: Date.now() - 60_000 }, { at: Date.now() + 60_000 }, { mode: mode === 'explore' ? 'battle' : 'explore' }, { href: 'tauri://localhost' + valid + '#elsewhere' }]) {
      const store = new Map([['lq:entry-pass', JSON.stringify({ at: Date.now(), href: 'tauri://localhost' + valid, mode, ...pass })]]);
      const one = nativePage(mode, valid, { store, state: { argosOperation: {} } });
      assert.equal(admitEntry(one), 'home');
      assert.equal(one.history.state, null);
      assert.equal(store.has('lq:entry-pass'), false);
      assert.equal(one.calls[0].url, 'tauri://localhost' + home);
    }
  }
});

test('Atlas can switch cities, transfer a visit and return a restored map to the home page', () => {
  const menu = nativePage('explore', home);
  assert.equal(admitEntry(menu), 'home');
  assert.equal(openCity(seoul, menu), true);
  const first = nativePage('explore', seoul, { store: menu.store });
  assert.equal(admitEntry(first), 'explore');
  continueVisit(() => ({ id: 7 }));
  assert.equal(openBattle(battle, first), false);
  assert.equal(openCity(gwangju.replace('3d', '2d'), first), true);
  const { url } = first.calls[0];
  const next = nativePage('explore', url, { store: first.store });
  assert.equal(admitEntry(next), 'explore');
  assert.deepEqual(continueVisit(() => ({ id: 8 })), { id: 7 });
  let closed = 0;
  watchReturn(next, () => closed++);
  next.show(false);
  assert.equal(closed, 0);
  next.show(true);
  assert.equal(closed, 1);
  assert.equal(next.calls[0].url, 'tauri://localhost' + home);
  const returned = nativePage('explore', home, { store: next.store, state: { argosOperation: {} } });
  assert.equal(admitEntry(returned), 'home');
  assert.deepEqual(returned.history.state, { homeBehind: true });
  assert.deepEqual(continueVisit(() => ({})), { id: 8 });
  assert.equal(admitEntry(nativePage('explore', url)), 'home');
});

test('a standalone home restored from BFCache reloads only after leaving it', async () => {
  const menu = nativePage('battle', home + '?lang=en');
  assert.equal(admitEntry(menu), 'home');
  let closed = 0;
  watchReturn(menu, () => closed++);
  menu.show(true);
  assert.equal(closed, 0);
  // A native handoff swaps away this window. Simulate its fallback so this document can reappear.
  menu.fetch = async () => ({ ok: false });
  assert.equal(openBattle(battle, menu), true);
  await new Promise(setImmediate);
  menu.fetch = async (_path, request) => { menu.calls.push(JSON.parse(request.body)); return { ok: true }; };
  menu.show(true);
  assert.equal(closed, 1);
  assert.equal(menu.calls.at(-1).url, 'tauri://localhost' + home);
});
/** 단추로 고른 모드의 페이지가 스스로 다시 열린다. */
function reopened(mode, address, state) {
  const left = page(address);
  chooseMode(mode);
  allowReopen(left);
  return page(address, { store: left.store, state });
}

test('주소와 방문 기록만으로는 어느 모드도 열리지 않고 첫 화면이 뜬다', () => {
  const state = { argosCheckpoint: { start: {} }, argosOperation: { plan: 'short' }, mapRecovery: { start: {} } };
  for (const address of [map, legacy(seoul), legacy(battle), legacy(gwangju), legacy(seoul) + '&operation=1', legacy(battle) + '&debug&seed=2', legacy(seoul) + '&measure=1', map + '?tiles=0', map + '?editor=argos']) {
    const one = page(address, { state });
    assert.equal(admitEntry(one), 'home', address);
    assert.deepEqual([new URL(one.location.href).pathname, one.history.state, one.calls], [home, null, []], address + ': 새로 열지 않고 주소와 상태만 바꾼다');
    assert.doesNotMatch(one.at, /city|view|battle|operation|tiles|editor/);
    assert.equal(admitEntry(one), 'home', '바꾼 주소를 다시 열어도 첫 화면이다');
  }
  for (const address of ['/?battle=1', '/?operation=1', '/?city=gwangju']) {
    const one = page(address);
    assert.equal(admitEntry(one), 'home');
    assert.equal(one.at, '/');
  }
});

test('광주는 단추를 누른 한 번만 열리고 새로고침하면 첫 화면이다', () => {
  const menu = page('/');
  admitEntry(menu);
  openCity(legacy(gwangju), menu);
  assert.deepEqual(menu.calls, [origin + gwangju]);
  assert.equal(admitEntry(page(gwangju, { store: menu.store })), 'explore');
  assert.equal(menu.store.size, 0, '쓴 통행증을 남기지 않는다');
  assert.equal(admitEntry(page(gwangju, { store: menu.store })), 'home');
});

test('광주 전투도 투입 단추로 연 한 번만 열리고 주소만으로는 첫 화면이다', () => {
  const menu = page('/'), fight = battlePage + '?city=gwangju&view=3d&battle=1', state = { argosCheckpoint: { start: {} } };
  assert.equal(admitEntry(page(fight, { state })), 'home');
  admitEntry(menu);
  assert.equal(openBattle(legacy(fight), menu), true);
  assert.deepEqual(menu.calls, [origin + fight]);
  assert.equal(admitEntry(page(fight, { store: menu.store })), 'battle');
  assert.equal(admitEntry(page(fight, { store: menu.store })), 'home');
});

test('다시 열기는 고른 모드의 같은 주소에서 한 번만 이어진다', () => {
  for (const [mode, address] of [['explore', seoul], ['battle', battle]]) {
    const next = reopened(mode, address);
    assert.equal(admitEntry(next), mode);
    assert.equal(next.at, address);
    allowReopen(next);
    assert.equal(admitEntry(page(address, { store: next.store })), mode, '이어진 페이지도 다시 끊기면 잇는다');
    assert.equal(admitEntry(page(address, { store: next.store })), 'home');
  }
});

test('고르지 않은 모드, 첫 화면으로 나온 뒤, 다른 주소와 늦은 통행증은 쓰지 못한다', t => {
  assert.equal(admitEntry(reopened('explore', battle)), 'home');
  assert.equal(admitEntry(reopened('battle', seoul)), 'home');

  const left = page(battle);
  chooseMode('battle'); leaveMode(); allowReopen(left);
  assert.equal(left.store.size, 0);

  const { store } = reopened('explore', seoul);
  assert.equal(admitEntry(page(gwangju, { store })), 'home');
  assert.equal(admitEntry(page(seoul, { store })), 'home', '다른 주소에서 이미 버렸다');

  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const late = reopened('battle', battle);
  t.mock.timers.tick(61_000);
  assert.equal(admitEntry(late), 'home');
});

test('전투의 자리와 무너진 건물은 전투에만 남고 둘러보기와 첫 화면에는 보던 자리만 남는다', () => {
  const state = () => ({ mapRecovery: { clock: 14, there: [37.5, 127], start: { ruins: {} } }, argosOperation: { plan: 'short' } });
  const fight = reopened('battle', battle, state());
  admitEntry(fight);
  assert.deepEqual(fight.history.state, state());
  for (const one of [reopened('explore', seoul, state()), page('/', { state: state() })]) {
    admitEntry(one);
    assert.deepEqual(one.history.state, { mapRecovery: { clock: 14, there: [37.5, 127] } });
  }
});

test('끼운 지도와 게시용 그림은 열리지만 전투로 이어지지 않는다', () => {
  for (const one of [page(legacy(battle) + '&editor=tours', { framed: true }), page(legacy(battle) + '&still=1'), page(map + '?view=board&operation=1'), page(map + '?scene=illustration&battle=1')]) {
    assert.equal(admitEntry(one), undefined);
    assert.doesNotMatch(one.at, /battle|operation/);
    assert.ok(one.at.startsWith(map + '?'));
  }
});

test('다른 페이지에서 뒤로 와 멈춰 둔 모드가 나오면 한 번 새로 열어 첫 화면으로 간다', () => {
  const next = reopened('battle', battle);
  admitEntry(next);
  watchReturn(next);
  next.show(false);
  assert.deepEqual(next.calls, []);
  next.show(true);
  assert.deepEqual(next.calls, [home]);
  assert.equal(admitEntry(page(battle, { store: next.store })), 'home');

  const menu = page('/');
  admitEntry(menu); watchReturn(menu); menu.show(true);
  assert.deepEqual(menu.calls, [], '첫 화면은 그대로 둔다');
});

test('BFCache에서 복원한 탐색과 전투는 첫 화면으로 이동하기 전에 페이지 자원을 한 번만 정리한다', t => {
  const put = (name, value) => {
    const own = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]);
  };
  const calls = [];
  put('window', undefined);
  put('document', { body: { dataset: {} }, documentElement: { dataset: {} } });
  put('PerformanceObserver', class { observe() {} disconnect() { calls.push('observer'); } });
  for (const [mode, address] of [['battle', battle], ['explore', seoul]]) {
    calls.length = 0;
    const next = reopened(mode, address), events = new EventTarget();
    next.addEventListener = events.addEventListener.bind(events);
    const ownedCanvas = mode === 'battle' ? new EventTarget() : null;
    const releaseCanvas = ownedCanvas && bindCanvas(ownedCanvas);
    next.location.replace = href => calls.push({ href, canvas });
    globalThis.window = next;
    const entered = admitEntry(next);
    assert.equal(entered, mode);
    startPage({ top: true, tool: true, entered });
    const lifetime = pageLifetime(() => { releaseCanvas?.(); calls.push('page cleanup'); });
    const send = (type, persisted) => events.dispatchEvent(Object.assign(new Event(type), { persisted }));
    send('pagehide', true);
    send('pageshow', false);
    assert.deepEqual(calls, []);
    assert.equal(canvas, ownedCanvas);
    send('pageshow', true);
    const closed = ['observer', 'page cleanup', { href: home, canvas: null }];
    assert.deepEqual(calls, closed);
    assert.equal(lifetime.signal.aborted, true);
    send('pagehide', false);
    lifetime.close();
    assert.deepEqual(calls, closed);
  }
});

test('저장소를 막은 브라우저는 오류 없이 첫 화면을 열고 다른 페이지로 떠나지 않는다', () => {
  const one = page(legacy(battle)), refuse = () => { throw new Error('막힘'); };
  one.sessionStorage = { getItem: refuse, setItem: refuse, removeItem: refuse };
  chooseMode('battle');
  allowReopen(one);
  assert.equal(admitEntry(one), 'home');
  assert.deepEqual([openCity(gwangju, one), one.calls], [false, []]);
});

test('장소와 코스 링크는 첫 화면에 주소만 남기고, 전투를 섞은 링크는 남기지 않는다', () => {
  for (const extra of ['spot=37.4,127.2&name=x', 'region=gyeongan&run=walk-1']) {
    const one = page(map + '?view=3d&tiles=0&' + extra);
    assert.equal(admitEntry(one), 'home');
    assert.equal(one.at, home);
    const place = new URL(aimedPlace(one), origin).searchParams;
    for (const [name, value] of new URLSearchParams(extra)) assert.equal(place.get(name), value);
    assert.equal(place.has('tiles'), false);
    assert.equal(admitEntry(one), 'home');
    assert.ok(aimedPlace(one), '첫 화면을 다시 시도해도 남는다');
    assert.equal(openCity(aimedPlace(one), one), true);
    assert.equal(aimedPlace(one), undefined, '한 번 쓰면 지운다');
    assert.equal(admitEntry(page(one.calls[0], { store: one.store })), 'explore');
    for (const mixed of ['&battle=1', '&operation=1']) {
      const fight = page(map + '?view=3d&' + extra + mixed);
      assert.equal(admitEntry(fight), 'home');
      assert.equal(fight.history.state, null);
    }
  }
});

test('여는 함수는 제 모드의 주소만 받는다', () => {
  for (const [open, address] of [[openCity, battle], [openCity, home], [openCity, seoul + '&operation=1'], [openCity, 'https://other.test' + seoul], [openBattle, seoul], [openBattle, '/']]) {
    const one = page('/');
    assert.deepEqual([open(address, one), one.calls, one.store.size], [false, [], 0], address);
  }
});

test('떠나던 첫 화면이 뒤로 가기로 되살아나면 로딩 막에 멈추지 않게 새로 연다', () => {
  const menu = page('/');
  admitEntry(menu); watchReturn(menu);
  openCity(gwangju, menu);
  menu.show(true);
  assert.deepEqual(menu.calls, [origin + gwangju, 'reload']);
  assert.equal(menu.store.size, 0);
});

test('그래픽 복구로 다시 열 때 고른 모드의 통행증을 남기고, 첫 화면에서는 남기지 않는다', t => {
  const put = (name, value) => { const own = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]); };
  for (const [address, size] of [[battle, 1], ['/', 0], [seoul, 0]]) {
    const one = page(address);
    put('location', one.location); put('history', one.history); put('sessionStorage', one.sessionStorage);
    chooseMode('battle');
    reloadInFront({ hidden: false }, one.location, () => {});
    assert.deepEqual([one.calls, one.store.size], [['reload'], size], address);
  }
});

test('자치구·행사·명소·관광코스 공유 주소는 첫 화면을 거친 뒤 둘러보기에서만 이어진다', () => {
  const cases = [
    ['/?city=seoul&view=3d&region=jongno-gu&at=37.5759,126.9768&event=evt-한글-1', '/', { city: 'seoul', view: '3d', region: 'jongno-gu', at: '37.5759,126.9768', event: 'evt-한글-1' }],
    ['/?city=seoul&view=3d&region=jongno-gu', '/', { city: 'seoul', view: '3d', region: 'jongno-gu' }],
    [map + '?city=seoul&view=3d&region=jung', home, { city: 'seoul', view: '3d', region: 'jung' }],
    ['/?city=seoul&view=3d&region=mapo&at=37.5563,126.9236', '/', { city: 'seoul', view: '3d', region: 'mapo', at: '37.5563,126.9236' }],
    ['/?city=seoul&view=3d&at=37.5563,126.9236', '/', { city: 'seoul', view: '3d', at: '37.5563,126.9236' }],
    ['/?city=seoul&view=3d&region=yongsan&at=37.57,126.98&course=ikseon&stop=2', '/', { city: 'seoul', view: '3d', region: 'yongsan', at: '37.57,126.98', course: 'ikseon', stop: '2' }],
    [map + '?city=seoul&view=3d&course=ikseon&stop=2&at=37.57,126.98', home, { city: 'seoul', view: '3d', course: 'ikseon', stop: '2', at: '37.57,126.98' }],
  ];
  for (const [address, cleanHome, expected] of cases) {
    const one = page(address);
    assert.equal(admitEntry(one), 'home', address);
    assert.equal(one.at, cleanHome, address + ': 홈 주소에 지도·코스·행사 값이 남지 않는다');
    const saved = new URL(aimedPlace(one), origin);
    assert.equal(saved.pathname, map);
    for (const [key, value] of Object.entries(expected)) assert.equal(saved.searchParams.get(key), value, `${address} -> ${key}`);
    assert.equal(openCity(aimedPlace(one), one), true);
    assert.equal(aimedPlace(one), undefined, '한 번 쓰면 지운다');
    const opened = page(one.calls[0], { store: one.store });
    assert.equal(admitEntry(opened), 'explore', address);
    for (const [key, value] of Object.entries(expected)) assert.equal(new URL(opened.location.href).searchParams.get(key), value, `열린 페이지 ${key}`);
    assert.equal(admitEntry(page(one.calls[0], { store: one.store })), 'home', '새로고침하면 다시 첫 화면이다');
  }

  // 다른 도시를 고르면 남긴 주소를 버린다.
  const switched = page('/?city=seoul&view=3d&region=jongno-gu&at=37.5759,126.9768&event=evt-1');
  assert.equal(admitEntry(switched), 'home');
  assert.ok(aimedPlace(switched));
  forgetPlace(switched);
  assert.equal(aimedPlace(switched), undefined);
});

test('전투·작전·개발 명령·다른 도시·잘못된 쌍을 섞은 주소는 첫 화면에서 차단하고 홈 주소에 남기지 않는다', () => {
  const blocked = [
    '/?city=seoul&view=3d&region=jongno-gu&at=37.57,126.98&event=evt-1&battle=1',
    '/?city=seoul&view=3d&region=jongno-gu&operation=1',
    '/?city=seoul&view=3d&course=ikseon&stop=2&at=37.57,126.98&battle=1',
    '/?city=seoul&view=3d&course=ikseon&stop=2&operation=1',
    '/?city=seoul&view=3d&region=jongno-gu&editor=argos',
    '/?city=seoul&view=3d&event=evt-1&argos=1',
    '/?city=seoul&view=3d&region=jongno-gu&debug=1',
    '/?city=seoul&view=3d&course=ikseon&stop=2&measure=1',
    '/?city=seoul&view=3d&region=jongno-gu&seed=2',
    '/?city=gwangju&view=3d&region=gyeongan',
    '/?city=gwangju&view=3d&at=37.41,127.25',
    '/?city=gwangju&view=3d&course=ikseon&stop=2',
    '/?city=gwangju&view=3d&event=evt-1',
    '/?city=seoul&view=2d&region=jongno-gu&event=evt-1',
    '/?city=seoul&view=3d&stop=2',
    '/?city=seoul&view=3d&at=bad',
    '/?course=ikseon&stop=2',
    '/?event=evt-1',
    map + '?city=seoul&view=3d&region=jung&tiles=0',
  ];
  for (const address of blocked) {
    const one = page(address);
    assert.equal(admitEntry(one), 'home', address);
    assert.equal(one.history.state, null, address + ': 이을 주소를 남기지 않는다');
    assert.doesNotMatch(one.at, /city|view|region|at=|course|stop|event|battle|operation|editor|argos/, address);
  }
});

test('서버 지도 진입 분기는 course·stop·event 를 지도 주소로 보고, 전체 게임의 region 홈 필터는 유지한다', () => {
  for (const query of ['course=ikseon&stop=2', 'event=evt-1', 'stop=2', 'city=seoul&view=3d&region=jongno-gu&at=37.57,126.98&event=evt-1']) {
    const params = new URLSearchParams(query);
    assert.equal(hasMapEntry(params), true, query);
    assert.equal(mapEntry(params, false), mapPage, query);
    assert.equal(mapEntry(params, true), mapPage, query);
  }
  assert.equal(mapEntry(new URLSearchParams('region=gyeongan'), true), null);
  assert.equal(mapEntry(new URLSearchParams('region=jongno-gu'), false), mapPage);
  assert.equal(mapEntry(new URLSearchParams(''), false), home);
  assert.equal(mapEntry(new URLSearchParams(''), true), null);
});

test('한 번만 유효한 이동에만 방문을 잇고 통계가 실패해도 모드를 연다', () => {
  const start = page(home);
  admitEntry(start);
  continueVisit(() => ({ page: 'test' }));
  assert.equal(openCity(gwangju, start), true);
  const next = page(gwangju, { store: start.store });
  assert.equal(admitEntry(next), 'explore');
  assert.deepEqual(continueVisit(() => {}), { page: 'test' });
  assert.equal(continueVisit(() => { throw Error('통계 오류'); }), undefined);
  assert.equal(openCity(seoul, next), true);
  assert.equal(admitEntry(page(seoul, { store: next.store })), 'explore');
  assert.equal(continueVisit(() => {}), undefined);
  assert.equal(admitEntry(page(seoul, { store: next.store })), 'home');
});

test('a new document with no matching pass replaces itself with home and carries the share state', () => {
  const address = seoul + '&course=ikseon&stop=2';
  const incoming = page(address, { state: { homeBehind: true, argosCheckpoint: {} } });
  assert.equal(admitEntry(incoming), 'home');
  assert.equal(incoming.at, address);
  assert.deepEqual(incoming.calls, [home]);
  const landing = page(home, { store: incoming.store });
  assert.equal(admitEntry(landing), 'home');
  assert.equal(landing.history.state.homeBehind, true);
  assert.equal(landing.history.state.argosCheckpoint, undefined);
  assert.equal(new URL(aimedPlace(landing), origin).searchParams.get('course'), 'ikseon');
  assert.equal(incoming.store.size, 0);
});

test('admission requires the exact URL, the correct document and query, and a pass younger than 60 seconds', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 10_000_000 });
  const menu = page(home);
  for (const [open, href] of [
    [openBattle, battle.replace('3d', '2d')], [openCity, seoul + '&battle=1'],
    [openCity, seoul + '&view=3d'], [openBattle, battle + '&operation=short'],
    [openCity, '/elsewhere?city=seoul&view=3d'],
  ]) assert.equal(open(href, menu), false, href);
  assert.equal(openBattle(battle, menu), true);
  const otherTab = page(battle);
  assert.equal(admitEntry(otherTab), 'home');
  const reordered = page(battlePage + '?view=3d&city=seoul&battle=1', { store: menu.store });
  assert.equal(admitEntry(reordered), 'home');
  assert.equal(admitEntry(page(battle, { store: menu.store })), 'home');
  openBattle(battle, menu);
  t.mock.timers.tick(59_999);
  assert.equal(admitEntry(page(battle, { store: menu.store })), 'battle');
  openBattle(battle, menu);
  t.mock.timers.tick(60_000);
  assert.equal(admitEntry(page(battle, { store: menu.store })), 'home');
});
