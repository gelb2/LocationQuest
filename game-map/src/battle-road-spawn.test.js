// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadSpawns, nearbyRoadSpawns } from './battle/road-spawn.js';
import { networkBuffers, packNetwork, reachFrom, roadNetwork } from './battle/road-net.js';

test('도로 등장 후보는 구역과 높이를 보존하고 다른 구역의 길은 조회하지 않는다', () => {
  const nodes = [[-90, -4], [-11, -4], [90, 10, 8], [118, 10, 12], [800, 10], [830, 10]];
  const spawns = structuredClone(roadSpawns(nodes, [1, 0, 79, 2, 3, 28, 4, 5, 30]));
  const read = i => Array.from(spawns.spots.subarray(i * 5, i * 5 + 5)), near = (...at) => nearbyRoadSpawns(spawns, ...at).map(read);
  const nearby = near(0, 0, 160);
  assert.equal(nearby.length, 8);
  assert.equal(nearby.filter(([, , y]) => Number.isNaN(y)).length, 6);
  assert.deepEqual(nearby.filter(([, , y]) => !Number.isNaN(y)).map(([x, z, y, a]) => [a, x, z, y]), [[2, 97, 10, 9], [2, 111, 10, 11]]);
  assert.ok(near(-90, -4, 0).every(([x]) => x < -80));
  assert.equal(near(800, 10, 14).length, 2);
});

test('묶은 길은 넘긴 뒤에도 가까운 길과 갈 수 있는 거리를 그대로 찾고, 다시 찾을 때 배열을 새로 잡지 않는다', () => {
  // 0-1-2 는 땅의 길, 3-4 는 고가. 5 는 이어지지 않았다.
  const nodes = [[0, 0], [100, 0], [100, 80], [0, 10, 9], [100, 10, 9], [900, 900]], links = [0, 1, 100, 1, 2, 80, 3, 4, 100];
  const packed = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  const net = roadNetwork(structuredClone(packed, { transfer: networkBuffers(packed) }));
  assert.equal(packed.at.length, 0);
  assert.deepEqual([net.point(1), net.point(3)], [[100, 0], [0, 10, 9]]);
  assert.deepEqual(net.entry(30, 6), { a: 0, b: 1, gap: 6, on: [30, 0] });
  assert.deepEqual(net.entry(30, 6, true), { a: 3, b: 4, gap: 4, on: [30, 10] });
  assert.equal(net.entry(5000, 5000), undefined);
  assert.ok(net.entry(5000, 5000, false, true));
  const tree = reachFrom(net, 30, 0, false);
  assert.deepEqual(Array.from(tree.cost), [30, 70, 150, Infinity, Infinity, Infinity]);
  assert.deepEqual(Array.from(tree.back), [-1, -1, 1, -1, -1, -1]);
  const again = reachFrom(net, 90, 0, false, tree);
  assert.equal(again.cost.buffer, tree.cost.buffer);
  assert.deepEqual(Array.from(again.cost.subarray(0, 3)), [90, 10, 90]);
});
