// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { readBoxes } from './world-real/far-ground.js';

const root = new URL('../public/far/', import.meta.url), tiles = new URL('../public/tiles/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('ground.json', root)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const file = name => readFileSync(new URL(name, root));
const named = name => createHash('sha256').update(file(name)).digest('hex').slice(0, 12) === name.split('-')[1].split('.')[0];

test('the far ground holds the three files it names, each named by its hash and of its size', () => {
  assert.deepEqual(readdirSync(root).sort(), [meta.boxes.file, meta.picture.file, 'ground.json', meta.heights.file].sort());
  for (const name of [meta.heights.file, meta.picture.file, meta.boxes.file]) assert.ok(named(name), name);
  assert.equal(file(meta.heights.file).length, meta.heights.size ** 2 * 2);
  assert.equal(file(meta.boxes.file).length, meta.boxes.count * 9);
  assert.equal(meta.heights.size * meta.heights.pitch, meta.span);
});

test('the far ground covers every tile and its heights match the tiles where they lie', () => {
  const { west, north, span } = meta, { grid } = index;
  for (const id of Object.keys(index.tiles)) {
    const [east, south] = id.split('_').map(Number);
    assert.ok(grid.west + grid.size * east > west + 3000 && grid.west + grid.size * (east + 1) < west + span - 3000, id);
    assert.ok(grid.north - grid.size * south < north - 3000 && grid.north - grid.size * (south + 1) > north - span + 3000, id);
  }
  // The node nearest the middle of a tile with a height grid of its own carries that height to a decimetre.
  const bytes = file(meta.heights.file), heights = new Uint16Array(bytes.buffer, bytes.byteOffset, meta.heights.size ** 2), { pitch, size } = meta.heights;
  for (const id of ['12_14', '13_17', '4_7']) {
    const [east, south] = id.split('_').map(Number), mx = grid.west + grid.size * east + grid.size / 2, my = grid.north - grid.size * south - grid.size / 2;
    const column = Math.round((mx - west) / pitch - .5), row = Math.round((north - my) / pitch - .5);
    const elevation = JSON.parse(readFileSync(new URL(`${id}/elevation-${index.tiles[id].layers.elevation[0].slice(0, 12)}.json`, tiles))).data;
    const x = west + pitch * (column + .5) - mx, z = my - (north - pitch * (row + .5));
    const u = (x - elevation.origin[0]) / elevation.pitch, v = (z - elevation.origin[1]) / elevation.pitch;
    const near = elevation.heights[Math.round(v) * elevation.cols + Math.round(u)];
    assert.ok(Math.abs(heights[row * size + column] / 10 - near) < 3, `${id} ${heights[row * size + column] / 10} ${near}`);
  }
});

test('every building of a tile has a box of its size at its place', () => {
  const boxes = readBoxes(file(meta.boxes.file), meta.boxes.count), step = meta.span / 65535, { grid } = index, id = '12_14';
  const [east, south] = id.split('_').map(Number), mx = grid.west + grid.size * east + grid.size / 2, my = grid.north - grid.size * south - grid.size / 2;
  const buildings = JSON.parse(readFileSync(new URL(`${id}/structures-${index.tiles[id].layers.structures[0].slice(0, 12)}.json`, tiles))).data.buildings;
  const places = Array.from({ length: boxes.count }, (_, i) => [meta.west + boxes.x[i] * step, meta.north - boxes.z[i] * step, i]);
  for (const building of buildings) {
    const [px, pz] = building.point, e = mx + px, n = my - pz;
    const found = places.filter(([x, y]) => Math.hypot(x - e, y - n) < 40).map(([, , i]) => i);
    assert.ok(found.some(i => Math.abs(boxes.height[i] / 2 - Math.min(127.5, building.heightM)) <= .25), building.id);
  }
});
