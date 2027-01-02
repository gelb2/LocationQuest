import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Group } from 'three';
import { assembleFootbridges, stairPlan } from './world-real/footbridges.js';

test('footbridge stairs fit the ground at the end of the run', () => {
  const level = stairPlan(15.5, () => 10);
  assert.equal(level.count, 37);
  assert.equal(level.landing, 18);
  assert.equal(level.run, 13.5);
  assert.ok(level.rise <= .15);
  const sloping = distance => 10 - distance * .07;
  const lower = stairPlan(15.5, sloping);
  assert.ok(lower.count > level.count && lower.rise <= .15);
  assert.equal(15.5 - lower.count * lower.rise, sloping(lower.run));
  assert.equal(stairPlan(15.5, () => 16).count, 0);
});

test('footbridges add one mesh with stairs beyond both ends and skip older tiles', () => {
  const group = new Group();
  assembleFootbridges(group, undefined, () => 0);
  assert.equal(group.children.length, 0);
  assembleFootbridges(group, [
    { path: [[0, 0], [10, 0], [20, 2]], deckY: 5.5 },
    { path: [[0, 20], [20, 20]], deckY: 5.5 },
  ], () => 0);
  assert.equal(group.children.length, 1);
  const { geometry } = group.children[0];
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  assert.ok(min.x < -13 && max.x > 33);
  assert.ok(Math.abs(max.y - 6.7) < .06);
  assert.ok(geometry.getAttribute('position').array.every(Number.isFinite));
});

test('자료로 확인한 육교 20곳은 통행 높이 4m 이상이고 폭 8m 이하다', () => {
  const recorded = JSON.parse(readFileSync(new URL('../tools/geography/recorded-footbridges.json', import.meta.url)));
  assert.equal(recorded.length, 20);
  assert.equal(new Set(recorded.map(row => row.id)).size, 20);
  for (const row of recorded) assert.ok(row.clearanceM >= 4 && row.widthM <= 8 && row.path.length === 2, row.id);
});
