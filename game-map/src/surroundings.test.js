import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { groundSampler } from './mapped/spatial.js';
import { coverAt, groundAround } from './world-real/surroundings.js';

const folder = new URL('../public/data/gyeongan/', import.meta.url);
const layer = name => JSON.parse(readFileSync(new URL(readdirSync(folder).find(file => file.startsWith(name)), folder))).data;

test('the land around the map continues its edge and rises to the real hills', () => {
  const elevation = layer('elevation'), around = groundAround(elevation), inner = groundSampler(elevation);
  const { origin: [west, north], pitch, cols, rows } = elevation, east = west + (cols - 1) * pitch;
  for (let row = 2; row < rows - 2; row++) {
    const z = north + row * pitch;
    assert.ok(Math.abs(around(east + .5, z) - inner(east, z)) < .6);
  }
  const { far, near, cover, farCover } = elevation.surroundings;
  assert.ok(Math.max(...far.heights) > 350, 'Gwangju lies between mountains');
  assert.equal(Math.max(Math.abs(near.origin[0] + (near.cols - 1) * near.pitch), -near.origin[0]), -near.origin[0]);
  for (const grid of [cover, farCover]) assert.equal(grid.cells.length, grid.cols * grid.rows);
  // The city land cover names the river where the map draws it.
  const water = layer('surface').water[0].point;
  assert.ok([0, 10, -10].some(shift => coverAt(cover)(water[0] + shift, water[1]) !== '4'));
});
