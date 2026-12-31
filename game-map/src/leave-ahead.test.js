// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleNavigation } from './battle/on-page/navigation.js';
import { pageLifetime } from './shared/page-entry.js';

function battlePage(t, { fails = false, standalone = false } = {}) {
  const calls = [], target = new EventTarget(), home = new EventTarget();
  const url = new URL('/game-map/battle.html?city=seoul&view=3d&battle=1&region=mapo', standalone ? 'tauri://localhost/' : 'https://game.test');
  home.dataset = {};
  t.mock.method(console, 'error', error => calls.push(error.message));
  const globals = {
    addEventListener: target.addEventListener.bind(target),
    document: { getElementById: () => home, createElement: () => ({ setAttribute() {} }), body: { append() {} } },
    matchMedia: () => ({ matches: false }),
    location: { href: url.href, search: url.search, pathname: url.pathname, replace: address => calls.push(address) },
    sessionStorage: { setItem() { calls.push('홈 기록'); } },
  };
  if (standalone) {
    const page = new EventTarget();
    page.top = page;
    Object.defineProperty(page, '__LQ_ENTRY_MODE__', { value: 'battle' });
    page.location = url;
    page.history = { state: { argosOperation: {}, argosCheckpoint: {} }, replaceState(next) { this.state = next; } };
    page.fetch = async (path, options) => { calls.push([path, JSON.parse(options.body)]); return { ok: true }; };
    globals.window = page;
  }
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  const life = pageLifetime(() => {
    calls.push('전투 닫음');
    if (fails) throw new Error('렌더러 정리 실패');
  }, () => calls.push('워커 종료'));
  const navigation = battleNavigation({
    map: {}, plan: {}, field: { drop: () => calls.push('복구 기록 지움') },
    intro: { instead: fade => fade }, host: {}, city: 'seoul', day: {}, ...life,
    stopKeeping: () => calls.push('저장 중지'), stopMusic: () => calls.push('음악 중지'),
  });
  navigation.recovered();
  const leave = to => target.dispatchEvent(new CustomEvent('lq:argos-leave', { detail: {
    to, over: () => calls.push('결산 닫음'), failed: () => calls.push('결산 유지'),
  } }));
  return { calls, leave, life, navigation };
}

test('Breach drops the abandoned battle and reopens Seoul operation selection', t => {
  const { calls, leave, life } = battlePage(t, { standalone: true });
  leave('home');
  assert.equal(life.signal.aborted, true);
  assert.equal(window.history.state, null);
  assert.deepEqual(calls, ['저장 중지', '음악 중지', '복구 기록 지움', '결산 닫음', '전투 닫음', '워커 종료', [
    '/__app/open-page', { url: 'tauri://localhost/game-map/battle.html?city=seoul&view=3d&battle=1', session: {}, state: null },
  ]]);
});

test('결산에서 나가면 저장과 음악을 멈추고 전투·워커를 치운 뒤 새 홈 문서를 연다', t => {
  const { calls, leave, life } = battlePage(t);
  assert.deepEqual(calls, []);
  leave('home');
  leave('home');
  assert.equal(life.signal.aborted, true);
  assert.deepEqual(calls, ['저장 중지', '음악 중지', '복구 기록 지움', '결산 닫음', '전투 닫음', '워커 종료', '홈 기록', '/game-map/home.html']);
});

test('전투에서 탐색으로 바로 나가려 하면 결산을 유지한다', t => {
  const { calls, leave, life, navigation } = battlePage(t);
  leave('explore');
  assert.deepEqual(calls, ['결산 유지']);
  assert.equal(life.signal.aborted, false);
  assert.equal(navigation.active, true);
});

test('렌더러 해제가 실패해도 워커를 한 번 종료하고 홈으로 나간다', t => {
  const { calls, leave, life } = battlePage(t, { fails: true });
  leave('home');
  life.close();
  assert.deepEqual(calls.slice(-5), ['전투 닫음', '워커 종료', '지도를 떠나며 자원을 정리하지 못했습니다.', '홈 기록', '/game-map/home.html']);
});
