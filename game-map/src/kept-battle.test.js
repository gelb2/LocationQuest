import assert from 'node:assert/strict';
import test from 'node:test';
import { keepPlace } from './battle/on-page/keeper.js';
import { battleToResume, dropBattle, keepBattle, returnBattle } from './battle/on-page/kept.js';
import { reloadInFront } from './mapped/open-failure.js';

const box = (store = new Map()) => ({ store, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) });
function page(address, { disk = box(), tab = box(), state = null } = {}) {
  const at = new URL(address, 'https://game.test');
  return { localStorage: disk, sessionStorage: tab, location: { pathname: at.pathname, search: at.search },
    history: { state, replaceState(next, _, url) { this.state = next; this.url = url; } } };
}
const battle = '/game-map/index.html?city=seoul&view=3d&battle=1', explore = '/game-map/index.html?city=seoul&view=3d';
const checkpoint = { clock: 14, region: 'jongno', there: [37.5, 127], start: { at: [10, 20], yaw: 1, wave: 3, navigation: { stops: [] } } };
const operation = { plan: 'middle', fresh: true };

test('갑자기 닫힌 전투는 첫 화면이 주소를 받아 그 페이지에서 자리와 작전을 채운다', () => {
  const left = page(battle);
  assert.equal(keepBattle(left, checkpoint, operation), true);
  const { localStorage: disk, sessionStorage: tab } = left, home = page('/', { disk, tab });
  assert.equal(battleToResume(home, 'seoul'), battle);
  assert.equal(home.history.state, null, '첫 화면에는 전투의 기록을 넣지 않는다');
  const next = page(battle, { disk, tab });
  assert.equal(returnBattle(next), true);
  assert.equal(next.history.url, battle);
  assert.deepEqual(next.history.state, { argosCheckpoint: checkpoint, argosOperation: { plan: 'middle', fresh: false } });
});

test('첫 화면과 탐색 주소에서는 전투를 채우지 않는다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  for (const address of ['/', explore]) {
    const next = page(address, { disk: left.localStorage, tab: left.sessionStorage });
    assert.equal(returnBattle(next), false, address);
    assert.equal(next.history.state, null);
  }
});

test('앱을 새로 켰거나 다른 탭이면 잇지 않고 그 기록도 지우지 않는다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  const other = page(battle, { disk: left.localStorage });
  assert.deepEqual([battleToResume(other, 'seoul'),returnBattle(other)], [undefined, false]);
  assert.ok(left.localStorage.getItem('lq:argos-return'));
});

test('전투에서 나왔거나 스스로 다른 화면으로 넘어갔으면 새 작전을 고르고 옛 자리를 섞지 않는다', () => {
  const out = page(battle);
  keepBattle(out, checkpoint, operation);
  dropBattle(out);
  assert.equal(battleToResume(out, 'seoul'),undefined);
  const moved = page(battle);
  keepBattle(moved, checkpoint, operation, true);
  assert.equal(battleToResume(moved, 'seoul'),undefined);
  assert.equal(moved.localStorage.store.size, 0);
  assert.equal(returnBattle(moved), false, '새로 고른 작전이 같은 주소로 다시 열려도 옛 자리로 가지 않는다');
});

test('한 도시의 전투는 다른 도시에서 잇지도 채우지도 지우지도 않는다', () => {
  const gwangju = '/game-map/index.html?city=gwangju&view=3d&battle=1';
  for (const [own, address, other, elsewhere] of [['seoul', battle, 'gwangju', gwangju], ['gwangju', gwangju, 'seoul', battle]]) {
    for (const moved of [false, true]) {
      const left = page(address), given = { disk: left.localStorage, tab: left.sessionStorage };
      keepBattle(left, checkpoint, operation, moved);
      const slot = own === 'seoul' ? 'lq:argos-return' : 'lq:argos-return:gwangju', before = left.localStorage.getItem(slot);
      assert.ok(before);
      assert.equal(battleToResume(page('/', given), other), undefined);
      assert.equal(returnBattle(page(elsewhere, given)), false);
      assert.equal(left.localStorage.getItem(slot), before);
      assert.equal(battleToResume(page('/', given), own), moved ? undefined : address);
    }
  }
});

test('처음부터 여는 주소와 이미 자리를 든 화면은 그대로 둔다', () => {
  const left = page(battle);
  keepBattle(left, checkpoint, operation);
  const own = page(battle, { disk: left.localStorage, tab: left.sessionStorage, state: { mapRecovery: {} } });
  assert.equal(returnBattle(own), false);
  assert.deepEqual(own.history.state, { mapRecovery: {} });
  const reset = page(battle + '&argos=reset');
  keepBattle(reset, checkpoint, operation);
  assert.equal(returnBattle(page(battle + '&argos=reset', { disk: reset.localStorage, tab: reset.sessionStorage })), false);
});

test('이어 열다 두 번 닫히면 새 작전을 고르게 하고, 전투가 선 뒤에는 다시 센다', () => {
  const left = page(battle), given = { disk: left.localStorage, tab: left.sessionStorage };
  keepBattle(left, checkpoint, operation);
  const open = () => { const address = battleToResume(page('/', given), 'seoul'); return Boolean(address) && returnBattle(page(address, given)); };
  assert.equal(open(), true);
  keepBattle(left, checkpoint, operation);
  assert.deepEqual([open(), open(), open()], [true, true, false]);
  assert.equal(left.localStorage.getItem('lq:argos-return'), null);
});

test('자리가 덜 적힌 전투는 남기지 않고, 저장을 막은 브라우저에서도 오류를 내지 않는다', () => {
  const left = page(battle);
  assert.equal(keepBattle(left, undefined, operation), false);
  assert.equal(keepBattle(left, { ...checkpoint, there: undefined }, operation), false);
  assert.equal(left.localStorage.store.size, 0);
  const closed = page(battle);
  Object.defineProperty(closed, 'localStorage', { get() { throw new Error('막힘'); } });
  assert.equal(keepBattle(closed, checkpoint, operation), false);
  assert.deepEqual([returnBattle(closed), battleToResume(closed, 'seoul')], [false, undefined]);
  left.localStorage.setItem('lq:argos-return', '{');
  assert.deepEqual([returnBattle(left), battleToResume(left, 'seoul')], [false, undefined]);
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

/** 무너진 건물이 있는 자리. 목록은 읽을 때만 만들므로 몇 번 읽었는지 센다. */
function razed(name, tiles, near = {}) {
  const read = { times: 0 };
  return { read, checkpoint: { ...checkpoint, start: { ...checkpoint.start, ruinsName: name, ruinsNear: { tiles: near, models: [] }, get ruins() { read.times++; return { name, tiles, models: ['a|1'] }; } } } };
}
const reopened = left => { const next = page(battle, { disk: left.localStorage, tab: left.sessionStorage }); assert.equal(returnBattle(next), true); return next.history.state.argosCheckpoint.start.ruins; };

test('무너진 건물의 목록은 앱을 내리거나 떠날 때만 적는다. 15초마다 적는 자리는 목록을 읽지 않고 앞서 적은 것을 그대로 둔다', t => {
  const left = page(battle), timers = [], heard = {}, given = {
    window: Object.assign(left, { addEventListener: (name, act) => { heard[name] = act; } }), history: left.history, setInterval: (act, ms) => timers.push([ms, act]),
    document: { hidden: false, addEventListener: (name, act) => { heard[name] = act; } },
  };
  for (const [name, value] of Object.entries(given)) { const own = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]); }
  let now = razed('첫', { a: ['1'] });
  keepPlace(() => now.checkpoint);
  const lists = () => JSON.parse(left.localStorage.getItem('lq:argos-ruins'))?.tiles;
  given.document.hidden = true; heard.visibilitychange();
  assert.deepEqual(lists(), { a: ['1'] });
  given.document.hidden = false; now = razed('첫', { a: ['1', '2'] });
  assert.equal(timers[0][0], 15000);
  timers[0][1]();
  assert.equal(now.read.times, 0, '15초마다 적을 때 목록을 만들었다');
  assert.deepEqual(lists(), { a: ['1'] });
  assert.equal(JSON.parse(left.localStorage.getItem('lq:argos-return')).checkpoint.start.ruins, undefined);
  heard.pagehide({ persisted: true });
  assert.deepEqual(lists(), { a: ['1', '2'] });
});

test('탭이 갑자기 죽어 목록이 옛것이면 그 목록으로 열고, 전차가 선 자리에서 무너진 건물을 더한다', () => {
  const left = page(battle);
  keepBattle(left, razed('첫', { a: ['1'], b: ['5'] }).checkpoint, operation);
  keepBattle(left, razed('첫', { a: ['1', '2'], b: ['5'], c: ['9'] }, { a: ['1', '2'] }).checkpoint, operation, false, false);
  assert.deepEqual(reopened(left), { name: '첫', tiles: { a: ['1', '2'], b: ['5'] }, models: ['a|1'] });
});

test('목록을 적은 뒤에 건물을 되돌렸으면 옛 목록을 쓰지 않고, 상한 목록은 없는 것으로 본다', () => {
  const left = page(battle);
  keepBattle(left, razed('첫', { a: ['1'] }).checkpoint, operation);
  keepBattle(left, razed('다음', {}, { a: ['3'] }).checkpoint, operation, false, false);
  assert.deepEqual(reopened(left), { name: '다음', tiles: { a: ['3'] }, models: [] });
  for (const broken of ['{', '4', 'null', '{"name":"다음","tiles":7,"models":3}']) { left.localStorage.setItem('lq:argos-ruins', broken); keepBattle(left, razed('다음', {}, {}).checkpoint, operation, false, false); assert.deepEqual(reopened(left), { name: '다음', tiles: {}, models: [] }, broken); }
  dropBattle(left);
  assert.equal(left.localStorage.getItem('lq:argos-ruins'), null);
});

test('목록을 적을 자리가 모자라도 전투의 자리는 남는다', () => {
  const left = page(battle), put = left.localStorage.setItem;
  left.localStorage.setItem = (key, value) => { if (key === 'lq:argos-ruins') throw new Error('가득 참'); put(key, value); };
  assert.equal(keepBattle(left, razed('첫', { a: ['1'] }).checkpoint, operation), true);
  assert.deepEqual(reopened(left), { name: '첫', tiles: {}, models: [] });
});

const gwangju = '/game-map/index.html?city=gwangju&view=3d&battle=1';
const cities = { seoul: battle, gwangju };
const slots = (disk, city) => [...disk.store].filter(([key]) => key.startsWith('lq:argos-') && key.endsWith(':gwangju') === (city === 'gwangju'));

test('한 탭에서 두 도시의 전투를 적어도 저마다 자기 자리와 무너진 건물로 잇는다', () => {
  const disk = box(), tab = box(), given = { disk, tab };
  for (const [city, address] of Object.entries(cities)) keepBattle(page(address, given), razed(city, { [city]: ['1'] }).checkpoint, undefined);
  for (const [city, address] of Object.entries(cities)) {
    assert.equal(battleToResume(page('/', given), city), address);
    const next = page(address, given);
    assert.equal(returnBattle(next), true);
    assert.deepEqual(next.history.state.argosCheckpoint.start.ruins, { name: city, tiles: { [city]: ['1'] }, models: ['a|1'] });
  }
});

test('한 도시에서 전투를 버리거나 두 번 닫혀도 다른 도시의 저장은 글자 하나 바뀌지 않는다', () => {
  for (const [city, other] of [['seoul', 'gwangju'], ['gwangju', 'seoul']]) {
    for (const end of ['drop', 'moved', 'tired']) {
      const disk = box(), tab = box(), given = { disk, tab };
      for (const [name, address] of Object.entries(cities)) keepBattle(page(address, given), razed(name, { a: ['1'] }).checkpoint, undefined);
      assert.equal(returnBattle(page(cities[other], given)), true);
      const before = slots(disk, other);
      assert.equal(before.length, 3);
      if (end === 'drop') dropBattle(page(cities[city], given));
      else if (end === 'moved') keepBattle(page(cities[city], given), checkpoint, undefined, true);
      else disk.setItem(city === 'seoul' ? 'lq:argos-return-tries' : 'lq:argos-return-tries:gwangju', '2');
      assert.equal(battleToResume(page('/', given), city), undefined);
      assert.deepEqual(slots(disk, city), [], end);
      assert.deepEqual(slots(disk, other), before, end);
    }
  }
});

test('작전이 없는 광주 전투도 화면을 떠날 때 자리를 화면 기록에 남긴다', t => {
  const left = page(gwangju), heard = {}, given = {
    window: Object.assign(left, { addEventListener: (name, act) => { heard[name] = act; } }), history: left.history, setInterval: () => 0,
    document: { hidden: false, addEventListener() {} },
  };
  for (const [name, value] of Object.entries(given)) { const own = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]); }
  keepPlace(() => checkpoint)();
  keepPlace(() => checkpoint);
  heard.pagehide({ persisted: false });
  assert.deepEqual(left.history.state, { argosCheckpoint: checkpoint });
});
