// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { admitEntry, aimedPlace, allowReopen, chooseMode, leaveMode, openBattle, openCity, watchReturn } from './shared/entry-pass.js';
import { reloadInFront } from './mapped/open-failure.js';

const origin = 'https://quest.test', map = '/game-map/index.html', home = '/game-map/home.html';
const seoul = map + '?city=seoul&view=3d', battle = seoul + '&battle=1', gwangju = map + '?city=gwangju&view=3d';

/** 주소 하나를 연 페이지. `store` 를 넘기면 같은 탭이다. */
function page(address, { state = null, store = new Map(), framed = false } = {}) {
  const calls = [], listeners = {};
  let url = new URL(address, origin);
  const made = {
    store, calls,
    location: {
      get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; },
      reload: () => calls.push('reload'), assign: href => calls.push(href),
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
/** 단추로 고른 모드의 페이지가 스스로 다시 열린다. */
function reopened(mode, address, state) {
  const left = page(address);
  chooseMode(mode);
  allowReopen(left);
  return page(address, { store: left.store, state });
}

test('주소와 방문 기록만으로는 어느 모드도 열리지 않고 첫 화면이 뜬다', () => {
  const state = { argosCheckpoint: { start: {} }, argosOperation: { plan: 'short' }, mapRecovery: { start: {} } };
  for (const address of [map, seoul, battle, gwangju, seoul + '&operation=1', battle + '&debug&seed=2', seoul + '&measure=1', map + '?tiles=0', map + '?editor=argos']) {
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
  openCity(gwangju, menu);
  assert.deepEqual(menu.calls, [origin + gwangju]);
  assert.equal(admitEntry(page(gwangju, { store: menu.store })), 'explore');
  assert.equal(menu.store.size, 0, '쓴 통행증을 남기지 않는다');
  assert.equal(admitEntry(page(gwangju, { store: menu.store })), 'home');
});

test('광주 전투도 투입 단추로 연 한 번만 열리고 주소만으로는 첫 화면이다', () => {
  const menu = page('/'), fight = gwangju + '&battle=1', state = { argosCheckpoint: { start: {} } };
  assert.equal(admitEntry(page(fight, { state })), 'home');
  admitEntry(menu);
  assert.equal(openBattle(fight, menu), true);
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
  for (const one of [page(battle + '&editor=tours', { framed: true }), page(battle + '&still=1'), page(map + '?view=board&operation=1'), page(map + '?scene=illustration&battle=1')]) {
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
  assert.deepEqual(next.calls, ['reload']);
  assert.equal(admitEntry(page(battle, { store: next.store })), 'home');

  const menu = page('/');
  admitEntry(menu); watchReturn(menu); menu.show(true);
  assert.deepEqual(menu.calls, [], '첫 화면은 그대로 둔다');
});

test('저장소를 막은 브라우저는 오류 없이 첫 화면을 열고 다른 페이지로 떠나지 않는다', () => {
  const one = page(battle), refuse = () => { throw new Error('막힘'); };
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
    put('location', one.location); put('sessionStorage', one.sessionStorage);
    chooseMode('battle');
    reloadInFront({ hidden: false }, one.location, () => {});
    assert.deepEqual([one.calls, one.store.size], [['reload'], size], address);
  }
});
