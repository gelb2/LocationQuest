// 정본: [무장고 저장](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import test from 'node:test';
import { createArmoryStorage, DB_NAME, DB_VERSION, MIRROR_KEY, STORE_NAME } from './battle/armory-storage.js';
import { createArmoryState, FLUSH_DEBOUNCE_MS, normalizeArmory } from './battle/armory-state.js';
import { WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';

const later = run => queueMicrotask(run);
/** open·put·get 만 있는 IndexedDB 흉내. 트랜잭션은 `release` 를 부를 때까지 끝나지 않게 할 수 있다. */
function fakeDb({ hold = false, failing = 0, blocked = false } = {}) {
  const data = new Map(), log = { opens: 0, puts: [], transactions: 0, active: 0, most: 0 }, waiting = [];
  const stores = new Set();
  const db = {
    objectStoreNames: { contains: name => stores.has(name) },
    createObjectStore: name => stores.add(name),
    close() {},
    transaction() {
      log.transactions++; log.most = Math.max(log.most, ++log.active);
      const tx = {};
      let effect = () => {};
      tx.objectStore = () => ({
        get: key => { const request = {}; effect = () => { request.result = structuredClone(data.get(key)); }; return request; },
        put: (value, key) => { const copy = structuredClone(value); log.puts.push(copy); effect = () => data.set(key, copy); return {}; },
      });
      const finish = () => {
        log.active--;
        if (failing > 0 && log.puts.length) { failing--; tx.error = new Error('quota'); tx.onabort(); return; }
        effect(); tx.oncomplete();
      };
      later(() => hold ? waiting.push(finish) : finish());
      return tx;
    },
  };
  return {
    data, log, waiting,
    open(name, version) {
      assert.deepEqual([name, version], [DB_NAME, DB_VERSION]);
      log.opens++;
      const request = { result: db };
      later(() => {
        if (blocked) return request.onblocked();
        request.onupgradeneeded();
        assert.ok(stores.has(STORE_NAME));
        request.onsuccess();
      });
      return request;
    },
  };
}
function fakeLocal(start = {}) {
  const map = new Map(Object.entries(start));
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) };
}
const settle = () => new Promise(resolve => setImmediate(resolve));
const make = (idb, local = fakeLocal()) => createArmoryState({ storage: createArmoryStorage({ idb, local }), legacy: () => undefined });

test('처음 상태는 기본 7종과 기본 자리, 신규 5종 0문, 잔해 0', async () => {
  const state = make(fakeDb());
  const record = await state.load();
  assert.deepEqual(record.owned, { main: 1, pod: 1, hmg: 1, agl: 1, cram: 1, kashtan: 1, flamer: 1, losat: 0, mlrs: 0, autocannon30: 0, mortar120: 0, flak20: 0 });
  assert.deepEqual(record.loadout, { turret_front: 'hmg', turret_left: 'agl', turret_rear: 'cram', hull_left: 'flamer', hull_right: 'kashtan' });
  assert.deepEqual([record.version, record.scrap, record.roe.agl, record.roe.hmg, state.dirty], [1, 0, 'ground', 'both', false]);
});

test('dirty 가 없으면 네 시점에서 아무것도 열지 않는다', async () => {
  const idb = fakeDb(), state = make(idb);
  await state.load();
  const before = idb.log.transactions;
  for (let i = 0; i < 8; i++) await state.flush();
  assert.equal(idb.log.transactions, before);
});

test('격파 200번이 연달아 들어와도 디바운스 안에서 put 은 1번이다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const idb = fakeDb(), state = make(idb);
  await state.load();
  const record = state.record;
  for (let i = 0; i < 200; i++) { state.addScrap(3); t.mock.timers.tick(100); }
  assert.equal(idb.log.puts.length, 0);
  assert.equal(state.record, record, '저장용 객체를 새로 만들지 않는다');
  t.mock.timers.tick(FLUSH_DEBOUNCE_MS - 20000);
  await settle();
  assert.equal(idb.log.puts.length, 1);
  assert.equal(idb.log.puts[0].scrap, 600);
  t.mock.timers.tick(FLUSH_DEBOUNCE_MS * 3);
  await settle();
  assert.equal(idb.log.puts.length, 1);
  assert.ok(FLUSH_DEBOUNCE_MS >= 20000 && FLUSH_DEBOUNCE_MS <= 30000);
});

test('멈춤·무장고, 루프 리셋, 화면 숨김, pagehide 때마다 정확히 1번 적는다', async () => {
  const idb = fakeDb(), state = make(idb), page = new EventTarget(), doc = Object.assign(new EventTarget(), { hidden: false });
  await state.load();
  state.watch(page, doc);
  const points = [() => state.flush(), () => state.flush(), () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); }, () => page.dispatchEvent(new Event('pagehide'))];
  for (const [i, point] of points.entries()) {
    state.addScrap(1); point(); await settle(); point(); await settle();
    assert.equal(idb.log.puts.length, i + 1);
  }
  doc.hidden = false; state.addScrap(1); doc.dispatchEvent(new Event('visibilitychange')); await settle();
  assert.equal(idb.log.puts.length, 4, '화면이 다시 보일 때는 적지 않는다');
  await state.flush();
});

test('적는 중에 바뀐 값은 그 뒤에 한 번 더 적고 트랜잭션은 겹치지 않는다', async () => {
  const idb = fakeDb({ hold: true }), state = make(idb);
  const release = async () => { await settle(); idb.waiting.splice(0).forEach(finish => finish()); await settle(); };
  const loaded = state.load();
  await release(); await loaded;
  const commit = idb.log.transactions;
  state.addScrap(5);
  const first = state.flush();
  await settle();
  for (let i = 0; i < 10; i++) state.addScrap(1);
  state.equip('hull_right', 'hmg');
  assert.equal(state.flush(), first);
  await release(); await release(); await first;
  assert.equal(idb.log.puts.length, 2);
  assert.equal(idb.log.most, 1);
  assert.equal(idb.log.transactions - commit, 2);
  const saved = idb.data.get('armory');
  assert.deepEqual([saved.scrap, saved.loadout.hull_right, saved.loadout.turret_front, state.dirty], [15, 'hmg', null, false]);
});

test('실패하면 dirty 를 남겨 다음 시점에 다시 적는다', async () => {
  const idb = fakeDb({ failing: 1 }), state = make(idb);
  await state.load();
  state.addScrap(7);
  await state.flush();
  assert.equal(state.dirty, true);
  await state.flush();
  assert.deepEqual([state.dirty, idb.data.get('armory').scrap], [false, 7]);
});

test('다시 열면 잔해·장착·교전 규칙이 한 레코드에서 돌아온다', async () => {
  const idb = fakeDb(), local = fakeLocal(), state = make(idb, local);
  await state.load();
  state.addScrap(12); state.unequip('turret_front'); state.setRoe('cram', 'air');
  await state.flush();
  const record = await make(idb, local).load();
  assert.deepEqual([record.scrap, record.loadout.turret_front, record.roe.cram], [12, null, 'air']);
});

test('IndexedDB 가 없거나 막히면 localStorage, 둘 다 없으면 메모리를 쓴다', async () => {
  for (const idb of [null, fakeDb({ blocked: true })]) {
    const local = fakeLocal(), state = make(idb, local);
    await state.load();
    state.addScrap(2); await state.flush();
    assert.deepEqual([state.dirty, JSON.parse(local.getItem(MIRROR_KEY)).scrap], [false, 2]);
    assert.equal((await make(idb, local).load()).scrap, 2);
  }
  const memory = createArmoryState({ storage: createArmoryStorage({ idb: null, local: null }), legacy: () => undefined });
  await memory.load();
  memory.addScrap(2); await memory.flush();
  assert.deepEqual([memory.dirty, memory.record.scrap], [false, 2]);
});

test('저장이 끝나기 전에 닫혀 사본이 새 판이면 사본을 쓴다', async () => {
  const idb = fakeDb();
  idb.data.set('armory', { revision: 3, scrap: 1 });
  const local = fakeLocal({ [MIRROR_KEY]: JSON.stringify({ revision: 4, scrap: 9 }) });
  assert.equal((await make(idb, local).load()).scrap, 9);
  assert.equal((await make(idb, fakeLocal({ [MIRROR_KEY]: '{깨짐' })).load()).scrap, 1);
});

test('값이 늘거나 줄어도 거부하지 않고 기본값으로 채우며 모르는 값은 남긴다', () => {
  const record = normalizeArmory({ version: 3, later: { a: 1 }, scrap: -4, owned: { hmg: 2, losat: 1 }, loadout: { turret_front: 'losat', turret_left: 'hmg', turret_rear: 'hmg', hull_left: 'hmg', deck: 'x' }, roe: { agl: 'air', losat: 'ground', hmg: 'sideways' } });
  assert.deepEqual([record.version, record.later, record.scrap, record.owned.hmg, record.owned.losat, record.owned.flamer], [3, { a: 1 }, 0, 2, 1, 1]);
  assert.deepEqual(record.loadout, { turret_front: 'losat', turret_left: 'hmg', turret_rear: 'hmg', hull_left: null, deck: 'x', hull_right: 'kashtan' });
  assert.deepEqual([record.roe.agl, record.roe.losat, record.roe.hmg], ['air', 'ground', 'both']);
  for (const broken of [null, 3, 'x', []]) assert.equal(normalizeArmory(broken).owned.main, 1);
});

test('예전 localStorage 교전 규칙은 저장이 없을 때 한 번 옮긴다', async () => {
  const idb = fakeDb(), local = fakeLocal();
  const first = createArmoryState({ storage: createArmoryStorage({ idb, local }), legacy: () => ({ hmg: 'air' }) });
  assert.equal((await first.load()).roe.hmg, 'air');
  await first.flush();
  const again = createArmoryState({ storage: createArmoryStorage({ idb, local }), legacy: () => ({ hmg: 'ground' }) });
  assert.equal((await again.load()).roe.hmg, 'air');
});

test('끼우고 빼기는 보유 수를 넘지 않는다', async () => {
  const state = make(fakeDb());
  await state.load();
  assert.equal(state.equip('hull_right', 'cram'), true);
  assert.deepEqual([state.record.loadout.turret_rear, state.record.loadout.hull_right], [null, 'cram']);
  assert.equal(state.equip('hull_right', 'main'), false);
  assert.equal(state.equip('hull_engine', 'cram'), false);
  assert.equal(state.equip('nowhere', 'cram'), false);
  assert.equal(state.unequip('turret_rear'), false);
  await state.flush();
});

test('없어진 엔진갑판 자리에 적힌 부포는 거부 없이 그 자리만 읽지 않고 산 수는 남는다', async () => {
  const idb = fakeDb();
  idb.data.set('armory', { version: 1, revision: 1, scrap: 7, owned: { hmg: 6, losat: 1 }, loadout: { turret_front: 'hmg', hull_engine: 'losat' }, roe: {} });
  const state = make(idb), record = await state.load();
  assert.deepEqual([record.version, record.scrap, record.owned.hmg, record.owned.losat, record.loadout.turret_front], [1, 7, 6, 1, 'hmg']);
  assert.equal(state.equip('turret_left', 'losat'), true);
  assert.equal(state.record.loadout.turret_left, 'losat');
  assert.equal(state.unequip('hull_engine'), false);
});

test('바꾼 교전 규칙과 장착은 앱이 그 자리에서 죽어도 남는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), state = make(idb, local);
  await state.load();
  state.setRoe('hmg', 'air');
  await state.flush();
  state.setRoe('hmg', 'ground'); state.setRoe('cram', 'air'); state.unequip('hull_left');
  await settle();
  const record = await make(idb, local).load();
  assert.deepEqual([record.roe.hmg, record.roe.cram, record.loadout.hull_left], ['ground', 'air', null]);
  await state.flush();
});

test('저장소가 답하지 않아도 그 뒤에 바꾼 값이 남고, 답을 기다리느라 멈추지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const idb = fakeDb({ hold: true }), local = fakeLocal(), state = make(idb, local);
  const loaded = state.load();
  await settle(); idb.waiting.splice(0).forEach(finish => finish()); await loaded;
  state.setRoe('hmg', 'air');
  const first = state.flush();
  await settle();
  state.setRoe('cram', 'ground'); state.flush();
  await settle();
  const saved = JSON.parse(local.getItem(MIRROR_KEY));
  assert.deepEqual([saved.roe.hmg, saved.roe.cram], ['air', 'ground']);
  for (let i = 0; i < 6; i++) { t.mock.timers.tick(5000); await settle(); }
  await first;
  const again = make(idb, local), open = again.load();
  for (let i = 0; i < 3; i++) { t.mock.timers.tick(5000); await settle(); }
  assert.equal((await open).roe.cram, 'ground');
});

test('늦게 끝난 옛 저장이 새 값을 덮지 않는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), state = make(idb, local);
  await state.load();
  state.setRoe('hmg', 'air'); await state.flush();
  state.setRoe('hmg', 'ground'); await state.flush();
  assert.equal(idb.data.get('armory').revision, JSON.parse(local.getItem(MIRROR_KEY)).revision);
  assert.equal((await make(idb, local).load()).roe.hmg, 'ground');
});

test('탭이 둘이어도 뒤에 적은 쪽이 앞의 선택과 구매를 지우지 않는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), a = make(idb, local);
  await a.load();
  a.setRoe('hmg', 'air'); a.addScrap(100000); await a.flush();
  const b = make(idb, local);
  await b.load();
  a.setRoe('cram', 'air'); a.unequip('hull_left'); assert.equal(a.buy('hmg'), true);
  a.addScrap(30); await a.flush();
  const spent = a.record.scrap;
  b.addScrap(100); await b.flush();
  let record = await make(idb, local).load();
  assert.deepEqual([record.roe.cram, record.loadout.hull_left, record.owned.hmg, record.scrap], ['air', null, 2, spent + 100]);
  // 이번에는 A가 뒤에 적는다. 적기를 되풀이해도 잔해를 두 번 더하지 않는다.
  b.setRoe('main', 'ground'); b.addScrap(7);
  a.addScrap(1); await a.flush(); await b.flush(); a.setRoe('agl', 'air'); await a.flush(); await b.flush();
  record = await make(idb, local).load();
  assert.deepEqual([record.roe.main, record.roe.agl, record.roe.cram, record.scrap], ['ground', 'air', 'air', spent + 108]);
});

test('다른 탭이 여러 번 적은 뒤에 고른 값도 앱이 그 자리에서 죽어도 남는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), a = make(idb, local);
  await a.load();
  a.setRoe('hmg', 'air'); await a.flush();
  const b = make(idb, local);
  await b.load();
  for (const mode of ['air', 'ground', 'both', 'air']) { a.setRoe('cram', mode); await a.flush(); }
  b.setRoe('pod', 'ground');
  const { roe } = await make(idb, local).load();
  assert.deepEqual([roe.pod, roe.cram, roe.hmg], ['ground', 'air', 'air']);
  await b.flush();
});

test('다른 탭에서 쓴 잔해로 다시 사지 않는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), a = make(idb, local), price = WEAPON_CATALOG.hmg.cost;
  await a.load();
  a.addScrap(price); await a.flush();
  const b = make(idb, local);
  await b.load();
  assert.equal(a.buy('hmg'), true);
  assert.equal(b.buy('hmg'), false);
  assert.deepEqual([b.record.owned.hmg, b.record.scrap], [2, 0]);
  await a.flush();
});

test('읽기가 끝나기 전에 고르면 처음 값이 사본을 덮지 않고, 읽은 기록에 얹어 적는다', async () => {
  const idb = fakeDb(), local = fakeLocal(), a = make(idb, local);
  await a.load();
  a.setRoe('hmg', 'air'); a.addScrap(500); await a.flush();
  const b = make(idb, local), loaded = b.load();
  b.setRoe('pod', 'ground'); b.setRoe('hmg', 'both'); b.addScrap(3); b.flush();
  const kept = JSON.parse(local.getItem(MIRROR_KEY));
  assert.deepEqual([kept.roe.hmg, kept.roe.pod, kept.scrap], ['air', 'both', 500]);
  await loaded;
  const copied = JSON.parse(local.getItem(MIRROR_KEY));
  assert.deepEqual([copied.roe.hmg, copied.roe.pod, copied.scrap], ['both', 'ground', 503]);
  await b.flush();
  assert.equal((await make(idb, local).load()).scrap, 503);
});

test('모든 무기의 규칙을 한꺼번에 바꾸면 사본을 한 번 적는다', async () => {
  const local = fakeLocal(), state = make(fakeDb(), local);
  await state.load();
  const { revision } = state.record;
  state.setRoes({ main: 'air', pod: 'air', hmg: 'air', later: 'air' });
  assert.equal(JSON.parse(local.getItem(MIRROR_KEY)).revision, revision + 1);
  assert.equal(state.record.roe.later, undefined);
  await state.flush();
});
