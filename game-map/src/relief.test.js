import assert from 'node:assert/strict';
import test from 'node:test';
import { facingSun, reliefOf, reliefArrays, reliefFromArrays, reliefSun, shadeRows, slopeLight } from './world-real/relief.js';

// A valley running north to south between two ridges, on a 12 m grid of 21 × 21 nodes.
function valley() {
  const cols = 21, rows = 21, heights = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) heights.push(Math.abs(c - 10) * 6);
  return { heights, cols, rows, pitch: 12, origin: [-120, -120] };
}

test('the foot of a valley and of a wall keep less sky than a ridge; openness stays in its range; lamps light the ground', () => {
  // The 4 m raster spans the grid's 240 m in 60 cells; a 20 m building stands on the flat east ridge, a lamp in the valley.
  const building = { ring: [[100, -20], [116, -20], [116, 20], [100, 20]], baseY: 60, heightM: 20 };
  const relief = reliefOf(valley(), { buildings: [building], lamps: [{ point: [2, 2] }] }), bytes = relief.texture.image.data, size = relief.texture.image.width;
  assert.equal(size, 60);
  const texel = (x, z) => (Math.floor((z + 120) / 4) * size + Math.floor((x + 120) / 4)) * 4;
  const floor = bytes[texel(0, 0)], slopeTop = bytes[texel(-110, 0)], besideWall = bytes[texel(94, 0)], awayFromWall = bytes[texel(94, -80)];
  assert.ok(floor < slopeTop, `${floor} < ${slopeTop}`);
  assert.ok(besideWall < awayFromWall, `${besideWall} < ${awayFromWall}`);
  for (let i = 0; i < bytes.length; i += 4) assert.ok(bytes[i] >= 122 && bytes[i] <= 255);
  assert.ok(bytes[texel(2, 2) + 3] > 200 && bytes[texel(60, 60) + 3] === 0);
  assert.deepEqual(relief.area.toArray(), [-120, -120, 240, 240]);
});

test('crowns take the light of the slope from where the sun stands, as the ground under them does', () => {
  const relief = reliefOf(valley()), before = reliefSun.value.clone();
  // The east slope of the valley (x > 0) rises towards the east and so faces west.
  const rows = [{ x: 60, z: 0, tint: '#ffffff' }, { x: -60, z: 0, tint: '#ffffff' }];
  shadeRows(rows, relief);
  const [facesWest, facesEast] = rows.map(row => row.slope);
  assert.equal(rows[0].tint, rows[1].tint, 'nothing of the sun is baked into the crown');
  try {
    for (const [sun, lit, dark] of [[-1, facesWest, facesEast], [1, facesEast, facesWest]]) {
      reliefSun.value.set(sun, 0);
      assert.ok(facingSun(lit) > 0 && facingSun(dark) < 0);
      assert.ok(slopeLight(lit) > 1 && slopeLight(dark) < 1);
    }
  } finally { reliefSun.value.copy(before); }
  assert.equal(slopeLight(undefined), 1);
});

test('the worker transfers the relief raster and crown lighting without copying or changing samples', () => {
  const grid = valley(), extras = { lamps: [{ point: [3, 2] }] };
  const expected = reliefOf(grid, extras);
  const steps = reliefArrays(grid, extras);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const arrays = step.value;
  const sent = structuredClone(arrays, { transfer: Object.values(arrays).map(array => array.buffer) });
  assert.ok(Object.values(arrays).every(array => !array.byteLength));
  const received = reliefFromArrays(grid, sent);
  assert.deepEqual(received.texture.image, expected.texture.image);
  assert.deepEqual(received.area, expected.area);
  for (const x of [-125, -60, 0, 60, 121]) assert.deepEqual(received.crown(x, 9), expected.crown(x, 9));
});
