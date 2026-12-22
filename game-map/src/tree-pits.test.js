// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
import assert from 'node:assert/strict';
import test from 'node:test';
import { treePits } from './world-real/street-plan.js';

test('새 차도 안의 가로수 중심만 보존하고 교통섬과 차도 밖, 숲은 건드리지 않는다', () => {
  const plot = { ring: [[0, 0], [0, 12], [9, 12], [9, 0], [0, 0]],
    holes: [[[1, 3], [5, 3], [5, 5], [1, 5], [1, 3]]] };
  const tree = (point, source = 'street_trees') => ({ point, source });
  const inside = tree([7, 4]);
  const trees = [tree([3, 4]), tree([-1, 4]), inside, tree([8, 4], 'forest')];
  assert.deepEqual(treePits(trees, [plot]), [inside]);
  assert.deepEqual(treePits(trees, []), []);
  assert.deepEqual(treePits(undefined, [plot]), []);
  assert.deepEqual(inside.point, [7, 4]);
});
