// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 3D 지도를 여는 중에 누른 투입이 버려지지 않는지, 진짜 지도 여닫기와 모드 바꾸기를 이어서 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { modeChanger } from './mapped/change-mode.js';
import { mapOpening } from './mapped/opening/index.js';
import { wholeWait } from './mapped/whole-wait.js';

const none = () => {}, later = () => new Promise(done => setTimeout(done, 1));
const settle = async () => { for (let i = 0; i < 8; i++) await later(); };
const operation = { origin: { at: [0, 0] }, seed: 7 };
const control = { setAttribute: none, removeAttribute: none, style: { getPropertyValue: () => '', setProperty: none } };

/** 첫 화면이 떠 있는 동안 그 뒤의 지도를 여는 페이지. `apart` 는 한 번에 한 모드만 들고 있는 휴대폰 크기, 아니면 데스크톱 크기다. `battle` 은 전투 주소로 연 페이지, `home` 이 거짓이면 첫 화면이 없는 페이지다. */
function page(t, { apart, battle = false, home = !battle, slow = false, still = false } = {}) {
  // `still` 이면 조각이 설 때까지 덮은 막을 `waiting` 의 `done()` 까지 걷지 않는다.
  const calls = [], gates = [], waiting = [], old = { document: globalThis.document, location: globalThis.location, history: globalThis.history, addEventListener: globalThis.addEventListener };
  const box = () => { const names = new Set(), one = new EventTarget(); return Object.assign(one, { classList: { add: name => names.add(name), remove: name => names.delete(name), contains: name => names.has(name) }, remove() { host.list = host.list.filter(item => item !== one); } }); };
  const host = { list: [], dataset: {}, get firstElementChild() { return this.list[0]; }, append(one) { this.list.push(one); }, replaceChildren(...all) { this.list = all; }, querySelector() { return this.list.find(one => one.classList.contains('mode-staged')); } };
  globalThis.document = { hidden: false, createElement: box, querySelector: selector => selector === '[data-entry=battle]' ? control : null };
  globalThis.location = { pathname: '/game-map/index.html', search: '', reload: () => calls.push('새로 엶'), replace: none };
  globalThis.history = { state: null, pushState: state => calls.push(state?.argosOperation ? '작전을 들고 감' : '주소'), replaceState: none };
  globalThis.dispatchEvent ??= none;
  t.after(() => Object.assign(globalThis, old));
  const scene = name => ({ name, lite: name === '3D', manifest: { originWgs84: [127, 37], bounds: [-100, -100, 100, 100] }, places: { landmarks: [] } });
  const covers = { now: 0 }, cover = () => { covers.now++; calls.push('막'); let open = true; return { close() { if (open) { open = false; covers.now--; } } }; };
  const standing = wholeWait({ away: () => modes.battle, cover: none, uncover: none });
  let modes;
  const map = mapOpening({ host, onBoot: none, places: { upcoming: Promise.resolve({}), configuration: new URLSearchParams(), inCity: () => false },
    files: { load: async () => ({ tiles: {}, regions: { jongno: [200000, 550000] }, grid: { west: 199520, north: 550480, size: 960 } }), places: async () => scene('3D'), scene: async () => scene('2D'), ring: async () => undefined, dropScene: none, dropRing: none, keep: id => calls.push('자료 ' + id) },
    page: { settled: undefined, leaving: none, refuses2d: () => false, wantsTiles: () => true, needsTiles: () => undefined, starting: next => calls.push(next + ' 여는 중'), forget: none, restored: none, coming: none, whole: standing.whole, uncover: none, goal: none, region: () => 'jongno', modules: async () => ({}), prepare: none, placed: none, sun: none, opened: none, handOver: none,
      shown: (candidate, { next }) => calls.push(next + ' 보임'), returned: none, failed: (next, failure) => calls.push('실패 화면'), ended: () => modes.visits.resume(),
      // 지도 열기를 일부러 늦춘다. 문을 열어야 다음으로 간다.
      make: async (module, mount, { next }) => { await new Promise((open, fail) => gates.push({ next, open, fail })); return { name: next, tiled: next === '3d', whole: (told, signal) => new Promise((done, fail) => { waiting.push({ signal, done }); signal.addEventListener('abort', () => fail(signal.reason), { once: true }); if (!still) done(); }), view: none, light: none, looking: () => [0, 0], suspend: none, snapshot: none, destroy: none,
        mode: next === '3d' ? { battleReady: true, hideMap: on => calls.push(on ? '지도를 가림' : '지도를 다시 그림'), setBattle: on => calls.push(on ? '전투' : '탐색'), beginBattle: none, stageExplore: async () => {}, mix: none } : undefined }; } } });
  let depart;
  const plan = { open: false, begin() { this.open = true; }, end() { this.open = false; }, index: async () => ({}), placeOf: () => [37, 127], release: none,
    choose: async ({ cancelled }) => { calls.push('작전 창'); const chosen = await new Promise(done => { depart = done; }); return cancelled() ? undefined : chosen; } };
  // `slow` 면 전투를 세우는 일을 `raise()` 할 때까지 늦춘다.
  const raised = []; let raise;
  const field = { guard: {}, broken: false, broke() { this.broken = true; calls.push('전투 준비 실패'); }, over: none, drop: none, raise: async (mode, { operation }) => { raised.push(operation); if (slow) await new Promise((done, fail) => { raise = error => error ? fail(error) : done(); }); } };
  const boot = home ? { onScreen: true, loading: false, still: true, descending: none, failed: () => calls.push('첫 화면 실패'), leave() { this.onScreen = false; } } : undefined;
  modes = modeChanger({ battle, map, plan, field, fade: async (shot, night, mix, swap) => { for (const step of swap()) void step; }, apart, day: {}, host, cover, boot, address: () => '?', page: { leaving: none, prefetch: none, say: text => calls.push(text), controls: none, aside: none, fold: none, boarding: standing.hurry, boarded: () => standing.calm(map.renderer, map.signal) } });
  return { calls, waiting, covers, standing, boot, map, modes, raised, host, raise: error => raise(error), depart: () => depart(operation), async gate(next) { await settle(); return gates.findLast(gate => gate.next === next); } };
}

for (const [size, apart] of [['휴대폰 크기', true], ['데스크톱 크기', false]]) {
  test(`3D 지도를 여는 중에 투입하고 출발하면, 다 열린 뒤 고른 작전으로 전투가 시작된다 (${size})`, async t => {
    const { calls, covers, standing, map, modes, raised, depart, gate } = page(t, { apart });
    map.choose('3d');
    const opening = await gate('3d');
    modes.accept('battle'); await settle();
    depart(); await settle();
    assert.equal(map.loading, '3d');
    assert.equal(covers.now, 1, '기다리는 동안 로딩 막을 덮는다');
    assert.equal(standing.chosen, operation, '여는 중인 지도가 고른 출발지에서 전투를 준비한다');
    assert.deepEqual(raised, []);
    opening.open(); await settle();
    assert.deepEqual(raised, [operation]);
    assert.deepEqual([modes.battle, standing.chosen], [true, undefined]);
    assert.equal(covers.now, 0);
    assert.equal(calls.filter(call => call === '전투').length, 1);
  });

  test(`2D에서 3D로 가는 중에 투입하고 출발하면, 전투를 다 세울 때까지 막을 덮는다 (${size})`, async t => {
    const { calls, covers, host, map, modes, raised, raise, depart, gate } = page(t, { apart, slow: true });
    map.choose('2d');
    (await gate('2d')).open(); await settle();
    host.dataset.mode = '2d';
    map.choose('3d');
    const opening = await gate('3d');
    modes.accept('battle'); await settle();
    depart(); await settle();
    assert.deepEqual([map.loading, covers.now, raised.length], ['3d', 1, 0]);
    opening.open(); await settle();
    // 지도는 열렸고 전투는 아직 세우는 중이다. 여기서 막을 걷으면 탐색으로 돌아간 것처럼 보인다.
    assert.deepEqual([map.loading, covers.now, raised.length, modes.battle], [null, 1, 1, false]);
    raise(); await settle();
    assert.deepEqual([covers.now, raised, modes.battle, map.mode], [0, [operation], true, '3d']);
    assert.ok(calls.includes('전투'));
  });

  test(`전투를 세우지 못하면 막을 걷고 첫 화면에서 알린다 (${size})`, async t => {
    t.mock.method(console, 'error', none);
    const { calls, covers, boot, map, modes, raise, depart, gate } = page(t, { apart, slow: true });
    map.choose('3d');
    const opening = await gate('3d');
    modes.accept('battle'); await settle();
    depart(); await settle();
    opening.open(); await settle();
    raise(new Error('전투를 만들지 못했습니다.')); await settle();
    assert.deepEqual([covers.now, modes.battle, boot.onScreen, calls.includes('첫 화면 실패')], [0, false, true, true]);
    assert.ok(calls.includes('지도를 다시 그림'), '전투로 바뀌지 못하면 멈춰 둔 지도를 다시 그린다');
    assert.ok(!calls.includes('작전을 들고 감'), '전투 주소를 남기지 않는다');
  });

  test(`기다리던 3D 지도를 열지 못하면 막을 걷고 실패 화면을 남긴다 (${size})`, async t => {
    t.mock.method(console, 'error', none);
    const { calls, covers, map, modes, raised, depart, gate } = page(t, { apart });
    map.choose('3d');
    const opening = await gate('3d');
    modes.accept('battle'); await settle();
    depart(); await settle();
    opening.fail(new Error('지도 자료를 읽지 못했습니다.')); await settle();
    assert.deepEqual([calls.at(-1), raised, modes.battle, covers.now, map.renderer], ['실패 화면', [], false, 0, null]);
  });

  test(`기다리는 중에 뒤로 가면 첫 화면에 머물고, 다른 지도와 동네를 고르면 나중에 고른 것을 따른다 (${size})`, async t => {
    for (const later of ['뒤로', '2D', '동네']) {
      const { boot, map, modes, raised, covers, depart, gate } = page(t, { apart });
      map.choose('3d');
      const opening = await gate('3d');
      modes.accept('battle'); await settle();
      depart(); await settle();
      if (later === '뒤로') modes.visits.visit(new URLSearchParams('view=2d'));
      else if (later === '2D') map.choose('2d');
      else modes.dismiss();
      opening.open();
      if (later === '2D') (await gate('2d')).open();
      await settle();
      assert.deepEqual([later, raised, modes.battle, boot.onScreen, covers.now, map.mode], [later, [], false, true, 0, later === '2D' ? '2d' : '3d']);
    }
  });
}

for (const [size, apart] of [['휴대폰 크기', true], ['데스크톱 크기', false]]) test(`지도를 기다리는 동안 두 단추를 섞어 눌러도 먼저 누른 모드 하나만 시작한다 (${size})`, async t => {
  for (const presses of [['explore', 'battle', 'explore'], ['explore', 'explore', 'battle'], ['battle', 'explore', 'battle']]) {
    const { calls, boot, map, modes, raised, depart, gate } = page(t, { apart }), fighting = presses[0] === 'battle';
    map.choose('3d');
    const opening = await gate('3d');
    for (const press of presses) { modes.accept(press); await settle(); }
    if (fighting) { depart(); await settle(); modes.accept('explore'); }
    assert.deepEqual([presses, boot.onScreen, modes.battle], [presses, true, false], '지도가 열리기 전에는 첫 화면에 머문다');
    opening.open(); await settle();
    const count = name => calls.filter(call => call === name).length;
    assert.deepEqual([presses, boot.onScreen, modes.battle, modes.switching], [presses, false, fighting, false]);
    assert.deepEqual([presses, count('작전 창'), raised.length, count('전투'), count('주소') + count('작전을 들고 감')], [presses, ...fighting ? [1, 1, 1] : [0, 0, 0], 1]);
  }
});

test('기다리던 지도를 열지 못하면 누른 둘러보기를 잊고, 다시 누른 단추를 듣는다', async t => {
  t.mock.method(console, 'error', none);
  const { calls, boot, map, modes, raised, depart, gate } = page(t);
  map.choose('3d');
  const opening = await gate('3d');
  modes.accept('explore'); await settle();
  opening.fail(new Error('지도 자료를 읽지 못했습니다.')); await settle();
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  assert.deepEqual([boot.onScreen, modes.battle, calls.includes('주소')], [true, false, false], '늦게 열린 지도가 둘러보기를 시작하지 않는다');
  modes.accept('battle'); await settle();
  depart(); await settle();
  assert.deepEqual([raised, modes.battle], [[operation], true]);
});

for (const [size, apart] of [['휴대폰 크기', true], ['데스크톱 크기', false]]) test(`전투로 바뀌는 도중에 누른 지도 단추는 듣지 않고 하던 투입을 마친다 (${size})`, async t => {
  for (const presses of [['2d'], ['2d', '3d'], ['3d']]) {
    const { map, modes, host, raise, depart, gate } = page(t, { apart, slow: true });
    map.choose('3d');
    (await gate('3d')).open(); await settle();
    host.dataset.mode = '3d';
    modes.accept('battle'); await settle();
    depart(); await settle();
    assert.equal(modes.switching, true);
    for (const press of presses) modes.look(press);
    raise(); await settle();
    assert.deepEqual([presses, modes.battle, map.mode, map.loading], [presses, true, '3d', null]);
  }
});

for (const [size, apart] of [['휴대폰 크기', true], ['데스크톱 크기', false]]) test(`첫 화면이 없는 전투에서는 탐색으로 나가지 않고, 탐색 주소로 뒤로 가면 첫 화면을 새로 연다 (${size})`, async t => {
  const { calls, map, modes, gate } = page(t, { apart, battle: true }), back = [];
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  await modes.leave('explore', { failed: () => back.push('판') });
  for (const next of ['explore', 'battle']) await modes.accept(next);
  assert.deepEqual([modes.battle, modes.switching, back], [true, false, ['판']]);
  assert.ok(!calls.includes('작전 창') && !calls.includes('탐색') && !calls.includes('새로 엶'));
  modes.visits.visit(new URLSearchParams('city=seoul&view=3d')); await settle();
  assert.equal(modes.battle, false);
  assert.ok(calls.includes('새로 엶') && !calls.includes('탐색'), '탐색을 켜지 않는다');
});

for (const [size, apart] of [['휴대폰 크기', true], ['데스크톱 크기', false]]) test(`전투로 가는 중에 투입을 다시 누르면 하던 투입을 마친다 (${size})`, async t => {
  const { calls, map, modes, host, raise, raised, depart, gate } = page(t, { apart, slow: true });
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  host.dataset.mode = '3d';
  modes.accept('battle'); await settle();
  depart(); await settle();
  modes.look('2d');
  modes.accept('battle');
  raise(); await settle();
  assert.deepEqual([modes.battle, map.mode, raised.length, calls.filter(call => call === '작전 창').length], [true, '3d', 1, 1]);
});

test('탐색에서 2D 지도를 여는 중에 전투 주소로 가면 전투를 켜지 않고 첫 화면을 연다', async t => {
  const { calls, map, modes, raised, gate } = page(t, { apart: false, home: false });
  map.choose('2d');
  await gate('2d');
  modes.visits.visit(new URLSearchParams('view=3d&battle=1')); await settle();
  assert.deepEqual([raised, modes.battle, calls.includes('새로 엶'), calls.includes('전투')], [[], false, true, false]);
});

test('전투 주소를 여는 중에 고른 메인화면으로 나가기도 다 열린 뒤 따른다', async t => {
  const { calls, map, modes, gate } = page(t, { apart: false, battle: true });
  map.choose('3d');
  const opening = await gate('3d');
  modes.leave('home'); await settle();
  assert.deepEqual([modes.battle, calls.includes('새로 엶')], [true, false]);
  opening.open(); await settle();
  assert.deepEqual([modes.battle, calls.includes('새로 엶')], [false, true]);
});

test('여는 중인 지도를 다시 고르면 새로 열지 않고 그 지도를 함께 기다린다', async t => {
  const { calls, map, gate } = page(t);
  map.choose('3d');
  const opening = await gate('3d');
  let ready = false;
  const again = map.choose('3d').then(() => { ready = true; });
  await settle();
  assert.equal(ready, false);
  opening.open(); await again;
  assert.equal(map.renderer.name, '3d');
  assert.equal(calls.filter(call => call === '3d 여는 중').length, 1);
});

test('구를 옮기면 그 자리의 조각이 설 때까지 덮고, 그 사이 다른 구나 2D를 고르면 앞의 기다림을 그만둔다', async t => {
  const { map, waiting, gate, calls } = page(t, { still: true }), moved = [];
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  waiting.pop().done(); await settle();
  assert.equal(map.loading, null);
  map.renderer.moveTo = (places, at) => moved.push(at);
  const there = { manifest: { id: 'mapo' }, places: { landmarks: [] } };
  map.moveTo(there, [10, 20]); await settle();
  assert.equal(calls.at(-1), '자료 mapo', '옮긴 구역의 2D 자료를 옮기는 막 안에서 받기 시작한다');
  assert.equal(map.loading, '3d');
  map.moveTo(there, [30, 40]); await settle();
  assert.deepEqual([moved, waiting.map(({ signal }) => signal.aborted)], [[[10, 20], [30, 40]], [true, false]]);
  waiting[0].done(); await settle();
  assert.equal(map.loading, '3d', '그만둔 앞의 기다림이 뒤의 막을 걷지 않는다');
  waiting[1].done(); await settle();
  assert.equal(map.loading, null);
  map.moveTo(there, [50, 60]); await settle();
  map.choose('2d'); await settle();
  assert.equal(waiting[2].signal.aborted, true);
  waiting[2].done();
  (await gate('2d')).open(); await settle();
  assert.deepEqual([map.mode, map.loading], ['2d', null]);
});

test('3D 지도를 여는 중에 투입하면 탐색에서만 볼 조각을 기다리지 않고 전투를 세운다', async t => {
  for (const late of [false, true]) {
    const { map, modes, waiting, covers, raised, depart, gate } = page(t, { still: true });
    map.choose('3d');
    const opening = await gate('3d');
    if (late) { opening.open(); await settle(); assert.equal(waiting.length, 1); }
    modes.accept('battle'); await settle();
    depart(); await settle();
    if (!late) { opening.open(); await settle(); }
    assert.deepEqual([late, raised, modes.battle, covers.now], [late, [operation], true, 0]);
    assert.deepEqual(waiting.map(({ signal }) => signal.aborted), late ? [true] : []);
  }
});

test('여는 중에 고른 투입이 실패하면 건너뛴 조각을 막 뒤에서 마저 세운다', async t => {
  t.mock.method(console, 'error', none);
  const { map, modes, waiting, covers, raise, depart, gate } = page(t, { still: true, slow: true });
  map.choose('3d');
  const opening = await gate('3d');
  modes.accept('battle'); await settle();
  depart(); await settle();
  opening.open(); await settle();
  raise(new Error('전투를 만들지 못했습니다.')); await settle();
  assert.deepEqual([waiting.length, covers.now, modes.battle], [1, 1, false]);
  waiting[0].done(); await settle();
  assert.equal(covers.now, 0);
});

test('구를 옮기는 중에 투입하면 그 자리의 조각을 기다리지 않고 전투로 간다', async t => {
  const { map, modes, waiting, raised, depart, gate } = page(t, { still: true });
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  waiting.pop().done(); await settle();
  map.renderer.moveTo = none;
  map.moveTo({ manifest: { id: 'mapo' }, places: { landmarks: [] } }, [10, 20]);
  modes.accept('battle'); await settle();
  depart(); await settle();
  assert.deepEqual([raised.length, waiting.pop().signal.aborted], [1, true]);
});

test('2D에서 돌아와 조각을 기다리는 사이 다른 구를 고르면 두 기다림이 새 구에서 함께 끝난다', async () => {
  const { standTurn } = await import('./mapped/opening/stand-turn.js'), life = new AbortController(), waits = [], ended = [];
  let loading = null;
  const turn = standTurn({ at: () => ({ renderer: {}, controller: life }), loading: () => loading, load: mode => { loading = mode; }, ended: () => ended.push(turn.moving),
    whole: (_, signal) => new Promise(done => waits.push({ signal, done })) });
  const back = turn.wait(), move = turn.move();
  assert.deepEqual([waits.map(({ signal }) => signal.aborted), turn.moving], [[true, false], false]);
  waits[0].done(); await settle();
  assert.equal(loading, '3d');
  waits[1].done();
  assert.equal(await back, true); await move;
  assert.deepEqual([loading, ended], [null, [false]]);
  // 다 열린 지도에서 옮기는 동안은 코스가 다음 장소를 받는다. 지도를 새로 열면 기다리던 쪽은 모두 그만둔다.
  const first = turn.move(), second = turn.move();
  assert.equal(turn.moving, true);
  turn.stop();
  waits[2].done(); waits[3].done();
  await Promise.all([first, second]);
  assert.deepEqual([turn.moving, ended.length], [false, 1]);
});
