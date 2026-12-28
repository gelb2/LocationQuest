// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 첫 화면에서 모드에 들어가고 첫 화면으로 나올 때 방문 기록이 어떻게 남는지, 브라우저의 기록 줄을 흉내 내 진짜 모드 바꾸기와 이어서 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleStage } from './battle/on-page/stage.js';
import { modeChanger } from './mapped/change-mode.js';
import { mapModeAddress } from './mapped/mode-address.js';

const none = () => {}, settle = async () => { for (let i = 0; i < 12; i++) await new Promise(done => setTimeout(done, 1)); };
const operation = { plan: 'short', origin: { at: [0, 0] }, fresh: true };
const first = '/?seed=2', explore = '/?seed=2&city=seoul&view=3d&region=jongno', battle = explore + '&battle=1';

/** `start` 주소로 연 탭 하나. `apart` 는 한 번에 한 모드만 들고 있는 휴대폰, `dim` 은 화면이 바뀐 뒤의 막을 `fading()` 까지 걷지 않는 것, `seoul` 이 거짓이면 첫 화면의 메뉴를 붙일 수 없는 다른 도시의 지도다. */
function tab(t, start, { apart = false, dim = false, seoul = true } = {}) {
  const names = ['document', 'location', 'history', 'window', 'dispatchEvent', 'sessionStorage'], old = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  t.after(() => names.forEach((name, i) => { delete globalThis[name]; if (old[i]) Object.defineProperty(globalThis, name, old[i]); }));
  const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const line = [{ url: start, state: null }];
  let now = 0;
  const clone = state => JSON.parse(JSON.stringify(state ?? null));
  const one = { line, told: [], reloads: 0, raised: 0, sorties: 0, soars: 0, hushes: 0, live: 0, calls: [], get at() { return line[now].url; }, get state() { return line[now].state; } };
  put('location', { get pathname() { return line[now].url.split('?')[0]; }, get search() { return line[now].url.slice(line[now].url.indexOf('?')); }, get href() { return 'http://game.test' + line[now].url; },
    reload() { one.reloads++; }, replace() { one.reloads++; } });
  put('history', { get state() { return line[now].state; },
    pushState(state, _, url) { line.splice(++now, Infinity, { state: clone(state), url }); },
    replaceState(state, _, url = line[now].url) { line[now] = { state: clone(state), url }; } });
  const store = new Map(), storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
  put('window', { location: globalThis.location, localStorage: storage, sessionStorage: storage, addEventListener: none, removeEventListener: none });
  put('sessionStorage', storage);
  const style = { getPropertyValue: () => '', setProperty: none }, button = { setAttribute: none, removeAttribute: none, style };
  put('document', { hidden: false, querySelector: () => button, getElementById: () => ({ querySelector: none }) });
  put('dispatchEvent', event => { one.told.push(event.type); return true; });

  /** 지금 주소로 페이지를 새로 연다. */
  one.open = () => {
    const query = new URLSearchParams(globalThis.location.search), home = globalThis.location.pathname === '/' && !query.has('city');
    let opened = none, shut = none;
    const screen = () => ({ onScreen: true, loading: false, leave() { this.onScreen = false; }, rest() { one.calls.push('메뉴'); this.onScreen = true; this.loading = false; }, returning() { one.calls.push('로딩 막'); this.onScreen = true; this.loading = true; }, async ready() { this.loading = false; }, live() { one.live++; }, still: one.still, descending: none, failed() { one.calls.push('첫 화면 실패'); } }), boot = home ? screen() : undefined;
    const mode = { battleReady: true, tankPoint: [3, 4], setBattle: on => { one.calls.push(on ? '전투 켬' : '전투 끔'); if (on) map.renderer.flyingOver = false; }, beginBattle: none, rest: on => { one.calls.push(on ? '멈춤' : '다시 그림'); }, soar: async () => { one.soars++; if (one.dark) throw new Error('지도를 그리지 못했습니다.'); return !one.empty; }, hush: () => { one.hushes++; }, hideMap: on => { one.calls.push(on ? '덮음' : '덮은 것 걷음'); }, stageExplore: async () => { one.calls.push('탐색 그림'); await one.painting; if (one.broken) throw new Error('탐색을 그리지 못했습니다.'); }, stageBattle: async () => { one.raised++; await one.preparing; }, mix: none, resortie: async () => { one.sorties++; } };
    const map = { loading: null, mode: '3d', renderer: { tiled: true, mode, looking: () => [1, 2], snapshot: none, enterFlight: async () => { one.calls.push('비행'); map.renderer.flyingOver = true; await one.rising; }, leaveFlight: async () => { map.renderer.flyingOver = false; } }, coords: () => [37.5, 127], frame: () => ({ point: () => [0, 0] }), commit: none, rollback: none, setAside: none, views() { return [{ renderer: this.renderer }]; },
      async choose(view) { this.mode = view; }, finished: () => new Promise(done => { opened = () => { map.loading = null; done(true); }; }) };
    const plan = { open: false, begin() { this.open = true; }, end() { this.open = false; }, release: none, index: async () => ({}), placeOf: () => [37.6, 127.1], choose: async ({ cancelled }) => cancelled() || one.unsure ? undefined : operation };
    const field = battleStage({ store: storage, apart, cover: none });
    const fade = async (shot, night, mix, swap, landing, ready) => { one.calls.push(ready ? '짧은 흰 막' : '흰 막'); for (const step of swap() ?? []) void step; if (dim) await new Promise(done => { shut = done; }); };
    const modes = modeChanger({ battle: query.has('battle'), boot, map, plan, field, fade, apart, day: {}, host: { dataset: { mode: '3d' } }, cover: () => { one.calls.push('덮음'); return { close: none }; },
      address: (next, center) => mapModeAddress(globalThis.location.search, 'seoul', 'jongno', next, center),
      page: { leaving: none, fold: none, controls: none, prefetch: none, prepareEntry: async () => {}, say: none, aside: none, home: () => seoul ? one.boot = Object.assign(screen(), { onScreen: false }) : undefined } });
    Object.assign(one, { modes, map, boot, field, opened: () => opened(), fading: () => shut() });
  };
  one.go = async by => { now += by; one.modes.visits.visit(new URLSearchParams(globalThis.location.search)); await settle(); };
  /** 첫 화면의 두 단추. */
  one.enter = async next => { one.modes.accept(next); await settle(); };
  one.leave = to => one.modes.leave(to, { over: () => one.calls.push('판 닫음'), failed: text => one.calls.push(text ?? '못 나감') });
  one.home = async () => { await one.leave('home'); await settle(); };
  one.fight = () => new URLSearchParams(globalThis.location.search).has('battle');
  one.battles = () => line.filter(({ url }) => url.includes('battle=1')).length;
  one.ended = () => one.calls.filter(call => call === '전투 끔').length;
  one.open();
  return one;
}

test('첫 화면에서 투입하면 고른 작전의 칸이 생기고, 뒤로 한 번에 첫 화면으로 간다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.line.length, one.boot.onScreen, one.fight()], [true, 2, false, true]);
  assert.deepEqual(one.state.argosOperation, { ...operation, fresh: false });
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen, one.modes.battle, one.raised, one.ended()], [first, true, false, 1, 1]);
});

test('첫 화면이 떠 있지 않으면 탐색에서 전투로도, 전투에서 탐색으로도 들어가지 않는다', async t => {
  for (const start of [explore, battle]) {
    const one = tab(t, start), fighting = start === battle;
    for (const next of ['battle', 'explore']) await one.enter(next);
    assert.deepEqual([one.calls, one.modes.battle, one.at, one.raised], [[], fighting, start, 0]);
  }
  const one = tab(t, first);
  await one.enter('explore');
  const kept = one.at;
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.at, one.raised], [false, kept, 0]);
});

test('전투에서 첫 화면 말고 다른 곳으로 나가라는 부탁은 거절하고 판을 돌려준다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  const kept = one.at;
  one.calls.length = 0;
  for (const to of ['explore', undefined]) await one.leave(to);
  await settle();
  assert.deepEqual([one.calls, one.modes.battle, one.at], [['못 나감', '못 나감'], true, kept]);
});

test('전투 중에는 2D 지도로 바꾸지 않고, 탐색에서는 두 지도를 오간다', async t => {
  const one = tab(t, battle);
  one.modes.look('2d'); await settle();
  assert.deepEqual([one.map.mode, one.modes.battle], ['3d', true]);
  const other = tab(t, explore);
  other.modes.look('2d'); await settle();
  assert.equal(other.map.mode, '2d');
  other.modes.look('3d'); await settle();
  assert.equal(other.map.mode, '3d');
});

test('뒤로·앞으로 가기로 다른 모드의 주소에 오면 그 모드를 켜지 않고 첫 화면을 띄운다', async t => {
  for (const [start, foreign, steps] of [[explore, battle, ['멈춤', '메뉴']], [battle, explore, ['멈춤', '메뉴', '전투 끔']]]) {
    const one = tab(t, start);
    one.line.push({ url: foreign, state: null });
    await one.go(1);
    assert.deepEqual([one.calls, one.boot.onScreen, one.modes.battle, one.at, one.raised, one.reloads], [steps, true, false, '/', 0, 0]);
    one.calls.length = 0;
    await one.go(-1);
    assert.deepEqual([one.calls, one.boot.onScreen, one.modes.battle, one.at], [[], true, false, '/'], '첫 화면에 머문다');
  }
});

test('첫 화면에서 앞으로 가도 떠난 전투나 탐색이 저절로 시작되지 않고, 단추를 누르면 들어간다', async t => {
  for (const next of ['battle', 'explore']) {
    const one = tab(t, first);
    await one.enter(next);
    await one.go(-1);
    const raised = one.raised;
    one.calls.length = 0;
    await one.go(1);
    assert.deepEqual([one.calls, one.boot.onScreen, one.modes.battle, one.at, one.raised], [[], true, false, '/', raised]);
    await one.enter(next);
    assert.deepEqual([one.boot.onScreen, one.modes.battle, one.line.length], [false, next === 'battle', 2]);
  }
});

test('같은 모드의 주소는 첫 화면을 거치지 않고 그 지도를 연다', async t => {
  const one = tab(t, explore), flat = explore.replace('view=3d', 'view=2d');
  one.line.push({ url: flat, state: null });
  await one.go(1);
  assert.deepEqual([one.map.mode, one.at, one.boot], ['2d', flat, undefined]);
  await one.go(-1);
  assert.deepEqual([one.map.mode, one.at, one.boot], ['3d', explore, undefined]);
});

test('전투에서 첫 화면으로 뒤로 가거나 메인화면으로 나가면 누른 그 자리에서 지도를 멈추고 메뉴를 띄운 뒤 전투를 끝낸다. 로딩 막도 비행의 준비도 없다', async t => {
  for (const home of [false, true]) {
    const one = tab(t, first);
    await one.enter('battle');
    one.calls.length = 0;
    const gone = home ? one.leave('home') : one.go(-1), steps = [...(home ? ['판 닫음'] : []), '멈춤', '메뉴', '전투 끔'];
    await null;
    assert.deepEqual(one.calls, steps, '한 장도 그리기 전에 끝난다');
    await gone; await settle();
    assert.deepEqual([one.calls.length, one.boot.onScreen, one.boot.loading, one.modes.battle, one.modes.switching, one.fight()], [steps.length, true, false, false, false, false]);
  }
});

test('탐색에서 메인화면으로 나가면 세워 둔 지도 위에 메뉴만 뜨고, 탐색 주소가 남지 않는다', async t => {
  const one = tab(t, first);
  await one.enter('explore');
  one.calls.length = 0;
  one.modes.leave('home'); one.modes.leave('home'); await settle();
  assert.deepEqual([one.calls, one.boot.onScreen, one.boot.loading, one.at, one.line.length], [['멈춤', '메뉴'], true, false, '/', 2], '두 번 눌러도 한 번 나간다');
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.line.length], [true, 2]);
});

test('메인화면으로 나가면 전투 주소가 남지 않고, 뒤로 가도 첫 화면이 그대로 있으며, 다시 투입된다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  assert.ok(one.calls.includes('흰 막'));
  await one.home();
  assert.deepEqual([one.at, one.line.length, one.battles()], ['/', 2, 0]);
  one.calls.length = 0;
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen, one.calls], [first, true, []], '이미 선 첫 화면을 다시 띄우지 않는다');
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.raised, one.line.length], [true, false, 2, 2]);
  assert.deepEqual(one.calls.filter(each => each.endsWith('흰 막')), ['짧은 흰 막'], '세워 둔 지도로 바로 들어간다');
});

test('탐색과 전투에서 메인화면으로 나가면 듣던 음악을 멈추라고 누른 순간에 알린다', async t => {
  for (const start of [explore, battle]) {
    const one = tab(t, start);
    one.leave('home');
    assert.ok(one.told.includes('lq:home'), start);
    await settle();
  }
});

test('첫 화면으로 돌아오면 로딩 막 없이 세워 둔 지도를 다시 보이고, 첫 그림이 나온 뒤에 배경 그림을 걷는다', async t => {
  t.mock.method(console, 'error', none);
  for (const [put, live] of [[{}, 1], [{ empty: true }, 0], [{ dark: true }, 0], [{ still: true }, 0]]) {
    const one = Object.assign(tab(t, first), put);
    if (put.still) one.open();
    await one.enter('battle');
    one.calls.length = 0;
    await one.home();
    assert.deepEqual([one.calls, one.boot.onScreen, one.boot.loading], [['판 닫음', '멈춤', '메뉴', '전투 끔'], true, false], '로딩 막도 비행의 준비도 없다');
    assert.deepEqual([one.soars, one.live], [put.still ? 0 : 1, live], JSON.stringify(put));
    await one.enter('battle');
    assert.equal(one.modes.battle, true, '그림으로 남아도 투입된다');
  }
});

test('돌아온 첫 화면에서 작전 화면을 열면 준비를 그만두고, 투입하지 않고 닫으면 이어서 보인다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  await one.home();
  Object.assign(one, { soars: 0, hushes: 0, live: 0, unsure: true });
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.hushes, one.soars, one.live], [false, true, 1, 1, 1]);
  one.unsure = false;
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.hushes, one.soars], [true, 2, 1], '전투로 가면 다시 보이지 않는다');
});

test('메뉴만 띄운 첫 화면에서 둘러보기를 누르면 탐색의 첫 그림을 준비한 뒤 세워 둔 지도로 바꾸고, 뒤로 가면 다시 첫 화면이다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  await one.home();
  one.calls.length = 0;
  await one.enter('explore');
  assert.deepEqual(one.calls, ['탐색 그림', '짧은 흰 막', '다시 그림']);
  assert.deepEqual([one.boot.onScreen, one.modes.battle, one.modes.switching, one.battles(), new URLSearchParams(one.at.split('?')[1]).get('city')], [false, false, false, 0, 'seoul']);
  one.calls.length = 0;
  await one.go(-1);
  assert.deepEqual([one.calls, one.at, one.boot.onScreen, one.boot.loading], [['멈춤', '메뉴'], first, true, false], '탐색에서도 로딩 없이 돌아간다');
});

test('메뉴만 띄운 첫 화면에서 둘러보기를 준비하지 못하면 덮은 지도를 걷고 첫 화면에 남아, 두 단추를 다시 누를 수 있다', async t => {
  t.mock.method(console, 'error', none);
  for (const next of ['explore', 'battle']) {
    const one = tab(t, first);
    await one.enter('battle');
    await one.home();
    one.broken = true;
    one.calls.length = 0;
    await one.enter('explore');
    assert.deepEqual([one.calls, one.boot.onScreen, one.modes.switching, one.at], [['탐색 그림', '덮은 것 걷음'], true, false, '/']);
    one.broken = false;
    await one.enter(next);
    assert.deepEqual([one.boot.onScreen, one.modes.battle], [false, next === 'battle']);
  }
});

test('둘러보기의 첫 그림을 준비하는 동안 첫 화면을 지키고, 그 사이 누른 투입은 나중에도 시작하지 않는다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  await one.home();
  const { raised } = one;
  let painted;
  one.painting = new Promise(done => { painted = done; });
  one.calls.length = 0;
  await one.enter('explore');
  for (const next of ['battle', 'explore']) await one.enter(next);
  assert.deepEqual([one.calls, one.boot.onScreen, one.modes.switching, one.at], [['탐색 그림'], true, true, '/']);
  painted(); await settle();
  assert.deepEqual([one.calls, one.boot.onScreen, one.modes.battle, one.raised], [['탐색 그림', '짧은 흰 막', '다시 그림'], false, false, raised]);
});

test('갑자기 닫힐 때를 위한 기록은 첫 화면으로 나갈 때 한 번 지우고, 재출격에서는 지우지 않는다', async t => {
  const one = tab(t, first), left = [];
  await one.enter('battle');
  const { drop } = one.field;
  one.field.drop = () => { left.push(one.ended()); drop(); };
  globalThis.window.localStorage.setItem('lq:argos-return', '{}');
  await one.modes.resortie(operation, none);
  assert.deepEqual([left, globalThis.window.localStorage.getItem('lq:argos-return')], [[], '{}']);
  await one.home();
  assert.deepEqual([left, globalThis.window.localStorage.getItem('lq:argos-return')], [[0], null]);
  await one.enter('explore');
  await one.home();
  assert.deepEqual(left, [0], '둘러보기에서 나올 때는 지울 전투가 없다');
});

test('준비 중에 누른 단추는 버리고, 준비가 끝나도 저절로 들어가지 않는다', async t => {
  for (const next of ['battle', 'explore']) {
    const one = tab(t, first);
    Object.assign(one.boot, { loading: true, choice: next });
    await one.enter(next);
    assert.equal(one.boot.choice, undefined);
    one.boot.loading = false;
    await one.modes.visits.resume(); await settle();
    assert.deepEqual([one.boot.onScreen, one.modes.battle, one.calls, one.line.length], [true, false, [], 1]);
  }
});

test('데스크톱이 2D 지도를 여는 중이거나 보고 있을 때도 뒤에 세워 둔 3D 지도를 꺼내 막 없이 첫 화면을 띄운다', async t => {
  for (const loading of ['2d', null]) for (const press of [false, true]) {
    const one = tab(t, first), standing = one.map.renderer;
    await one.enter('explore');
    Object.assign(one.map, { mode: '2d', loading, renderer: loading ? undefined : { mode: undefined }, views: () => [{ renderer: one.map.renderer }, { renderer: standing }],
      async choose(view) { this.mode = view; this.loading = null; this.renderer = standing; one.calls.push(view); } });
    one.calls.length = 0;
    if (press) { one.modes.leave('home'); await settle(); } else await one.go(-1);
    assert.deepEqual([one.calls, one.boot.onScreen, one.boot.loading], [['멈춤', '메뉴', '3d'], true, false]);
  }
});

test('메뉴만 띄운 동안 지도가 끊겨 새로 만들었으면 세워 둔 지도로 보지 않고 새 지도의 비행에서 내려온다', async t => {
  const one = tab(t, first);
  await one.enter('battle');
  await one.home();
  one.map.renderer = { ...one.map.renderer, flyingOver: true, mode: { ...one.map.renderer.mode, stageExplore: () => assert.fail('옛 지도의 길') }, leaveFlight: async () => { one.calls.push('하강'); } };
  one.calls.length = 0;
  await one.enter('explore');
  assert.deepEqual([one.calls, one.boot.onScreen, one.modes.switching], [['하강'], false, false]);
});

test('지도 주소로 연 페이지도 탐색에서 메인화면으로 나가면 새로 열지 않고 메뉴를 띄우며, 거기서 투입되고 뒤로 가면 첫 화면이다', async t => {
  const one = tab(t, explore.replace('/?', '/game-map/index.html?'));
  await one.home();
  assert.deepEqual([one.at, one.reloads, one.line.length, one.modes.battle], ['/game-map/home.html', 0, 1, false]);
  assert.deepEqual(one.calls, ['판 닫음', '멈춤', '메뉴']);
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.reloads, one.line.length], [true, false, 0, 2]);
  await one.go(-1);
  assert.deepEqual([one.at, one.modes.battle, one.boot.onScreen, one.reloads], ['/game-map/home.html', false, true, 0]);
});

test('다른 도시의 지도로 연 페이지에서는 탐색과 전투 모두 첫 화면의 주소를 새로 연다', async t => {
  for (const start of [explore, battle]) {
    const one = tab(t, start.replace('/?', '/game-map/index.html?'), { seoul: false });
    await one.home();
    assert.deepEqual([one.at, one.reloads, one.line.length, one.battles(), one.modes.battle], ['/game-map/home.html', 1, 1, 0, false]);
    assert.deepEqual(one.calls, ['판 닫음', '덮음'], '새로 여는 동안 로딩 막으로 덮는다');
  }
});

test('투입을 준비하지 못하면 첫 화면이 실패를 알리고 탐색으로 넘어가지 않는다', async t => {
  t.mock.method(console, 'error', none);
  t.mock.method(globalThis, 'fetch', async () => ({}));
  const one = tab(t, first);
  one.preparing = Promise.reject(new Error('전투를 만들지 못했습니다.'));
  one.preparing.catch(none);
  await one.enter('battle');
  assert.deepEqual([one.calls, one.boot.onScreen, one.modes.battle, one.modes.switching, one.at, one.line.length], [['덮은 것 걷음', '첫 화면 실패'], true, false, false, first, 1]);
});

test('전투까지 세워 둔 3D 지도가 없을 때만 로딩 막을 덮고 비행을 준비하며, 그 사이 앞으로 가도 첫 화면에 머문다', async t => {
  const one = tab(t, first);
  let risen;
  await one.enter('explore');
  one.map.renderer.mode.battleReady = false;
  one.calls.length = 0;
  one.rising = new Promise(done => { risen = done; });
  await one.go(-1); await one.go(1);
  assert.deepEqual([one.calls, one.boot.loading], [['로딩 막', '비행'], true]);
  risen(); await settle();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.boot.loading, one.at, one.line.length], [false, true, false, '/', 2]);
});

test('전투 주소로 바로 연 페이지에서 나오면 전투 주소가 남지 않고 전투를 한 번 끝낸다', async t => {
  const one = tab(t, battle);
  await one.home();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.line.length, one.battles(), one.ended()], [false, true, 1, 0, 1]);
});

test('두 모드에 번갈아 들어가고 재출격해도 기록이 쌓이지 않고, 전투는 나갈 때마다 한 번만 끝난다', async t => {
  for (const start of [first, explore, battle]) {
    const one = tab(t, start);
    if (start !== first) await one.home();
    one.calls.length = 0;
    for (let i = 1; i <= 4; i++) {
      await one.enter('battle');
      await one.modes.resortie({ ...operation, plan: 'long' }, none);
      assert.deepEqual([one.modes.battle, one.sorties, one.ended()], [true, i, i - 1], '재출격은 전투 안에서 이어진다');
      await one.home();
      assert.deepEqual([one.modes.battle, one.boot.onScreen, one.ended()], [false, true, i]);
      await one.enter('explore');
      assert.equal(one.boot.onScreen, false);
      await one.home();
      assert.deepEqual([one.boot.onScreen, one.ended(), one.battles(), one.line.length], [true, i, 0, 2], start);
    }
    await one.go(-1);
    assert.deepEqual([one.modes.battle, one.raised, one.boot.onScreen], [false, 4, true]);
  }
});

test('3D 지도가 열리는 중에 탐색에서 나가면 다 열린 뒤 한 번 나간다', async t => {
  const one = tab(t, explore);
  one.map.loading = '3d';
  one.modes.leave('home'); one.modes.leave('home'); await settle();
  assert.deepEqual([one.calls, one.boot], [[], undefined]);
  one.map.loading = null;
  await one.modes.visits.resume(); await settle();
  assert.deepEqual([one.calls, one.boot.onScreen, one.at], [['멈춤', '메뉴'], true, '/']);
});

test('전투로 바뀌는 중에 나가기를 거듭 누르거나 뒤로 가면, 다 바뀐 뒤 한 번 끝내고 첫 화면에 남는다', async t => {
  for (const act of ['나가기', '뒤로', '2D']) {
    const one = tab(t, first, { dim: true });
    await one.enter('battle');
    assert.equal(one.modes.switching, true);
    if (act === '나가기') { one.leave('home'); one.leave('home'); } else if (act === '2D') one.modes.look('2d'); else one.go(-1);
    await settle();
    assert.equal(one.ended(), 0, '바뀌는 동안에는 끝내지 않는다');
    one.fading(); await settle();
    const away = act !== '2D';
    assert.deepEqual([act, one.modes.battle, one.modes.switching, one.boot.onScreen, one.ended(), one.map.mode], [act, !away, false, away, Number(away), '3d']);
    if (act === '나가기') assert.deepEqual([one.line.length, one.battles()], [2, 0]);
  }
});

test('휴대폰이 페이지를 새로 열며 투입해도 고른 작전을 들고 가고, 나올 때는 새로 열지 않는다', async t => {
  const one = tab(t, first, { apart: true });
  one.map.renderer.tiled = false;
  await one.enter('battle');
  assert.deepEqual([one.fight(), one.reloads, one.line.length], [true, 1, 2]);
  assert.equal(one.state.argosOperation.fresh, true, '새로 연 페이지가 처음부터 시작한다');
  one.open();
  one.modes.outdate();
  await one.home();
  assert.deepEqual([one.boot.onScreen, one.reloads, one.line.length, one.battles()], [true, 1, 2, 0]);
  await one.enter('battle');
  assert.deepEqual([one.modes.battle, one.reloads, one.line.length], [true, 1, 2]);
});

test('새 판이 나온 뒤에도 첫 화면으로 나가거나 거기서 투입하고 둘러볼 때 페이지를 새로 열지 않는다', async t => {
  for (const [out, next] of [['뒤로', 'battle'], ['나가기', 'battle'], ['나가기', 'explore']]) {
    const one = tab(t, first);
    await one.enter('battle');
    one.modes.outdate();
    if (out === '뒤로') await one.go(-1); else await one.home();
    assert.deepEqual([one.reloads, one.boot.onScreen, one.boot.loading], [0, true, false]);
    await one.enter(next);
    assert.deepEqual([one.reloads, one.boot.onScreen, one.modes.battle], [0, false, next === 'battle']);
  }
});

test('전투를 준비하다 그래픽 연결이 끊겨 새로 열어도 기록은 한 칸만 는다', async t => {
  const one = tab(t, first, { apart: true });
  one.map.renderer.mode.battleReady = false;
  one.preparing = new Promise(none);
  await one.enter('battle');
  one.field.handOver({}, { switching: true, fighting: false });
  assert.deepEqual([one.fight(), one.line.length, one.state.argosOperation.plan], [true, 2, 'short']);
  one.preparing = undefined;
  one.open();
  assert.equal(one.modes.battle, true);
  await one.home();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.line.length, one.battles()], [false, true, 2, 0]);
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen], [first, true]);
});
