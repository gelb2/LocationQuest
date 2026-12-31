// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { nextSpawnSlot, waveQueue } from './battle/course-waves.js';
import { roadSpawns } from './battle/road-spawn.js';
import { packNetwork } from './battle/road-net.js';

const group = (...reasons) => reasons.map(reason => ({ checked: true, reason }));
const queueOf = slots => waveQueue(() => [slots.map((_, i) => i), ['second']]);

for (const reason of ['model', 'pool']) {
  test(reason + ' 대기 6초 뒤에도 다음 무리로 건너뛰지 않고 원래 순번으로 보낸다', () => {
    const slots = group(reason, undefined);
    const queue = queueOf(slots), seen = [];
    const send = (unit, _, i, n, wave, pack) => {
      if (slots[i].reason) return false;
      seen.push([unit, i, n, wave, pack]);
      return true;
    };
    queue.step(0, 0, send, slots);
    queue.step(6, 1, send, slots);
    assert.equal(queue.group, 0);
    assert.deepEqual(seen, [[1, 1, 2, 1, 1]]);
    slots[0].reason = undefined;
    queue.step(30, 1, send, slots);
    assert.deepEqual(seen[1], [0, 0, 2, 1, 1]);
    assert.equal(queue.group, 1);
    assert.equal(queue.step(49.99, 2, send), false);
    assert.equal(queue.step(50, 2, () => true), true);
  });
}

test('후보 없음과 시야·조각 조건은 6초에 제외하고, 대기 중인 사본 슬롯은 유지한다', () => {
  const slots = group('candidate', 'outside', 'tile', 'pool');
  const queue = queueOf(slots), calls = [];
  const send = (_, __, i) => { calls.push(i); return !slots[i].reason; };
  for (const now of [0, 5.99]) queue.step(now, 0, send, slots);
  assert.equal(slots.filter(s => s.done).length, 0);
  queue.step(6, 0, send, slots);
  assert.equal(queue.group, 0);
  assert.equal(slots.filter(s => s.done).length, 3);
  assert.deepEqual(queue.stats.excluded, { candidate: 1, outside: 1, tile: 1 });
  slots[3].reason = undefined;
  calls.length = 0;
  queue.step(12, 0, send, slots);
  assert.deepEqual(calls, [3]);
  assert.equal(queue.stats.planned, 4);
  assert.equal(queue.stats.spawned, 1);
  assert.equal(queue.stats.pending, 0);
});

test('자리 탐색 사이 사본 대기 시간은 제외하고 탐색한 시간만 합한다', () => {
  const slots = group('outside'), queue = queueOf(slots);
  queue.step(0, 0, () => false, slots);
  slots[0].reason = 'pool';
  queue.step(2, 0, () => false, slots);
  queue.step(12, 0, () => false, slots);
  assert.equal(queue.group, 0);
  slots[0].reason = 'candidate';
  queue.step(15, 0, () => false, slots);
  queue.step(18.99, 0, () => false, slots);
  assert.equal(queue.group, 0);
  queue.step(19, 0, () => false, slots);
  assert.equal(queue.group, 1);
  assert.equal(queue.stats.excluded.candidate, 1);
});

test('아직 자리를 못 살핀 슬롯에 실패를 붙이지 않고 준비 뒤의 24기 상한을 지킨다', () => {
  const slots = group(undefined, undefined), queue = queueOf(slots), seen = [];
  slots[0].checked = false;
  const send = i => seen.push(i);
  queue.step(0, 0, send, slots);
  queue.step(6, 0, send, slots);
  assert.deepEqual(seen, [1]);
  slots[0].checked = true;
  assert.equal(queue.step(8, 24, send, slots), false);
  queue.step(9, 23, send, slots);
  assert.deepEqual(seen, [1, 0]);
  assert.equal(queue.stats.pending, 0);
});

test('예약이 매번 무효화되어도 끝 순번까지 살피고, 대기 해제된 순번을 다시 살핀다', () => {
  const slots = Array.from({ length: 12 }, (_, spec) => ({ spec }));
  const pack = { slots, cursor: 0 };
  for (const slot of slots) assert.equal(nextSpawnSlot(pack), slot);
  slots.forEach(s => { s.checked = true; });
  slots[0].done = true;
  slots[0].checked = false;
  slots[1].reason = 'model';
  slots[2].reason = 'pool';
  assert.equal(nextSpawnSlot(pack, () => 'pool'), undefined);
  assert.equal(nextSpawnSlot(pack, () => undefined), slots[2]);
  slots[1].checked = false;
  assert.equal(nextSpawnSlot(pack, () => 'pool'), slots[1]);
});

// 장면과 모형만 대신한다. 예약과 재검사, 무리 교체는 실제 도로 모듈로 확인한다.
const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, camera = {}, tankRoot = {position: {x: 0, y: 0, z: 0}};
  export const foeOf = () => undefined, seesFoe = e => field.sees(e);
  export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } }, enemies = [], crushedWrecks = [], enemyGroup = {};
  export const fleet = Object.fromEntries(['heavy','light','air','jet'].map(id => [id,[{id,country:id}]]));
  export function addEnemyInstance({kind, spec, x, y, z}) {
    const e = {kind, spec, alive: true, maxHp: 1, root: {position: {x, y, z}}};
    enemies.push(e);
    return e;
  }
  export function planFighterJetSortie() { throw Error('첫 무리에 없는 기종'); }
  export const spawnFighterJetSortie = planFighterJetSortie, spawnSprite = () => {};
`);
const { field, enemies, camera } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    if (/\/battle\/roads(\.js|\/)/.test(context.parentURL) && (id.includes('game-mode/src/') || id.endsWith('/scene.js')))
      return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireRoads } = await import('./battle/roads.js').finally(() => hook.deregister());

function prepare(t, availability) {
  globalThis.document = { body: { hasAttribute: () => false } };
  t.after(() => { delete globalThis.document; enemies.length = 0; });
  Object.assign(camera, new THREE.PerspectiveCamera(55, 1, .5, 50));
  Object.assign(field, {
    seed: 2, clock: 0, stats: { noSpawn: 0 }, tour: { fight: true }, unitAvailability: availability,
    tiles: new Map([[0, { id: 0, houses: [], offset: [0, 0], data: { mobility: { roads: [], bridges: [] }, surface: { water: [] } } }]]),
    travelYaw: () => 0, driven: () => false, ready2: () => true, deckAt: () => undefined,
    height: () => 0, land: () => 0, water: () => 0, cellOf: () => [], near: () => [], onSpawn: () => {},
  });
  const nodes = [[0, 0], [0, 200], [0, -200], [200, 0], [-200, 0]];
  const links = [0, 1, 200, 0, 2, 200, 0, 3, 200, 0, 4, 200];
  const road = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  wireRoads({ frame: { half: 480 } }, {
    postMessage({ id }) { if (id) this.onmessage({ data: { id, out: { heavy: road, light: road } } }); },
  });
  field.refreshRoads();
  for (const _ of field.waves.upcoming()) field.prepareSpawns();
  return field.stats;
}

for (const reason of ['model', 'pool']) {
  test('도로 모듈에서 ' + reason + ' 대기가 풀리면 빠진 순번만 다시 준비한다', t => {
    let wait = reason;
    const stats = prepare(t, spec => spec.id === 'heavy' ? wait : undefined);
    field.advanceWave(true);
    field.clock = 7;
    field.advanceWave(true);
    assert.deepEqual(enemies.map(e => e.kind), ['light', 'air']);
    assert.equal(stats.spawnReservationFailures[reason], 3);
    assert.equal(stats.spawnRecheckFailures[reason], 0);
    assert.equal(stats.spawnSlots.pending, 3);
    wait = undefined;
    if (reason === 'model') field.unitPrepared('heavy');
    for (let i = 0; i < 3; i++) {
      field.clock++;
      field.prepareSpawns();
      field.advanceWave(true);
      assert.equal(stats.spawnSlots.spawned, 3 + i);
    }
    assert.equal(stats.spawnSlots.pending, 0);
    assert.equal(field.waves.group, 1);
    assert.deepEqual(enemies.map(e => e.kind), ['light', 'air', 'heavy', 'heavy', 'heavy']);
  });
}

test('예약 뒤 조각이 사라졌을 때 재검사·재예약 실패와 6초 경과로 빠진 수를 구분한다', t => {
  const stats = prepare(t);
  field.ready2 = () => false;
  field.advanceWave(true);
  assert.equal(stats.spawnReservationFailures.tile, 0);
  assert.equal(stats.spawnRecheckFailures.tile, 4);
  assert.equal(stats.spawnSlots.excluded.tile, 0);
  field.clock = 6;
  for (let i = 0; i < 4; i++) field.prepareSpawns();
  field.advanceWave(true);
  assert.equal(stats.spawnReservationFailures.tile, 4);
  assert.equal(stats.spawnRecheckFailures.tile, 4);
  assert.equal(stats.spawnFailures.tile, 8);
  assert.equal(stats.spawnSlots.excluded.tile, 4);
  assert.equal(stats.spawnSlots.pending, 0);
  assert.equal(field.waves.group, 1);
  assert.deepEqual(enemies.map(e => e.kind), ['air']);
});

test('둘레의 길을 여러 틱에 나눠 모아도 한 번에 모은 것과 같은 자료를 보낸다', t => {
  const sent = [];
  let parts = {};
  prepare(t);
  const ring = [[0, 0], [4, 0], [4, 4], [0, 0]], tile = (id, x) => ({ id, offset: [x, 0], houses: [{ x: x + 2, z: 2, state: 'intact', ring }], decks: [],
    data: { mobility: { roads: [{ role: 'carriageway', widthM: 12, ring, centerlines: [[[0, 0], [30, 0]]] }], bridges: [{ point: [1, 1], ring, widthM: 8 }] }, surface: { water: [{ role: 'surface', ring }] } } });
  field.tiles = new Map([['a', tile('a', 0)], ['b', tile('b', 40)]]);
  wireRoads({ frame: { half: 480 } }, { postMessage({ id, part }) {
    for (const name in part) (parts[name] ??= []).push(...structuredClone(part[name]));
    if (!id) return;
    sent.push(parts); parts = {};
    this.onmessage({ data: { id, out: {} } });
  } });
  field.refreshRoads();
  assert.equal(sent.length, 1);
  assert.equal(field.gatheringRoads(), false);
  field.closeRoads();
  let ticks = 0;
  do { field.refreshRoads(1); ticks++; } while (field.gatheringRoads());
  assert.ok(ticks > 4);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1], sent[0]);
  assert.equal(sent[0].roads.length, 2);
});
