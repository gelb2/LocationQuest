// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 전투에 들어가고 나올 때 방문 기록이 어떻게 남는지, 브라우저의 기록 줄을 흉내 내 진짜 모드 바꾸기와 이어서 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleStage } from './battle/on-page/stage.js';
import { modeChanger } from './mapped/change-mode.js';
import { mapModeAddress } from './mapped/mode-address.js';

const none = () => {}, settle = async () => { for (let i = 0; i < 12; i++) await new Promise(done => setTimeout(done, 1)); };
const operation = { plan: 'short', origin: { at: [0, 0] }, fresh: true };
const first = '/?seed=2', explore = '/?seed=2&city=seoul&view=3d&region=jongno';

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
    const screen = () => ({ onScreen: true, loading: false, leave() { this.onScreen = false; }, rest() { one.calls.push('메뉴'); this.onScreen = true; this.loading = false; }, returning() { one.calls.push('로딩 막'); this.onScreen = true; this.loading = true; }, async ready() { this.loading = false; }, live() { one.live++; }, still: one.still, descending: none, failed: none }), boot = home ? screen() : undefined;
    const mode = { battleReady: true, tankPoint: [3, 4], setBattle: on => { one.calls.push(on ? '전투 켬' : '전투 끔'); if (on) map.renderer.flyingOver = false; }, beginBattle: none, rest: on => { one.calls.push(on ? '멈춤' : '다시 그림'); }, soar: async () => { one.soars++; if (one.dark) throw new Error('지도를 그리지 못했습니다.'); return !one.empty; }, hush: () => { one.hushes++; }, stageExplore: async () => { one.calls.push('탐색 그림'); if (one.broken) throw new Error('탐색을 그리지 못했습니다.'); }, stageBattle: async () => { one.raised++; await one.preparing; }, mix: none, resortie: async () => { one.sorties++; } };
    const map = { loading: null, mode: '3d', renderer: { tiled: true, mode, looking: () => [1, 2], snapshot: none, enterFlight: async () => { one.calls.push('비행'); map.renderer.flyingOver = true; await one.rising; }, leaveFlight: async () => { map.renderer.flyingOver = false; } }, coords: () => [37.5, 127], frame: () => ({ point: () => [0, 0] }), commit: none, rollback: none, setAside: none, views() { return [{ renderer: this.renderer }]; },
      async choose(view) { this.mode = view; }, finished: () => new Promise(done => { opened = () => { map.loading = null; done(true); }; }) };
    const plan = { open: false, begin() { this.open = true; }, end() { this.open = false; }, release: none, index: async () => ({}), placeOf: () => [37.6, 127.1], choose: async ({ cancelled }) => cancelled() || one.unsure ? undefined : operation };
    const field = battleStage({ store: storage, apart, cover: none });
    const fade = async (shot, night, mix, swap, landing, ready) => { one.calls.push(ready ? '짧은 흰 막' : '흰 막'); for (const step of swap() ?? []) void step; if (dim) await new Promise(done => { shut = done; }); };
    const modes = modeChanger({ battle: query.has('battle'), boot, map, plan, field, fade, apart, day: {}, host: { dataset: { mode: '3d' } }, button, cover: () => { one.calls.push('덮음'); return { close: none }; },
      address: (next, center) => mapModeAddress(globalThis.location.search, 'seoul', 'jongno', next, center),
      page: { leaving: none, fold: none, controls: none, prefetch: none, prepareEntry: async () => {}, say: none, stopped: none, aside: none, home: () => seoul ? one.boot = Object.assign(screen(), { onScreen: false }) : undefined } });
    Object.assign(one, { modes, map, boot, field, opened: () => opened(), fading: () => shut() });
  };
  one.go = async by => { now += by; one.modes.visits.visit(new URLSearchParams(globalThis.location.search)); await settle(); };
  /** 탐색에서는 투입 단추, 전투에서는 멈춤 화면의 나가기다. */
  one.press = async () => { if (one.modes.battle) one.leave('explore'); else one.modes.press(true); await settle(); };
  one.leave = to => one.modes.leave(to, { over: () => one.calls.push('판 닫음'), failed: text => one.calls.push(text ?? '못 나감') });
  one.fight = () => new URLSearchParams(globalThis.location.search).has('battle');
  one.battles = () => line.filter(({ url }) => url.includes('battle=1')).length;
  one.open();
  return one;
}

test('첫 화면에서 투입했다가 단추로 나오면 뒤로 한 번에 첫 화면으로 간다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  assert.deepEqual([one.modes.battle, one.line.length, one.boot.onScreen], [true, 2, false]);
  assert.deepEqual(one.state.argosOperation, { ...operation, fresh: false });
  await one.press();
  assert.deepEqual([one.modes.battle, one.fight(), one.line.length, one.battles()], [false, false, 2, 0]);
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen, one.modes.battle, one.raised], [first, true, false, 1]);
});

test('탐색에서 투입했다가 단추로 나오면 뒤로 한 번에 투입 전의 탐색으로 간다', async t => {
  const one = tab(t, explore);
  await one.press();
  assert.equal(one.modes.battle, true);
  await one.press();
  assert.deepEqual([one.modes.battle, one.line.length, one.battles()], [false, 2, 0]);
  await one.go(-1);
  assert.deepEqual([one.at, one.modes.battle, one.raised], [explore, false, 1]);
});

test('전투 중에 뒤로 가면 전투에서 나가고, 앞으로 가면 고른 작전으로 돌아온다', async t => {
  for (const start of [first, explore]) {
    const one = tab(t, start);
    if (one.boot) one.modes.accept('battle'); else one.modes.press(true);
    await settle();
    await one.go(-1);
    assert.deepEqual([one.at, one.modes.battle, one.raised, one.line.length], [start, false, 1, 2]);
    await one.go(1);
    assert.deepEqual([one.modes.battle, one.raised, one.line.length], [true, 2, 2]);
  }
});

test('전투에서 첫 화면으로 뒤로 가거나 메인화면으로 나가면 누른 그 자리에서 지도를 멈추고 메뉴를 띄운 뒤 전투를 끝낸다. 로딩 막도 비행의 준비도 없다', async t => {
  for (const home of [false, true]) {
    const one = tab(t, first);
    one.modes.accept('battle'); await settle();
    one.calls.length = 0;
    const gone = home ? one.leave('home') : one.go(-1), steps = [...(home ? ['판 닫음'] : []), '멈춤', '메뉴', '전투 끔'];
    await null;
    assert.deepEqual(one.calls, steps, '한 장도 그리기 전에 끝난다');
    await gone; await settle();
    assert.deepEqual([one.calls.length, one.boot.onScreen, one.boot.loading, one.modes.battle, one.modes.switching, one.fight()], [steps.length, true, false, false, false, false]);
  }
});

test('메인화면으로 나가면 전투 주소가 남지 않고, 뒤로 가도 첫 화면이 그대로 있으며, 다시 투입된다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  assert.ok(one.calls.includes('흰 막'));
  await one.leave('home'); await settle();
  assert.deepEqual([one.at, one.line.length, one.battles()], ['/', 2, 0]);
  one.calls.length = 0;
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen, one.calls], [first, true, []], '이미 선 첫 화면을 다시 띄우지 않는다');
  one.modes.accept('battle'); await settle();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.raised, one.line.length], [true, false, 2, 2]);
  assert.deepEqual(one.calls.filter(each => each.endsWith('흰 막')), ['짧은 흰 막'], '세워 둔 지도로 바로 들어간다');
});

test('메인화면으로 나가면 듣던 음악을 멈추라고 바로 알리고, 자유모드로 나가면 알리지 않는다', async t => {
  const home = one => one.told.filter(type => type === 'lq:home').length;
  for (const start of [first, explore]) {
    const one = tab(t, start);
    if (start === first) await one.modes.deploy(true); else await one.press();
    await settle();
    assert.ok(one.modes.battle);
    one.leave('explore'); await settle();
    assert.equal(home(one), 0, '자유모드에서는 듣던 곡이 이어진다');
    await one.press();
    one.leave('home');
    assert.ok(home(one) > 0, '누른 그 순간에 알린다');
    await settle();
  }
});

test('첫 화면으로 돌아오면 로딩 막 없이 세워 둔 지도를 다시 보이고, 첫 그림이 나온 뒤에 배경 그림을 걷는다', async t => {
  t.mock.method(console, 'error', none);
  for (const [put, live] of [[{}, 1], [{ empty: true }, 0], [{ dark: true }, 0], [{ still: true }, 0]]) {
    const one = Object.assign(tab(t, first), put);
    if (put.still) one.open();
    one.modes.accept('battle'); await settle();
    one.calls.length = 0;
    await one.leave('home'); await settle();
    assert.deepEqual([one.calls, one.boot.onScreen, one.boot.loading], [['판 닫음', '멈춤', '메뉴', '전투 끔'], true, false], '로딩 막도 비행의 준비도 없다');
    assert.deepEqual([one.soars, one.live], [put.still ? 0 : 1, live], JSON.stringify(put));
    one.modes.accept('battle'); await settle();
    assert.equal(one.modes.battle, true, '그림으로 남아도 투입된다');
  }
});

test('돌아온 첫 화면에서 작전 화면을 열면 준비를 그만두고, 투입하지 않고 닫으면 이어서 보인다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  await one.leave('home'); await settle();
  Object.assign(one, { soars: 0, hushes: 0, live: 0, unsure: true });
  one.modes.accept('battle'); await settle();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.hushes, one.soars, one.live], [false, true, 1, 1, 1]);
  one.unsure = false;
  one.modes.accept('battle'); await settle();
  assert.deepEqual([one.modes.battle, one.hushes, one.soars], [true, 2, 1], '전투로 가면 다시 보이지 않는다');
});

test('메뉴만 띄운 첫 화면에서 둘러보기를 누르면 탐색의 첫 그림을 준비한 뒤 세워 둔 지도로 바꾸고, 뒤로 가면 다시 첫 화면이다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  await one.leave('home'); await settle();
  one.calls.length = 0;
  one.modes.accept('explore'); await settle();
  assert.deepEqual(one.calls, ['탐색 그림', '짧은 흰 막', '다시 그림']);
  assert.deepEqual([one.boot.onScreen, one.modes.battle, one.modes.switching, one.battles(), new URLSearchParams(one.at.split('?')[1]).get('city')], [false, false, false, 0, 'seoul']);
  one.calls.length = 0;
  await one.go(-1);
  assert.deepEqual([one.calls, one.at, one.boot.onScreen, one.boot.loading], [['멈춤', '메뉴'], '/', true, false], '탐색에서도 로딩 없이 돌아간다');
});

test('메뉴만 띄운 첫 화면에서 둘러보기를 준비하지 못하면 첫 화면에 남고 다시 누를 수 있다', async t => {
  t.mock.method(console, 'error', none);
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  await one.leave('home'); await settle();
  one.broken = true;
  one.modes.accept('explore'); await settle();
  assert.deepEqual([one.boot.onScreen, one.modes.switching, one.at], [true, false, '/']);
  one.broken = false;
  one.modes.accept('explore'); await settle();
  assert.equal(one.boot.onScreen, false);
});

test('데스크톱이 2D 지도를 여는 중이거나 보고 있을 때도 뒤에 세워 둔 3D 지도를 꺼내 막 없이 첫 화면을 띄운다', async t => {
  for (const loading of ['2d', null]) {
    const one = tab(t, first), standing = one.map.renderer;
    one.modes.accept('explore'); await settle();
    Object.assign(one.map, { mode: '2d', loading, renderer: loading ? undefined : { mode: undefined }, views: () => [{ renderer: one.map.renderer }, { renderer: standing }],
      async choose(view) { this.mode = view; this.loading = null; this.renderer = standing; one.calls.push(view); } });
    one.calls.length = 0;
    await one.go(-1);
    assert.deepEqual([one.calls, one.boot.onScreen, one.boot.loading], [['멈춤', '메뉴', '3d'], true, false]);
  }
});

test('메뉴만 띄운 동안 지도가 끊겨 새로 만들었으면 세워 둔 지도로 보지 않고 새 지도의 비행에서 내려온다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  await one.leave('home'); await settle();
  one.map.renderer = { ...one.map.renderer, flyingOver: true, mode: { ...one.map.renderer.mode, stageExplore: () => assert.fail('옛 지도의 길') }, leaveFlight: async () => { one.calls.push('하강'); } };
  one.calls.length = 0;
  one.modes.accept('explore'); await settle();
  assert.deepEqual([one.calls, one.boot.onScreen, one.modes.switching], [['하강'], false, false]);
});

test('비행이 뜬 첫 화면에서 뒤로 가서 탐색에 오면 비행이 그 주소의 자리에 내려앉는다', async t => {
  const one = tab(t, first), landed = [];
  const watch = () => {
    one.map.frame = () => ({ point: (lng, lat) => [lng, lat] });
    const leave = one.map.renderer.leaveFlight;
    one.map.renderer.leaveFlight = async point => { landed.push(point); await leave(); };
  };
  watch();
  one.map.renderer.flyingOver = true;
  one.modes.accept('explore'); await settle();
  const kept = one.at;
  await one.press();
  one.map.renderer.mode.battleReady = false; // 세워 둔 지도가 없어 비행으로 돌아간다
  await one.leave('home'); await settle();
  await one.go(-1);
  assert.deepEqual([one.at, one.boot.onScreen, one.modes.battle], [kept, false, false]);
  // `서울 탐색` 단추는 비행 모서리에 내려앉고, 뒤로 가기는 주소의 `at`(위도, 경도)에 내려앉는다.
  assert.deepEqual(landed, [undefined, [127, 37.5]]);
});

test('지도 주소로 연 페이지도 메인화면으로 나가면 새로 열지 않고 메뉴를 띄우며, 거기서 다시 투입되고 뒤로 가면 투입 전의 탐색이다', async t => {
  const start = explore.replace('/?', '/game-map/index.html?');
  const one = tab(t, start);
  await one.press();
  one.calls.length = 0;
  await one.leave('home'); await settle();
  assert.deepEqual([one.at, one.reloads, one.line.length, one.battles(), one.modes.battle], ['/game-map/home.html', 0, 2, 0, false]);
  assert.deepEqual(one.calls, ['판 닫음', '멈춤', '메뉴', '전투 끔']);
  assert.equal(one.line[0].url, start);
  one.modes.accept('battle'); await settle();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.reloads], [true, false, 0]);
  await one.go(-1); await one.go(-1);
  assert.deepEqual([one.at, one.modes.battle, one.boot.onScreen, one.reloads], [start, false, false, 0]);
});

test('다른 도시의 지도로 연 페이지에서 메인화면으로 나가면 첫 화면의 주소를 새로 열고, 뒤로 가면 투입 전의 탐색이다', async t => {
  const start = explore.replace('/?', '/game-map/index.html?');
  const one = tab(t, start, { seoul: false });
  await one.press();
  one.calls.length = 0;
  await one.leave('home'); await settle();
  assert.deepEqual([one.at, one.reloads, one.line.length, one.battles(), one.modes.battle], ['/game-map/home.html', 1, 2, 0, false]);
  assert.deepEqual(one.calls, ['판 닫음', '덮음'], '새로 여는 동안 로딩 막으로 덮는다');
  assert.equal(one.line[0].url, start);
});

test('탐색을 그리지 못하면 전투에 남고 결산 판에 알린다', async t => {
  t.mock.method(console, 'error', none);
  const one = tab(t, explore);
  await one.press();
  one.broken = true; one.calls.length = 0;
  await one.press();
  assert.deepEqual([one.calls, one.modes.battle, one.modes.switching], [['탐색 그림', '탐색 지도를 열지 못했습니다. 다시 누르세요.'], true, false]);
  one.broken = false;
  await one.press();
  assert.equal(one.modes.battle, false);
  one.calls.length = 0;
  await one.leave('explore');
  assert.deepEqual(one.calls, ['못 나감'], '이미 나온 뒤의 누름은 판을 돌려놓는다');
});

test('전투까지 세워 둔 3D 지도가 없을 때만 로딩 막을 덮고 비행을 준비하며, 그 사이 앞으로 가면 다 연 뒤에 그 화면으로 간다', async t => {
  const one = tab(t, first);
  let risen;
  one.modes.accept('explore'); await settle();
  one.map.renderer.mode.battleReady = false;
  one.calls.length = 0;
  one.rising = new Promise(done => { risen = done; });
  await one.go(-1); await one.go(1);
  assert.deepEqual([one.calls, one.boot.loading], [['로딩 막', '비행'], true]);
  risen(); await settle();
  assert.deepEqual([one.modes.battle, one.boot.onScreen, one.line.length], [false, false, 2]);
});

test('전투 주소로 바로 연 페이지에서 단추로 나오면 전투 주소가 남지 않는다', async t => {
  const one = tab(t, explore + '&battle=1');
  await one.press();
  assert.deepEqual([one.modes.battle, one.line.length, one.battles(), one.fight()], [false, 1, 0, false]);
});

test('들어가고 나오기를 되풀이하거나 재출격해도 기록이 쌓이지 않고, 뒤로 가면 탐색이나 첫 화면이 나온다', async t => {
  for (const start of [first, explore, explore + '&battle=1']) {
    const one = tab(t, start);
    if (one.boot) { one.modes.accept('battle'); await settle(); await one.press(); }
    if (one.modes.battle) await one.press();
    const lengths = [];
    for (let i = 0; i < 4; i++) {
      await one.press();
      assert.equal(one.modes.battle, true);
      await one.modes.resortie({ ...operation, plan: 'long' }, none);
      await one.press();
      assert.deepEqual([one.modes.battle, one.battles()], [false, 0]);
      lengths.push(one.line.length);
    }
    assert.equal(one.sorties, 4);
    assert.equal(lengths[3], lengths[0], `${start}: ${lengths}`);
    assert.ok(lengths[3] <= 3);
    const raised = one.raised;
    while (one.line[0].url !== one.at) await one.go(-1);
    assert.deepEqual([one.modes.battle, one.raised, Boolean(one.boot?.onScreen)], [false, raised, start === first]);
  }
});

test('다시 투입한 전투에서 뒤로 가도 앞서 나온 탐색으로 간다', async t => {
  const one = tab(t, first);
  one.modes.accept('battle'); await settle();
  await one.press(); await one.press();
  assert.equal(one.modes.battle, true);
  await one.go(-1);
  assert.deepEqual([one.modes.battle, one.fight(), one.boot.onScreen], [false, false, false]);
});

test('3D 지도가 열리는 중에 투입했다가 나와도 전투 주소가 남지 않는다', async t => {
  const one = tab(t, explore);
  one.map.loading = '3d';
  await one.press();
  assert.equal(one.modes.battle, false);
  one.opened(); await settle();
  assert.deepEqual([one.modes.battle, one.line.length], [true, 2]);
  await one.press();
  assert.deepEqual([one.modes.battle, one.line.length, one.battles()], [false, 2, 0]);
});

test('나가는 중에 투입이나 지도 단추를 눌러도 앞 전투의 주소가 남지 않는다', async t => {
  for (const [when, act] of [['바뀐 뒤', '투입'], ['바뀌기 전', '투입'], ['바뀐 뒤', '2D'], ['바뀌기 전', '2D'], ['바뀌기 전', '뒤로']]) {
    const one = tab(t, explore, { dim: true });
    one.modes.press(true); await settle(); one.fading(); await settle();
    let ready;
    if (when === '바뀌기 전') one.map.renderer.mode.stageExplore = () => new Promise(done => { ready = done; });
    await one.press();
    assert.equal(one.modes.switching, true);
    if (act === '투입') one.modes.press(true); else if (act === '2D') one.modes.look('2d'); else one.go(-1);
    await settle(); ready?.(); await settle(); one.fading(); await settle(); one.fading(); await settle();
    // 화면이 바뀌기 전의 모드 단추는 아직 나가기 단추라 나가던 전환을 마친다.
    const label = [when, act], again = act === '투입' && when === '바뀐 뒤';
    assert.deepEqual([label, one.modes.battle, one.modes.switching, one.fight()], [label, again, false, again]);
    if (again) { await one.press(); one.fading(); await settle(); }
    if (act === '뒤로') assert.equal(one.at, explore); else assert.deepEqual([label, one.battles()], [label, 0]);
    assert.ok(one.line.length <= 3, `${label}: ${one.line.length}`);
  }
});

test('휴대폰이 페이지를 새로 열며 들어가고 나와도 같은 기록이 남는다', async t => {
  const one = tab(t, explore, { apart: true });
  for (let i = 0; i < 3; i++) {
    one.map.renderer.tiled = false;
    await one.press();
    assert.deepEqual([one.fight(), one.reloads], [true, 2 * i + 1]);
    assert.equal(one.state.argosOperation.fresh, true, '새로 연 페이지가 처음부터 시작한다');
    one.open();
    one.modes.outdate();
    await one.press();
    assert.deepEqual([one.fight(), one.reloads, one.line.length, one.battles()], [false, 2 * i + 2, 2, 0]);
    one.open();
  }
  await one.go(-1);
  assert.deepEqual([one.at, one.modes.battle], [explore, false]);
});

test('새 판이 나온 뒤에도 첫 화면으로 나가거나 거기서 투입하고 둘러볼 때 페이지를 새로 열지 않는다', async t => {
  for (const [out, next] of [['뒤로', 'battle'], ['나가기', 'battle'], ['나가기', 'explore']]) {
    const one = tab(t, first);
    one.modes.accept('battle'); await settle();
    one.modes.outdate();
    if (out === '뒤로') await one.go(-1); else { await one.leave('home'); await settle(); }
    assert.deepEqual([one.reloads, one.boot.onScreen, one.boot.loading], [0, true, false]);
    one.modes.accept(next); await settle();
    assert.deepEqual([one.reloads, one.boot.onScreen, one.modes.battle], [0, false, next === 'battle']);
  }
});

test('전투를 준비하다 그래픽 연결이 끊겨 새로 열어도 기록은 한 칸만 는다', async t => {
  const one = tab(t, explore, { apart: true });
  one.map.renderer.mode.battleReady = false;
  one.preparing = new Promise(none);
  await one.press();
  one.field.handOver({}, { switching: true, fighting: false });
  assert.deepEqual([one.fight(), one.line.length, one.state.argosOperation.plan], [true, 2, 'short']);
  one.preparing = undefined;
  one.open();
  assert.equal(one.modes.battle, true);
  await one.press();
  // 준비하다 닫힌 탭의 휴대폰은 나갈 때도 페이지를 새로 연다.
  one.open();
  assert.deepEqual([one.modes.battle, one.line.length, one.battles()], [false, 2, 0]);
  await one.go(-1);
  assert.equal(one.at, explore);
});
