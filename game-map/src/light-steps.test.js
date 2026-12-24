// 정본: [해의 길](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
// 비행과 탐색이 서로의 빛을 남기지 않는지, 하루의 빛이 한 번에 바뀌지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sunLight } from './lighting.js';
import { flightLight } from './world-real/flight-light.js';

test('비행과 탐색은 같은 시각에도 반사하는 하늘을 따로 그린다', () => {
  for (const minute of [420, 780, 1150, 1230]) {
    const clock = { day: 225, minute };
    assert.notEqual(flightLight(clock).key, sunLight(clock, { above: true }).key);
    assert.notEqual(flightLight(clock).key, sunLight(clock).key);
  }
});
