import assert from 'node:assert/strict';
import test from 'node:test';
import { cities, cityAddress, cityOf } from './city-switch.js';

test('the address picks the city: unknown or missing is Gwangju, a Seoul region without a city is Seoul', () => {
  assert.equal(cityOf('').id, 'gwangju');
  assert.equal(cityOf('?view=3d&region=gyeongan').id, 'gwangju');
  assert.equal(cityOf('?city=busan&view=3d').id, 'gwangju');
  assert.equal(cityOf('?city=seoul&view=3d').id, 'seoul');
  assert.equal(cityOf('?region=namsan').id, 'seoul');
  assert.equal(cityOf('?view=3d&region=namsan&light=dusk').id, 'seoul');
  assert.equal(cityOf('?city=gwangju&region=namsan').id, 'gwangju');
});

test('each key opens its city in 3D at the address the map reads', () => {
  assert.deepEqual(cities.map(city => cityAddress(city)), ['/game-map/index.html?city=gwangju&view=3d', '/game-map/index.html?city=seoul&view=3d']);
  for (const city of cities) assert.equal(cityOf(cityAddress(city).split('?')[1]), city);
});
