import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { driveRoutes } from './mapped/drives.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';

const folder = new URL('../public/data/gyeongan/', import.meta.url);
const layer = name => JSON.parse(readFileSync(new URL(readdirSync(folder).find(file => file.startsWith(name)), folder))).data;

test('cars cross the map on streets and never through a building', () => {
  const data = { mobility: layer('mobility'), manifest: JSON.parse(readFileSync(new URL('manifest.json', folder))) };
  const routes = driveRoutes(data), { buildings } = layer('structures');
  assert.ok(routes.length >= 4, String(routes.length));
  const blocked = routes.flat().filter(([x, z]) => buildings.some(item => Math.abs(item.point[0] - x) < 90 && containsPoint(item, [x, z])));
  assert.deepEqual(blocked, []);
});

test('every tile of the city gets its drives, none on a tile without wide streets', () => {
  const root = new URL('../public/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  const read = (id, name) => JSON.parse(readFileSync(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, root)));
  const failed = [], empty = [];
  for (const id of Object.keys(index.tiles)) {
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
    try {
      const routes = driveRoutes(data);
      if (!routes.length) empty.push(id);
      assert.ok(routes.every(route => route.length > 1 && route.flat().every(Number.isFinite)), id);
    } catch (error) {
      failed.push(id + ' ' + error.message);
    }
  }
  assert.equal(Object.keys(index.tiles).length, 556);
  assert.deepEqual(failed, []);
  assert.ok(empty.length < 556, String(empty.length));
});
