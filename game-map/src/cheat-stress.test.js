import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECONDARY_IDS } from '../../game-mode/src/weapons/catalog.js';
import { endsOf, filledRows, openOverlap, sliceStats, stressRows, weighed } from './cheat/stress-judge.js';

const data = gaps => ({ gaps: Float64Array.from(gaps), works: Float64Array.from(gaps, gap => gap / 2), draws: Float64Array.from(gaps, gap => gap / 4), calls: Uint32Array.from(gaps, () => 300), triangles: Uint32Array.from(gaps, () => 1e6) });

test('구간의 초당 장수와 늦은 장을 센다', () => {
  const found = sliceStats(data([...Array(90).fill(16), ...Array(8).fill(40), 60, 100]), 0, 100);
  assert.deepEqual([found.frames, found.over34, found.over50, found.max, found.calls], [100, 10, 2, 100, 300]);
  assert.deepEqual([found.work, found.draw], [+(found.mean / 2).toFixed(1), +(found.mean / 4).toFixed(1)]);
  assert.equal(found.fps, +(100000 / (90 * 16 + 320 + 160)).toFixed(1));
  assert.equal(sliceStats(data([]), 0, 0).fps, null);
});
test('처음과 마지막 구간은 겹치지 않는다', () => {
  const { gaps } = data(Array(300).fill(100)); // 30초
  const { first, last } = endsOf(gaps, 0, 300);
  assert.ok(first[1] <= last[0]);
  const long = endsOf(data(Array(1200).fill(100)).gaps, 0, 1200);
  assert.deepEqual([long.first, long.last], [[0, 300], [900, 1200]]);
});
test('무기와 타격마다 행이 있고 한 번도 쏘지 않은 것은 실패다', () => {
  for (const id of ['main', 'pod', ...SECONDARY_IDS, 'escortDeploy', 'iffSpoof', 'cruiseSalvo', 'rodsFromGod', 'deck', 'view', 'hide']) assert.ok(stressRows.some(row => row.id === id), id);
  const counts = Object.fromEntries(stressRows.map(row => [row.id, 3]));
  assert.deepEqual(filledRows(counts).missing, []);
  delete counts.losat;
  assert.equal(filledRows(counts).missing.length, 1);
});
test('같은 순간에 겹친 수의 최대와 이름을 남긴다', () => {
  const overlap = openOverlap();
  overlap.mark('주포', 1); overlap.mark('주행', 5); overlap.step(.5);
  overlap.mark('붕괴', 3); overlap.step(2); overlap.step(4);
  assert.equal(overlap.result.most, 2);
  assert.deepEqual(overlap.result.names, ['주포', '주행']);
  assert.equal(overlap.result.at, .5);
});
test('뺀 구간은 앞뒤의 그대로인 구간과 견준다', () => {
  const frame = mean => ({ mean, work: mean / 2, draw: mean / 4, fps: 1000 / mean, calls: 400 });
  const [row] = weighed([{ id: 'base', name: '그대로', frame: frame(20) }, { id: 'smoke', name: '연기', frame: frame(15) }, { id: 'base', name: '그대로', frame: frame(22) }]);
  assert.deepEqual([row.base.mean, row.saved.mean, row.saved.work], [21, 6, 3]);
});
