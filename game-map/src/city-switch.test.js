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

test('on the paused site the header names the two cities and 내 코스, and keeps the sound key', async () => {
  const { showService } = await import('./city-switch.js');
  const made = [];
  const element = tag => { const node = { tag, dataset: {}, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, textContent: '', href: '' }; made.push(node); return node; };
  let children = [];
  const nav = { querySelectorAll: () => [{ tag: 'sound' }], replaceChildren: (...items) => { children = items; } };
  const page = { documentElement: { dataset: {} }, createElement: element, querySelector: () => nav };
  showService(page, cities[1], '/game-map/', { service: true, spots: [] });
  assert.deepEqual(children.map(item => item.textContent ?? item.tag), ['경기 광주시', '서울시', '내 코스', 'sound']);
  assert.equal(children[1].attributes['aria-current'], 'page');
  assert.ok('service' in page.documentElement.dataset && !('course' in page.documentElement.dataset));
  const full = { documentElement: { dataset: {} }, createElement: element, querySelector: () => nav };
  showService(full, cities[0], '/game-map/', { title: '경안천 한 바퀴', href: '/runs/x' });
  assert.deepEqual(full.documentElement.dataset, {});
});
