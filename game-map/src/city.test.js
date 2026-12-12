import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { cityFor, cities } from './mapped/city.js';
import { areaNamer, checkIndex, tileFrame } from './mapped/tile-index.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('the address opens the city it names, the city of its region, or Gwangju', () => {
  assert.equal(cityFor(new URLSearchParams('city=seoul')).id, 'seoul');
  assert.equal(cityFor(new URLSearchParams('region=namsan')).id, 'seoul');
  assert.equal(cityFor(new URLSearchParams('region=gyeongan')).id, 'gwangju');
  assert.equal(cityFor(new URLSearchParams('city=busan')).id, 'gwangju');
  assert.equal(cityFor(new URLSearchParams('')).path, '');
  // Every city lies on the one national grid, so a place has one tile number whichever city builds it.
  const grids = Object.values(cities.cities).map(city => JSON.stringify(city.grid));
  assert.equal(new Set(grids).size, 1);
});

test('the tiles of Seoul have negative numbers, and their names take two characters a square', { skip: !existsSync(new URL('../public/cities/seoul/tiles/index.json', import.meta.url)) }, () => {
  const index = checkIndex(read('../public/cities/seoul/tiles/index.json')), areas = read('../public/cities/seoul/tiles/areas.json');
  assert.ok(Object.keys(index.tiles).some(id => id.startsWith('-')));
  assert.equal(areas.digits, 2);
  const frame = tileFrame(index, 'namsan'), named = areaNamer(areas, frame);
  // A square in the region's box takes the region's title.
  assert.equal(named(0, 0), '남산');
  for (const row of Object.values(areas.tiles)) assert.equal(row.length, areas.cells * areas.cells * 2);
});
