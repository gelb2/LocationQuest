// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyBuildingSettings, outward } from './mapped/building-settings.js';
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

const doorAt = ({ ring, settings: { entrance: { wall, at } } }) => [0, 1].map(k => +(ring[wall][k] + (ring[wall + 1][k] - ring[wall][k]) * at).toFixed(1));

test('방향을 바꾸거나 짧은 변을 지워도 문은 설정이 가리킨 자리에 남는다', () => {
  // 둘째 꼭짓점 옆에 5cm짜리 변이 있어 지우면 그 뒤의 번호가 하나 밀린다.
  const short = [[0, 0], [14, 0], [14, .05], [14, 10], [0, 10], [0, 0]];
  for (const [outline, wall, at, place] of [[ring, 1, .3, [14, 3]], [ring.toReversed(), 1, .3, [4.2, 10]], [short, 3, .25, [10.5, 10]], [short.toReversed(), 1, .25, [3.5, 10]]]) {
    const item = { id: 'a', sourceId: 'a', ring: outline, holes: [], point: [7, 5], heightM: 9, floors: 3 }, data = { structures: { buildings: [item] } };
    applyBuildingSettings(data, { a: { v: 1, entrance: { type: 'steel', wall, at } } });
    assert.deepEqual(doorAt(item), place);
    assert.ok(!inside(item).includes(true));
  }
});
