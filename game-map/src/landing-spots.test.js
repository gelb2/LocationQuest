// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightPeriod, flightTiles, makeFlyover } from './world-real/flyover.js';
import { landingFocus, landingKeeper, landingSpots } from './world-real/landing-spots.js';

const [east, north] = epsg5186(126.986, 37.525), size = 960;
const grid = { size, west: east - 20 * size, north: north + 20 * size }, tiles = {};
for (let e = 0; e < 40; e++) for (let s = 0; s < 40; s++) tiles[e + '_' + s] = {};
const index = { grid, tiles, regions: { here: [east, north] } }, frame = tileFrame(index, 'here');

test('내려앉을 자리는 비행이 받는 조각 넷만으로 탐색을 열 수 있는 모서리다', () => {
  const ids = flightTiles(makeFlyover(frame), frame).ordered.map(([id]) => id), spots = landingSpots(frame, ids, 820);
  assert.ok(spots.length > 8);
  for (const { x, z, ids: four } of spots) {
    assert.deepEqual(frame.around(x, z, 820).map(({ id }) => id).sort(), [...four].sort());
    assert.ok(four.length === 4 && four.every(id => ids.includes(id)));
  }
});

test('비행하는 동안 내려앉을 자리의 네 조각은 늘 다 지어져 있다', () => {
  const flight = makeFlyover(frame), ids = flightTiles(flight, frame).ordered.map(([id]) => id);
  const built = new Map(), keeper = landingKeeper(landingSpots(frame, ids, 820), id => built.get(id) <= now);
  let now = 0, moves = 0, before;
  for (let t = 0; t < flightPeriod; t += .5) {
    now = t;
    flight.at(t);
    const spot = keeper.aim(landingFocus(flight, frame, index));
    if (t === 0) for (const id of spot.ids) built.set(id, 0);
    assert.ok(spot.ids.every(id => built.get(id) <= t), t + '초');
    if (spot !== before) { moves++; before = spot; }
    // 붙들지 않는 조각은 비우고, 새로 붙든 조각은 2초 뒤에 다 짓는다.
    for (const id of built.keys()) if (!keeper.ids.includes(id)) built.delete(id);
    for (const id of keeper.ids) if (!built.has(id)) built.set(id, t + 2);
    assert.ok(keeper.ids.length <= 8);
  }
  assert.ok(moves > 5, moves + '번 옮김');
});

test('첫 화면의 로딩이 비행의 파일을 모두 기다리고, 비행하는 동안에는 자리를 바꾸기만 한다', () => {
  const read = name => readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8'), source = read('map/flight-entry.js');
  assert.match(source, /Promise\.all\(\[assets, geometry\(\), world\.launchReady\(\), world\.receiveFlight\(\{ progress \}\)\]\)/);
  assert.doesNotMatch(read('map.js') + read('map/flight.js'), /receiveFlight/);
});
