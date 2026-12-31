// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 브라우저 검사가 쓰는 길(mode-entry.mjs)을 대역 화면에서 밟는다. 입장 허가와 남긴 전투는 게임의 코드(entry-pass.js, kept.js)를 그대로 쓰고, 화면과 단추만 대역이다.
// 대역은 모르는 선택자를 받으면 실패한다. 도우미가 보는 것이 바뀌면 여기서 드러난다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { returnBattle } from '../../game-map/src/battle/on-page/kept.js';
import { admitEntry, aimedPlace, forgetPlace, goHome as returnHome, openBattle, openCity } from '../../game-map/src/shared/entry-pass.js';
import { clockNow } from '../../game-map/src/sun-path.js';
import { checkHomeAddress, chooseBattle, chooseExplore, clockWheel, daylight, goHome, homePage, homeReady, inspectChosenBattle, measureChosenBattle, openHome, openPlace, refuseAddress } from '../mode-entry.mjs';

const origin = 'http://localhost:5001', cityPage = '/game-map/index.html?city=gwangju&view=3d';
const unknown = selector => { throw new Error('대역이 모르는 선택자: ' + selector); };

/** `refuse` 가 거짓이면 주소로 모드가 열리던 옛 판, `fails` 면 첫 화면을 준비하지 못한 판, `stuck` 이면 로딩이 끝나지 않는 판이다. */
function standIn({ refuse = true, fails = false, stuck = false, saved = false, coveredKey = false } = {}) {
  const kept = { local: new Map(), session: new Map() }, scripts = [], app = { gestures: [], saved };
  let win, observers = [], queue = [];
  const later = act => queue.push(act), home = () => app.screen === 'home', booting = () => ['home', 'loading', 'error'].includes(app.screen);

  const key = { textContent: '메인화면으로 나가기', getBoundingClientRect: () => ({ left: 1126, right: 1266, top: 12, bottom: 56, width: 140, height: 44 }), checkVisibility: () => app.screen === 'explore', contains: other => other === key };
  const elements = {
    boot: { get hidden() { return !booting(); }, hasAttribute: name => name === 'data-loading' ? app.screen === 'loading' : unknown(name),
      querySelector: selector => selector === 'nav' ? { get inert() { return app.screen !== 'home'; }, querySelector: entry => /^\[data-entry=(explore|battle)\]$/.test(entry) ? { checkVisibility: home } : unknown(entry) } : unknown(selector) },
    scene: { dataset: { get mode() { return app.view; } } }, overlay: { hidden: true }, 'go-home': key,
  };
  const failed = () => app.screen === 'error' ? {} : null;
  const found = {
    'dialog.frame-stalled, #boot[data-error]': failed,
    'dialog.frame-stalled, #boot[data-error], #overlay[data-error]': failed,
    '#boot[data-error]': failed,
    'dialog.frame-stalled': () => null,
    '.argos-operation[open], [data-entry][aria-busy=true]': () => app.operation || app.busy ? {} : null,
    '[data-entry][aria-busy=true]': () => app.busy ? {} : null,
    '#mode-switch, [data-exit=explore]': () => null,
    '.boot-turn': () => ({ dataset: { city: app.city } }),
  };
  const document = {
    body: { hasAttribute: name => ({ 'data-boot': booting(), 'data-battle': app.screen === 'battle', 'data-entry-ready': Boolean(app.ready) })[name] ?? unknown(name) },
    querySelector: selector => (found[selector] ?? unknown(selector))(),
    querySelectorAll: selector => selector === '[data-loading]:not([hidden])' ? app.screen === 'loading' ? [{ checkVisibility: () => true }] : [] : unknown(selector),
    getElementById: id => elements[id] ?? unknown('#' + id),
    elementFromPoint: () => coveredKey ? {} : key,
  };
  /** 브라우저 안에서 도는 함수를 대역의 전역으로 부른다. */
  function inside(run) {
    class MutationObserver { constructor(told) { this.told = told; } observe() { observers.push(this); } disconnect() { observers = observers.filter(each => each !== this); } }
    const names = { document, window: win, location: win.location, history: win.history, Storage: win.Storage, MutationObserver, innerWidth: 1280, innerHeight: 720 };
    const before = Object.keys(names).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    for (const [name, value] of Object.entries(names)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    try { return run(); }
    finally { for (const [name, own] of before) if (own) Object.defineProperty(globalThis, name, own); else delete globalThis[name]; }
  }

  /** 페이지를 새로 연다. 대본을 넣고 입장을 확인한 뒤 그 문서의 화면을 세운다. */
  function load(address) {
    let url = new URL(address, win?.location.href ?? origin);
    class Storage {
      constructor(map) { this.map = map; }
      getItem(name) { return this.map.get(name) ?? null; }
      setItem(name, value) { this.map.set(name, String(value)); }
      removeItem(name) { this.map.delete(name); }
    }
    const move = (state, _, next) => { win.history.state = state; if (next != null) url = new URL(next, url); };
    win = { Storage, localStorage: new Storage(kept.local), sessionStorage: new Storage(kept.session), addEventListener() {}, history: { state: null, replaceState: move, pushState: move },
      location: { get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, assign: next => later(() => load(next)), replace: next => later(() => load(next)) },
      get __battle() { return app.screen === 'battle' && app.debug ? { game: {}, field: { clock: 1 } } : undefined; } };
    win.top = win;
    observers = []; queue = [];
    Object.assign(app, { screen: 'loading', ready: false, operation: false, busy: false, resumed: false });
    for (const [script, arg] of scripts) inside(() => script(arg));
    const entered = inside(() => refuse ? admitEntry(win) : win.location.search.includes('battle=') ? 'battle' : 'explore');
    if (entered === 'battle') inside(() => returnBattle(win));
    app.configuration = new URLSearchParams(win.location.search);
    app.ready = true;
    for (const each of [...observers]) inside(() => each.told());
    app.debug = new URLSearchParams(win.location.search).has('debug');
    app.view = app.configuration.get('view') ?? '3d';
    const place = aimedPlace(win);
    app.city = place ? new URL(place, origin).searchParams.get('city') ?? 'seoul' : app.configuration.get('city') ?? 'seoul';
    if (!stuck) later(() => {
      app.operation = entered === 'battle' && app.city === 'seoul';
      app.screen = fails ? 'error' : app.operation ? 'setup' : entered;
    });
  }
  const pressed = {
    '.boot-turn'() { forgetPlace(win); app.city = app.city === 'seoul' ? 'gwangju' : 'seoul'; },
    '#boot [data-entry=explore]'() {
      const query = new URLSearchParams(win.location.search);
      query.set('city', app.city); query.set('view', '3d');
      openCity(aimedPlace(win) ?? '/game-map/index.html?' + query, win);
    },
    '#boot [data-entry=battle]'() {
      const query = new URLSearchParams(win.location.search);
      query.set('city', app.city); query.set('view', '3d'); query.set('battle', '1');
      openBattle('/game-map/index.html?' + query, win);
    },
    '[data-go]:enabled'() { app.operation = false; app.deployed = { plan: app.plan, resumed: app.resumed }; app.screen = 'battle'; },
    '[data-plan="short"]'() { app.plan = 'short'; },
    '[data-resume]'() { app.resumed = app.saved; },
    '#go-home'() { void returnHome(win); },
  };
  const inOperation = selector => /^\[data-(go|plan|resume)/.test(selector);
  /** 로딩 막이 덮었거나 그 화면에 없는 단추는 어떤 손짓도 듣지 않는다. */
  function gesture(kind, selector) {
    const act = pressed[selector] ?? unknown(selector);
    app.gestures.push(kind + ' ' + selector);
    if (inOperation(selector) ? app.operation : selector === '#go-home' ? app.screen === 'explore' : home() && !app.busy && !app.operation) act();
  }
  const until = async check => {
    for (let tick = 0; tick < 40; tick++) { if (await check()) return; queue.shift()?.(); }
    throw new Error('기다리는 시간 초과');
  };
  const locator = selector => ({
    locator: child => locator(child),
    count: async () => selector === '.boot-turn' ? 1 : (found[selector] ?? unknown(selector))() ? 1 : 0,
    click: async () => gesture('click', selector),
    tap: async () => gesture('tap', selector),
    press: async code => { assert.ok(['Enter', 'Space'].includes(code), '단추를 누르는 키가 아니다: ' + code); gesture(code, selector); },
    waitFor: () => until(() => inOperation(selector) ? app.operation : unknown(selector)),
    getAttribute: async name => selector === '.boot-turn' && name === 'data-city' ? app.city : selector === '[data-resume]' && name === 'aria-pressed' ? String(Boolean(app.resumed)) : unknown(selector + ' ' + name),
    evaluate: async run => selector === '#go-home' ? inside(() => run(key)) : unknown(selector),
  });
  const page = {
    locator, url: () => win.location.href,
    async goto(address) { load(address); },
    async addInitScript(script, arg) { scripts.push([script, arg]); },
    waitForFunction: (run, arg) => until(() => inside(() => run(arg))),
  };
  return { app, page };
}

const hands = { 마우스: target => target.click(), 손가락: target => target.tap(), 키보드: target => target.press('Enter') };
for (const [name, press] of Object.entries(hands)) test(`${name}: 첫 화면에서 둘러보기로 갔다가 나와 투입한다`, async () => {
  const { app, page } = standIn();
  await openHome(page, origin, 'debug&seed=2', { path: homePage });
  await chooseExplore(page, { press });
  assert.equal(app.screen, 'explore');
  assert.equal(new URL(page.url()).pathname, '/game-map/explore.html');
  await goHome(page, { press });
  assert.equal(app.screen, 'home');
  await chooseBattle(page, { plan: 'short', press });
  assert.equal(app.screen, 'battle');
  assert.equal(new URL(page.url()).pathname, '/game-map/battle.html');
  assert.deepEqual(app.deployed, { plan: 'short', resumed: false });
  const kind = { 마우스: 'click', 손가락: 'tap', 키보드: 'Enter' }[name];
  assert.ok(app.gestures.length >= 5 && app.gestures.every(each => each.startsWith(kind + ' ')), app.gestures.join(', '));
});

for (const [name, press] of Object.entries(hands)) test(`${name}: 광주는 도시를 넘긴 뒤 통행증을 든 새 페이지로 투입한다`, async () => {
  const { app, page } = standIn();
  await openHome(page, origin);
  await chooseBattle(page, { city: 'gwangju', inspect: false, press });
  assert.equal(app.screen, 'battle');
  assert.equal(new URL(page.url()).searchParams.get('city'), 'gwangju');
});

test('지도, 작전, 전투의 주소를 바로 열면 첫 화면이고 거기서 다시 고를 수 있다', async () => {
  const { app, page } = standIn();
  for (const query of ['city=seoul&view=3d&battle=1&debug', 'city=gwangju&view=3d&battle=1', 'city=seoul&view=3d&operation=1', 'city=seoul&view=2d']) {
    await refuseAddress(page, origin + '/game-map/index.html?' + query);
    assert.equal(app.screen, 'home', query);
  }
  await chooseBattle(page, { inspect: false });
  assert.equal(app.screen, 'battle');
});

test('주소로 모드가 열리는 판은 거부 확인에서 실패한다', async () => {
  for (const query of ['city=seoul&view=3d&battle=1', 'city=seoul&view=3d']) {
    const { page } = standIn({ refuse: false });
    await assert.rejects(refuseAddress(page, origin + '/game-map/index.html?' + query), /시간 초과/);
  }
  assert.throws(() => checkHomeAddress(origin + '/?battle=1'));
  assert.throws(() => checkHomeAddress(origin + '/game-map/index.html'));
});

test('받은 링크의 장소와 시각은 첫 화면의 둘러보기를 눌러야 열린다', async () => {
  const { app, page } = standIn();
  await openPlace(page, origin, 'city=gwangju&region=gyeongan&view=2d&light=day', { press: hands.손가락 });
  assert.deepEqual(app.gestures, ['tap #boot [data-entry=explore]']);
  assert.deepEqual(['city', 'region', 'view', 'light'].map(name => app.configuration.get(name)), ['gwangju', 'gyeongan', '2d', 'day']);
  await assert.rejects(openPlace(page, origin, 'city=seoul&battle=1'), /전투를 적지 않는다/);
});

test('첫 화면을 준비하지 못했거나 로딩이 끝나지 않으면 어떤 손짓으로도 모드가 열리지 않는다', async () => {
  const broken = standIn({ fails: true });
  await assert.rejects(openHome(broken.page, origin), /첫 화면이 열리지 않았다/);
  for (const press of Object.values(hands)) {
    const { app, page } = standIn({ stuck: true });
    await page.goto(origin + '/');
    await assert.rejects(chooseExplore(page, { press }), /시간 초과/);
    await assert.rejects(chooseBattle(page, { press }), /시간 초과/);
    await assert.rejects(homeReady(page), /시간 초과/);
    assert.equal(app.screen, 'loading');
  }
});

test('이어서는 누른 것만 듣고, 남긴 작전이 없으면 실패한다', async () => {
  const kept = standIn({ saved: true });
  await openHome(kept.page, origin, 'debug');
  await chooseBattle(kept.page, { session: 'resume' });
  assert.equal(kept.app.deployed.resumed, true);
  const none = standIn();
  await openHome(none.page, origin, 'debug');
  await assert.rejects(chooseBattle(none.page, { session: 'resume' }), /작전 화면에서 고른 것이 눌리지 않았다/);
  assert.equal(none.app.deployed, undefined);
});

test('나가기 단추가 다른 것에 덮이면 누르지 않고 실패한다', async () => {
  const { app, page } = standIn({ coveredKey: true });
  await openHome(page, origin);
  await chooseExplore(page);
  await assert.rejects(goHome(page), /다른 것에 덮였다/);
  assert.equal(app.screen, 'explore');
});

test('광주 전투의 검사 값은 단추로 연 페이지에만 붙고, 시각은 게임이 주소를 읽기 전에 붙는다', async () => {
  for (const [add, light] of [[inspectChosenBattle, null], [measureChosenBattle, 'day']]) {
    const { app, page } = standIn();
    await add(page, 'debug&seed=2&light=day');
    await refuseAddress(page, origin + cityPage + '&battle=1');
    assert.ok(!app.debug && !app.configuration.has('light'), '거부된 페이지에 검사 값이 붙었다');
    await chooseBattle(page, { city: 'gwangju' });
    assert.ok(app.debug);
    assert.equal(app.configuration.get('light'), light);
    assert.equal(new URL(page.url()).searchParams.get('seed'), '2');
  }
});

test('시계의 휠은 첫 화면의 날과 시각에서 오늘 13:51로 간다', () => {
  const { target, wheel } = clockWheel(daylight, 1150);
  assert.equal(target, 831);
  assert.equal(225 * 1440 + 1150 - wheel / 10, clockNow().day * 1440 + 831);
});
