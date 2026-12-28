// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { mapFlight } from './world-real/map/flight.js';
import { glidePath, overlook, piecesOf } from './world-real/scene-tour.js';

/** 조각 'a' 의 한 곳을 가운데 두고 한 바퀴 도는 비행. 길과 토막은 진짜 코드가 만든다. `places` 에 카메라를 옮긴 자리를 적는다. */
function circling(places) {
  const camera = { position: new Vector3() }, target = new Vector3(), path = glidePath([{ x: 0, y: 0, z: 0, yaw: 0, pitch: 60, reach: 600 }], 360);
  const look = place => overlook(path.sample(place, {}), camera.position, target);
  look(0);
  return { camera, target, path, at() {}, show(place) { places.push(place); look(place); }, pieces: () => piecesOf(path, () => ['a']) };
}

/** 부를 때마다 `cost` ms 씩 걸리는 지도. `parts` 번 부르면 지을 것이 없다. 조각 'a' 는 다 서 있다. */
function flying(t, { parts, cost }) {
  let clock = 0, calls = 0;
  const seen = { places: [], asked: [], pictures: 0 };
  t.mock.method(performance, 'now', () => clock);
  const warm = { busy: false, settling: false, tile() {} }, mode = { priming: false, loading: false };
  const world = {
    frame: { middle: () => [0, 0], at: () => 'a', size: 750, easting: x => x, northing: z => z }, aimLanding: () => ({ x: 0, z: 0 }), nextLandingTile: () => 'a', nextFlightTile() {}, approach: () => 'a', flightReady(id) { seen.asked.push(id); return id === 'a' ? { flightWarmed: true } : undefined; },
    prepareFlight(until) { calls++; assert.ok(until > clock); if (parts-- > 0) clock += cost; },
    film: { render() { seen.pictures++; } }, fly() {}, beforePicture() {}, streamFlight() {},
  };
  const flight = mapFlight({ first: circling(seen.places),tiles: { index: { tiles: { a: {} } } }, world, renderer: {}, ground: () => 0, gate: { veiled: false, stale: false, drawn() {}, mark() {} }, light: {}, mode: () => mode, curtain: { lift() {}, drop() {} } }, warm);
  return { flight, warm, mode, seen, frame() { const began = clock; calls = 0; flight.frame(clock); return { calls, spent: clock - began }; } };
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
  const { flight, warm, seen, frame } = flying(t, { parts: 100, cost: 2 });
  flight.start();
  assert.equal(frame().calls, 1);
  assert.deepEqual([...new Set(seen.asked)], ['a'], '길에 드는 조각이 섰는지 묻고 떠난다');
  assert.deepEqual([seen.places, seen.pictures], [[0], 1], '첫 자리를 화면에 그린다');
  warm.busy = true;
  assert.equal(frame().calls, 0);
  assert.equal(seen.pictures, 2);
  assert.ok(seen.places.length === 2 && seen.places[1] > 0, '짓기를 쉬는 동안에도 비행은 나아간다');
});
