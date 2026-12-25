// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import test from 'node:test';
import { lowRails, tankHeight } from '../tools/low-rails.mjs';

/** 남북으로 놓인 폭 10m 고가 선로. 상판 두께는 1.8m다. */
const rail = y => ({ kind: 'viaduct', rail: 1, p: [[-500, -10000, 500, -10000, y * 100, 0], [-500, 10000, 500, 10000, y * 100, 0]] });
const across = [[-40, 0], [40, 0]], flat = () => 0;

test('고가 선로 밑의 틈이 전차 높이보다 낮은 길만 막는다', () => {
  assert.equal(lowRails([rail(tankHeight + 1.8 - .1)])(...across, flat), true);
  assert.equal(lowRails([rail(tankHeight + 1.8 + .1)])(...across, flat), false);
  assert.equal(lowRails([rail(8)])([20, 0], [60, 0], flat), false, '옆을 지나는 길은 그대로다');
  assert.equal(lowRails([])(...across, flat), false);
});

test('건널목, 선로 위를 넘는 도로 고가, 길이 내려간 밑은 막지 않는다', () => {
  assert.equal(lowRails([rail(1)])(...across, flat), false, '선로가 땅과 같은 높이다');
  assert.equal(lowRails([rail(8)])(...across, () => 16), false, '길이 선로 위로 넘어간다');
  assert.equal(lowRails([rail(8)])(...across, x => Math.abs(x) < 10 ? -4 : 0), false, '길이 밑으로 파여 틈이 10.2m다');
  assert.equal(lowRails([rail(20), rail(8)])(...across, flat), true, '겹친 두 선로는 낮은 쪽을 본다');
});
