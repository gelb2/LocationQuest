// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightTiles, makeFlyover } from './world-real/flyover.js';
import { landingFocus, landingKeeper, landingSpots } from './world-real/landing-spots.js';
import { sceneSeconds } from './world-real/scene-tour.js';

const [east, north] = epsg5186(126.986, 37.525), size = 960;
const grid = { size, west: east - 20 * size, north: north + 20 * size }, tiles = {};
for (let e = 0; e < 40; e++) for (let s = 0; s < 40; s++) tiles[e + '_' + s] = {};
const index = { grid, tiles, regions: { here: [east, north] } }, frame = tileFrame(index, 'here');

test('내려앉을 자리는 첫 화면의 조각 넷만으로 탐색을 열 수 있는 모서리다', () => {
  const ids = flightTiles(makeFlyover(frame), frame), spots = landingSpots(frame, ids, 820);
  assert.ok(spots.length);
  for (const { x, z, ids: four } of spots) {
    assert.deepEqual(frame.around(x, z, 820).map(({ id }) => id).sort(), [...four].sort());
    assert.ok(four.length === 4 && four.every(id => ids.includes(id)));
  }
});

test('내려앉을 자리는 어느 구도에서 눌러도 로딩에서 지은 네 조각 위다', () => {
  const flight = makeFlyover(frame), ids = flightTiles(flight, frame), keeper = landingKeeper(landingSpots(frame, ids, 820), id => ids.includes(id)), first = keeper.aim(landingFocus(flight, frame, index));
  assert.ok(first.ids.every(id => ids.includes(id)));
  for (let t = 0; t < flight.count * sceneSeconds; t += 5) {
    flight.at(t);
    assert.ok(keeper.aim(landingFocus(flight, frame, index)).ids.every(id => ids.includes(id)), t + '초');
  }
});

test('첫 화면의 로딩이 파일을 모두 기다리고, 첫 화면에 있는 동안에는 새로 받지 않는다', () => {
  const read = name => readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8'), source = read('map/flight-entry.js');
  assert.match(source, /Promise\.all\(\[assets, geometry\(\), world\.launchReady\(\), world\.receiveFlight\(\{ progress \}\)\]\)/);
  assert.doesNotMatch(read('map.js') + read('map/flight.js'), /receiveFlight|streamFlight|loadEarly/);
});
