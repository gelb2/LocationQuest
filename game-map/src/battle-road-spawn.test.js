// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadSpawnCells, nearbyRoadSpawns } from './battle/road-spawn.js';

test('도로 등장 후보는 구역과 높이를 보존하고 다른 구역의 길은 조회하지 않는다', () => {
  const nodes = [[-90, -4], [-11, -4], [90, 10, 8], [118, 10, 12], [800, 10], [830, 10]];
  const cells = structuredClone(roadSpawnCells(nodes, [1, 0, 79, 2, 3, 28, 4, 5, 30]));
  const nearby = nearbyRoadSpawns(cells, 0, 0, 160);
  assert.equal(nearby.length, 8);
  assert.equal(nearby.filter(({ y }) => y === undefined).length, 6);
  assert.deepEqual(nearby.filter(({ y }) => y !== undefined).map(({ a, x, z, y }) => [a, x, z, y]), [[2, 97, 10, 9], [2, 111, 10, 11]]);
  assert.ok(nearbyRoadSpawns(cells, -90, -4, 0).every(({ x }) => x < -80));
  assert.equal(nearbyRoadSpawns(cells, 800, 10, 14).length, 2);
});
