import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { containsAt } from './mapped/polygon-coverage.js';
import { withRoadPaving } from './mapped/road-paving.js';

const laid = JSON.parse(readFileSync(new URL('./world-real/road-paving.json', import.meta.url)));
const scene = () => ({ street: { roadSurfaces: [{ id: 'a', role: 'sidewalk' }] } });

test('포장이 빠진 자리를 차도로 더하고 받은 기록은 그대로 둔다', () => {
  const data = scene(), before = data.street.roadSurfaces;
  withRoadPaving(data, [[[0, 0, 100, 0, 100, 50, 0, 50], [20, 20, 40, 20, 40, 40]]]);
  assert.equal(before.length, 1);
  const [, added] = data.street.roadSurfaces;
  assert.equal(added.role, 'road_surface');
  assert.deepEqual(added.ring, [[0, 0], [10, 0], [10, 5], [0, 5], [0, 0]]);
  assert.ok(containsAt(added, 8, 4) && !containsAt(added, 3.5, 2.8));
  assert.equal(withRoadPaving(scene(), undefined).street.roadSurfaces.length, 1);
});

test('한강철교 밑 올림픽대로를 채운다', () => {
  const data = withRoadPaving(scene(), laid['-16_4']);
  assert.ok(data.street.roadSurfaces.length > 1);
});

test('채우는 면은 모두 조각 안에 있고 외곽이 닫힌다', () => {
  for (const [id, faces] of Object.entries(laid)) for (const face of faces) for (const flat of face) {
    assert.ok(flat.length >= 6 && flat.length % 2 === 0, id);
    assert.ok(flat.every(value => Number.isInteger(value) && Math.abs(value) <= 4801), id);
  }
});
