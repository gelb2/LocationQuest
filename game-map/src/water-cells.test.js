// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { waterCells } from './world-real/water-cells.js';

const keys = cells => cells.map(([x0, z0]) => `${x0},${z0}`).sort();

test('the squares of the river cover a wide river and only the squares it touches', () => {
  // 300 m of river 100 m wide, from x 10 to 310 and z 130 to 230.
  const river = { ring: [[10, 130], [310, 130], [310, 230], [10, 230], [10, 130]], holes: [] };
  assert.deepEqual(keys(waterCells([river])), ['0,120', '120,120', '240,120']);
});

test('a channel narrower than the samples inside is found along its banks', () => {
  // 4 m wide and 500 m long, running north to south through x 50.
  const brook = { ring: [[48, -250], [52, -250], [52, 250], [48, 250], [48, -250]] };
  assert.deepEqual(keys(waterCells([brook])), ['0,-120', '0,-240', '0,-360', '0,0', '0,120', '0,240'].sort());
});
