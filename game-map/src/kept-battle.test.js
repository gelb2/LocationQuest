import assert from 'node:assert/strict';
import test from 'node:test';
import { dropBattle, keepBattle, returnBattle } from './battle/on-page/kept.js';
import { reloadInFront } from './mapped/open-failure.js';

const box = (store = new Map()) => ({ store, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) });
function page(address, { disk = box(), tab = box(), state = null, entry = address } = {}) {
  const at = new URL(address, 'https://game.test');
  return { localStorage: disk, sessionStorage: tab, location: { pathname: at.pathname, search: at.search },
    performance: { getEntriesByType: () => [{ name: new URL(entry, at).href }] },
    history: { state, replaceState(next, _, url) { this.state = next; this.url = url; } } };
}
/** 앱이나 탭이 켜진 채 앞 화면이 이미 한 번 열렸다. */
const running = tab => { tab.setItem('lq:app-running', '1'); return tab; };
const battle = '/game-map/index.html?city=seoul&view=3d&battle=1', explore = '/game-map/index.html?city=seoul&view=3d';
const checkpoint = { clock: 14, region: 'jongno', there: [37.5, 127], start: { at: [10, 20], yaw: 1, wave: 3, navigation: { stops: [] } } };
const operation = { plan: 'middle', fresh: true };

test('앱이 켜진 채 페이지만 닫히면 전투 주소, 첫 주소, 앞서 불러온 주소 어디로 열려도 같은 전투로 간다', () => {
  for (const address of [battle, '/', explore]) {
    const left = page(battle, { entry: explore });
    assert.equal(keepBattle(left, checkpoint, operation), true);
    const next = page(address, { disk: left.localStorage, tab: running(left.sessionStorage) });
    assert.equal(returnBattle(next, true), true, address);
    assert.equal(next.history.url, battle);
    assert.deepEqual(next.history.state, { argosCheckpoint: checkpoint, argosOperation: { plan: 'middle', fresh: false } });
  }
});

test('앱을 새로 켜면 전투를 잇지 않고 첫 화면을 연다', () => {
  const left = page(battle, { entry: explore });
  keepBattle(left, checkpoint, operation);
  for (const address of ['/', battle, explore]) {
    const next = page(address, { disk: left.localStorage });
    assert.equal(returnBattle(next, true), false, address);
    assert.equal(next.history.url, address === battle ? '/' : undefined);
  }
});

test('브라우저에서는 같은 탭의 같은 전투 주소만 잇는다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  const { localStorage: disk, sessionStorage: tab } = left;
  assert.equal(returnBattle(page(battle, { disk }), false), false);
  assert.equal(returnBattle(page('/', { disk, tab }), false), false);
  assert.equal(returnBattle(page(battle, { disk, tab }), false), true);
});

test('전투에서 나왔거나 다른 화면으로 넘어갔으면 잇지 않는다', () => {
  const out = page(battle, { entry: explore });
  keepBattle(out, checkpoint, operation);
  dropBattle(out);
  assert.equal(returnBattle(page('/', { disk: out.localStorage, tab: out.sessionStorage }), true), false);
  const moved = page(battle, { entry: explore });
  keepBattle(moved, checkpoint, operation, true);
  assert.equal(returnBattle(page('/', { disk: moved.localStorage, tab: moved.sessionStorage }), true), false);
  assert.equal(returnBattle(page('/game-map/index.html?city=gwangju&view=3d', { disk: moved.localStorage, tab: moved.sessionStorage }), true), false);
});

test('처음부터 여는 주소와 이미 자리를 든 화면은 그대로 둔다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  const own = page(battle, { disk: left.localStorage, tab: running(left.sessionStorage), state: { mapRecovery: {} } });
  assert.equal(returnBattle(own, true), false);
  assert.deepEqual(own.history.state, { mapRecovery: {} });
  const reset = page(battle + '&argos=reset');
  keepBattle(reset, checkpoint, operation);
  assert.equal(returnBattle(page(battle + '&argos=reset', { disk: reset.localStorage, tab: reset.sessionStorage }), true), false);
});

test('이어 열다 두 번 닫히면 첫 화면부터 열고, 전투가 선 뒤에는 다시 센다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  let last;
  const open = () => returnBattle(last = page(battle, { disk: left.localStorage, tab: running(left.sessionStorage) }), true);
  assert.equal(open(), true);
  keepBattle(left, checkpoint, operation);
  assert.deepEqual([open(), open(), open()], [true, true, false]);
  assert.equal(last.history.url, '/');
});

test('자리가 덜 적힌 전투는 남기지 않고, 저장을 막은 브라우저에서도 오류를 내지 않는다', () => {
  const left = page(battle);
  assert.equal(keepBattle(left, undefined, operation), false);
  assert.equal(keepBattle(left, { ...checkpoint, there: undefined }, operation), false);
  assert.equal(left.localStorage.store.size, 0);
  const closed = page(battle);
  Object.defineProperty(closed, 'localStorage', { get() { throw new Error('막힘'); } });
  assert.equal(keepBattle(closed, checkpoint, operation), false);
  assert.equal(returnBattle(closed, true), false);
  left.localStorage.setItem('lq:argos-return', '{');
  assert.equal(returnBattle(left, true), false);
});

test('내려가 있는 동안 끊긴 지도는 앞에 나온 뒤 다시 연다', () => {
  const calls = [], heard = new Set(), waits = [];
  const document = { hidden: true, addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f) };
  const place = { href: battle, reload: () => calls.push('reload'), replace: href => calls.push(href) };
  reloadInFront(document, place, work => waits.push(work));
  assert.deepEqual(calls, []);
  document.hidden = false;
  for (const f of [...heard]) f();
  assert.deepEqual(calls, ['reload']);
  assert.equal(heard.size, 0);
  document.hidden = true;
  waits[0]();
  assert.deepEqual(calls, ['reload'], '다시 내려가 있으면 기다린다');
  document.hidden = false;
  for (const f of [...heard]) f();
  waits[1]();
  assert.deepEqual(calls, ['reload', 'reload', battle]);
});
