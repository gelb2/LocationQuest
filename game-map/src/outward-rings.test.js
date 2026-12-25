// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import test from 'node:test';
import { outward } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';

const ring = [[0, 0], [14, 0], [14, 10], [0, 10], [0, 0]], hole = [[4, 4], [4, 6], [8, 6], [8, 4], [4, 4]];
const inside = ({ ring, holes }) => [ring, ...holes].flatMap(loop => loop.slice(1).map((end, i) => {
  const wall = wallFrame(loop[i], end);
  return containsPoint({ ring, holes }, [wall.x(wall.length / 2, .1), wall.z(wall.length / 2, .1)]);
}));

test('윤곽과 마당이 어느 방향으로 돌든 벽에서 내민 자리는 건물 바깥이다', () => {
  for (const outline of [ring, ring.toReversed()]) for (const yard of [hole, hole.toReversed()]) assert.ok(!inside(outward({ ring: outline, holes: [yard] })).includes(true));
});

test('방향이 맞는 건물은 그대로 둔다', () => {
  const building = { id: 'a', ring, holes: [hole] };
  assert.equal(outward(building), building);
});
