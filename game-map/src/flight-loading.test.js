// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { mapFlight } from './world-real/map/flight.js';

/** 부를 때마다 `cost` ms 씩 걸리는 지도. `parts` 번 부르면 지을 것이 없다. */
function flying(t, { parts, cost }) {
  let clock = 0, calls = 0;
  t.mock.method(performance, 'now', () => clock);
  const warm = { busy: false, settling: false, tile() {} }, mode = { priming: false, loading: false };
  const world = {
    frame: { middle: () => [0, 0], at: () => 'a', size: 750, easting: x => x, northing: z => z }, aimLanding: () => ({ x: 0, z: 0 }), nextLandingTile: () => 'a', nextFlightTile() {}, approach: () => 'a', flightReady() {},
    prepareFlight(until) { calls++; assert.ok(until > clock); if (parts-- > 0) clock += cost; },
    film: { render() {} }, fly() {}, beforePicture() {}, streamFlight() {},
  };
  const first = { camera: { position: new Vector3() }, target: new Vector3(), at() {}, show() {}, count: 1, tilesOf: () => ['a'] };
  const flight = mapFlight({ first, tiles: { index: { tiles: { a: {} } } }, world, renderer: {}, ground: () => 0, gate: { veiled: false, stale: false, drawn() {}, mark() {} }, light: {}, mode: () => mode, curtain: { lift() {}, drop() {} } }, warm);
  return { flight, warm, mode, frame() { const began = clock; calls = 0; flight.frame(clock); return { calls, spent: clock - began }; } };
}

test('로딩 막이 덮은 동안에는 한 장의 시간이 남는 만큼 이어 짓는다', t => {
  const { frame } = flying(t, { parts: 100, cost: 2 });
  assert.deepEqual(frame(), { calls: 10, spent: 20 });
});

test('셰이더를 엮는 조각이 있어도 로딩 막 뒤에서는 다른 조각을 짓는다', t => {
  const { warm, frame } = flying(t, { parts: 100, cost: 5 });
  warm.busy = true;
  assert.equal(frame().calls, 4);
});

test('지을 것이 없으면 그 장을 붙들지 않는다', t => {
  const { frame } = flying(t, { parts: 1, cost: 3 });
  assert.deepEqual(frame(), { calls: 5, spent: 3 });
  assert.deepEqual(frame(), { calls: 4, spent: 0 });
});

test('비행이 보이는 동안에는 한 장에 한 번만 짓고, 셰이더를 엮는 동안에는 쉰다', t => {
  const { flight, warm, frame } = flying(t, { parts: 100, cost: 2 });
  flight.start();
  assert.equal(frame().calls, 1);
  warm.busy = true;
  assert.equal(frame().calls, 0);
});
