import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Session } from 'node:inspector/promises';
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
  assert.equal(typeof received.texture.onUpdate, 'function');
  received.texture.onUpdate(received.texture);
  assert.equal(received.texture.image.data, null);
});

/** 조각 하나만 한 땅(960m 안팎)과 건물 600채, 등 300개. 값은 난수가 아니라 식으로 정한다. */
function wholeTile() {
  const cols = 87, rows = 87, origin = [-516, -516], heights = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) heights.push(Math.sin(c * .31) * 9 + Math.cos(r * .23) * 14 + ((c * 7 + r * 13) % 5) * .4);
  const buildings = Array.from({ length: 600 }, (_, i) => {
    const x = -470 + (i * 37) % 940, z = -470 + (i * 61) % 940, w = 6 + i % 17, d = 8 + i % 11, lean = (i % 7) - 3;
    return { ring: [[x, z], [x + w, z + lean], [x + w - lean, z + d], [x - lean, z + d - lean], [x, z]], baseY: 3 + i % 20, heightM: i % 40 ? 4 + i % 31 : 0 };
  });
  const lamps = Array.from({ length: 300 }, (_, i) => ({ point: [-480 + (i * 53) % 960, -480 + (i * 29) % 960], y: i % 9 ? undefined : 12 }));
  return [{ heights, cols, rows, pitch: 12, origin }, { buildings, lamps }];
}
function made([grid, extras]) {
  const steps = reliefArrays(grid, extras);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}

test('조각 하나의 기복 그림은 고치기 전 코드가 만든 것과 바이트까지 같다', () => {
  const { bytes, slope, open } = made(wholeTile()), hash = createHash('sha256');
  for (const array of [bytes, slope, open]) hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
  assert.equal(hash.digest('hex').slice(0, 20), '43d7478b112d83357642');
});

test('기복 그림은 칸마다 배열을 만들지 않는다. 조각 하나에 쓰레기가 20MB를 넘지 않는다', async () => {
  const tile = wholeTile(), session = new Session();
  for (let i = 0; i < 3; i++) made(tile);
  session.connect();
  try {
    await session.post('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    made(tile);
    const { profile } = await session.post('HeapProfiler.stopSampling');
    const sum = node => node.selfSize + node.children.reduce((all, child) => all + sum(child), 0), total = sum(profile.head) / 1e6;
    assert.ok(total < 20, total.toFixed(1) + 'MB');
  } finally { session.disconnect(); }
});
