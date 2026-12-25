import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRails, checkReturn, railWays, walkerSpot, walkersAway } from './field-scenes.mjs';

const box = (x, z, w, d) => ({ x, z, w, d });
const gap = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2));
function world({ walls = [], people = [], high = 8 } = {}) {
  const halt = { ...box(0, 0, 8, 8), id: 'halt/0/0', over: true, state: 'intact', baseY: high };
  const spans = [0, 32].map(x => ({ ...box(x, 0, 32, 10), isDeck: true, state: 'intact', topAt: () => high }));
  const matrix = new Float32Array(people.flatMap(([x, z]) => [...Array(12).fill(0), x, 0, z, 1]));
  const mesh = { name: 'Walkers', visible: true, count: people.length, instanceMatrix: { array: matrix } };
  const tile = { id: 't', state: 'built', offset: [0, 0], halts: [halt], decks: [{ strip: { rail: 1 }, spans }], piers: [], group: { traverse: each => each(mesh) } };
  const all = [...walls.map(each => ({ ...each, state: 'intact' })), halt, ...spans];
  const field = { tiles: new Map([['t', tile]]), land: () => 0, water: () => 0, ready2: () => true, gap, near: (x, z, reach) => all.filter(b => gap(b, x, z) < reach) };
  globalThis.window = { __battle: { field, tankRoot: { position: { x: 0, y: 0, z: 0 } } } };
}
test('고가역 밑으로 곧게 지날 길과 선로를 따라 달릴 자리를 고른다', () => {
  world();
  const { under, above } = railWays('t');
  assert.deepEqual([under.halt, under.high, above.y, above.at], ['halt/0/0', 8, 8, [0, 0]]);
  assert.ok(Math.abs(above.yaw - Math.PI / 2) < 1e-9);
  world({ walls: [box(0, 14, 200, 4), box(0, -14, 200, 4)] });
  assert.ok(Math.abs(Math.sin(railWays('t').under.yaw)) > .99, '벽 사이로는 벽과 나란히 간다');
  world({ walls: [box(12, 0, 4, 90), box(-12, 0, 4, 90), box(0, 14, 90, 4)] });
  assert.equal(railWays('t').under, undefined);
  world({ high: 3 });
  assert.deepEqual([railWays('t').under, railWays('t').above], [undefined, undefined]);
});
test('벽에 붙지 않은 자리를 보행자 5m 옆에서 고르고, 놓은 뒤의 거리를 잰다', () => {
  world({ people: [[40, 40], [90, 90]] });
  const spot = walkerSpot();
  assert.deepEqual([spot.people, spot.index, Math.round(Math.hypot(spot.at[0] - 40, spot.at[1] - 40))], [2, 0, 5]);
  window.__battle.tankRoot.position = { x: 40, z: 45 };
  assert.deepEqual(walkersAway(spot), { nearest: 5, chosen: 5 });
  world();
  assert.deepEqual(walkerSpot(), { people: 0 });
});
test('막히거나 떨어지거나 비키지 않으면 실패한다', () => {
  const good = { under: { metres: 39, under: 9, high: .3, pushed: 0 }, above: { metres: 16, low: 7 }, people: { before: 5, after: { chosen: 12, nearest: 12 } }, radio: { open: 1, close: 1 } };
  checkRails(good);
  for (const bad of [{ under: { ...good.under, metres: 10 } }, { under: { ...good.under, high: 8 } }, { above: { metres: 16, low: 0 } },
    { people: { before: 5, after: { chosen: 5, nearest: 5 } } }, { radio: { open: 1, close: 0 } }]) assert.throws(() => checkRails({ ...good, ...bad }));
});
test('뒤로 가기로 전투가 살아나거나 예약 사격이 남으면 실패한다', () => {
  const good = { first: { clock: 9, shots: 3 }, out: { battle: false, address: false, clock: 10 }, back: { battle: false, address: false, clock: 10 }, again: { same: true, clock: 20, shots: 8, lift: 0, queue: 0, errors: [] } };
  checkReturn(good);
  for (const bad of [{ back: { ...good.back, battle: true } }, { back: { ...good.back, clock: 14 } }, { out: { ...good.out, address: true } },
    { again: { ...good.again, queue: 2 } }, { again: { ...good.again, same: false } }]) assert.throws(() => checkReturn({ ...good, ...bad }));
});
