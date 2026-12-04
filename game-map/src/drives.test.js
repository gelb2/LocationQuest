import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { driveRoutes } from './mapped/drives.js';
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
