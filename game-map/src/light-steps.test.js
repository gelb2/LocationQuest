// 정본: [해의 길](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
// 비행과 탐색이 서로의 빛을 남기지 않는지, 하루의 빛이 한 번에 바뀌지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sunLight } from './lighting.js';
import { flightLight } from './world-real/flight-light.js';

const days = [1, 80, 172, 225, 266, 355];
function* minutes(light) {
  for (const day of days) {
    let before = light({ day, minute: 0 });
    for (let minute = 1; minute < 1440; minute++) {
      const now = light({ day, minute });
      yield [before, now, `${day}일 ${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`];
      before = now;
    }
  }
}
const lights = { '땅에서 본 빛': clock => sunLight(clock), '위에서 본 빛': clock => sunLight(clock, { above: true }), 비행: flightLight };

test('강의 노을은 이웃한 두 분 사이에 20분의 1 넘게 바뀌지 않는다', () => {
  for (const [name, light] of Object.entries(lights)) for (const [a, b, when] of minutes(light)) {
    assert.ok(Math.abs(a.waterDusk - b.waterDusk) <= .05, `${name} ${when}: ${a.waterDusk.toFixed(3)} → ${b.waterDusk.toFixed(3)}`);
  }
});

test('비행과 탐색은 같은 시각에도 반사하는 하늘을 따로 그린다', () => {
  for (const minute of [420, 780, 1150, 1230]) {
    const clock = { day: 225, minute };
    assert.notEqual(flightLight(clock).key, sunLight(clock, { above: true }).key);
    assert.notEqual(flightLight(clock).key, sunLight(clock).key);
  }
});
