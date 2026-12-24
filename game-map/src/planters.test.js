// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Parts } from './world-real/parts.js';
import { addPlanter, preparePlanters } from './world-real/scenery.js';

const planter = (at, length, season, parts = new Parts()) => { addPlanter(parts, at, length, season); return parts; };

test('화단을 옮겨 놓아도 잎의 모양과 색은 같고 자리만 다르다', () => {
  preparePlanters();
  const here = planter([0, 0, 0], 2.2, 1), there = planter([3.4, .05, -1.9], 2.2, 1);
  for (const name of ['normal', 'color', 'finish', 'index']) assert.deepEqual(there[name], here[name], name);
  here.position.forEach((value, i) => assert.ok(Math.abs(there.position[i] - value - [3.4, .05, -1.9][i % 3]) < 1e-9));
});

test('한 부품에 이어 붙인 화단은 제 꼭짓점을 가리킨다', () => {
  const both = planter([4, 0, 0], 1.5, 0, planter([0, 0, 0], 1.5, 0)), one = planter([4, 0, 0], 1.5, 0), n = one.position.length;
  assert.deepEqual(both.position.slice(n), one.position);
  assert.deepEqual(both.index.slice(one.index.length), one.index.map(i => i + n / 3));
});

test('계절이 다르면 꽃의 색이 다르고, 앞서 쓴 화단은 그대로다', () => {
  const first = planter([0, 0, 0], 1.5, 0), kept = [...first.color];
  assert.notDeepEqual(planter([0, 0, 0], 1.5, 1).color, kept);
  assert.deepEqual(planter([0, 0, 0], 1.5, 0).color, kept);
});
