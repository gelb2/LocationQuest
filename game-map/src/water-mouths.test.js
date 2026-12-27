// 정본: [맞닿은 물 면](../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneOf } from '../tools/battle-starts.mjs';
import { settleWideWater, waterLevel, wideLevels } from './mapped/water-level.js';
import { levelsOf, waterFallSteps } from './mapped/water-falls.js';
import { drain } from './world-real/steps.js';

test('도림천 하구는 안양천 물가에서 안양천의 수면이고 상류로 갈수록 제 높이가 된다', () => {
  const data = sceneOf('-23_7');
  settleWideWater(data);
  const [mouth, river] = ['osm/way/314992659:0', 'streams/water/366:0'].map(id => data.surface.water.find(water => water.id === id));
  const at = levelsOf(data, () => 11.12), falls = drain(waterFallSteps(data, () => 11.12));
  // 안양천과 그 어귀의 면에 닿는 동쪽 끝(x > -240)의 단.
  const steps = falls.filter(({ item, a }) => item === mouth && a[0] > -240 && a[1] < -160).flatMap(({ high, low }) => [high[0] - low[0], high[1] - low[1]]);
  assert.ok(Math.max(0, ...steps) < .2, `하구가 낮은 물보다 ${Math.max(...steps).toFixed(2)}m 높다`);
  // 두 물이 함께 쓰는 93m 변과 상류 끝.
  assert.ok(Math.abs(at(mouth)(-226, -182) - wideLevels(data)(river)(-226, -182)) < .05);
  assert.ok(Math.abs(at(mouth)(-391, -9) - 9.39) < .05);
  assert.ok(Math.abs(waterLevel(data, () => 11.12)(-360, -60) - at(mouth)(-360, -60)) < 1e-9);
});
