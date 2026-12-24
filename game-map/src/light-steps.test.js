// 정본: [해의 길](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
// 하루 1440분을 훑어 이웃한 두 분 사이에 빛이 튀지 않는지, 비행과 탐색이 서로의 빛을 남기지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Color } from 'three';
import { sunLight } from './lighting.js';
import { flightClock } from './mapped/flight-clock.js';
import { flightLight } from './world-real/flight-light.js';

const days = [1, 80, 172, 225, 266, 355], tone = new Color();
const luminance = hex => { tone.set(hex); return .2126 * tone.r + .7152 * tone.g + .0722 * tone.b; };
/** 평평한 땅의 밝기: 볕이 드는 자리와 그늘의 평균에 노출을 곱한다. */
function onGround(p) {
  const sun = luminance(p.sun.color) * p.sun.intensity * p.sun.position[1];
  return (luminance(p.sky.color) * p.sky.intensity + sun * (1 - p.shadow / 2)) * p.exposure;
}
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

test('땅의 밝기는 이웃한 두 분 사이에 12분의 1 넘게 바뀌지 않는다', () => {
  for (const [name, light] of Object.entries(lights)) if (light !== flightLight) for (const [a, b, when] of minutes(light)) {
    const from = onGround(a), to = onGround(b);
    assert.ok(Math.abs(to / from - 1) <= 1 / 12, `${name} ${when}: ${from.toFixed(3)} → ${to.toFixed(3)}`);
  }
});

test('해가 진 뒤 땅은 밤의 밝기까지 한 방향으로만 바뀐다', () => {
  for (const above of [false, true]) for (const evening of [true, false]) {
    const at = [];
    for (let minute = evening ? 1150 : 360; evening ? minute <= 1215 : minute >= 300; minute += evening ? 1 : -1) at.push(onGround(sunLight({ day: 225, minute }, { above })));
    const way = Math.sign(at.at(-1) - at[0]);
    for (let i = 1; i < at.length; i++) assert.ok((at[i] - at[i - 1]) * way >= -.03 * at[i], `${above ? '위' : '땅'} ${evening ? '저녁' : '새벽'} ${i}분: ${at[i - 1].toFixed(3)} → ${at[i].toFixed(3)}`);
  }
});

test('처음 여는 19:10의 땅과 위에서 본 빛은 하늘빛 세기를 그대로 둔다', () => {
  assert.equal(sunLight(flightClock).sky.intensity.toFixed(4), '1.4218');
  assert.equal(sunLight(flightClock, { above: true }).sky.intensity.toFixed(4), '1.2326');
});

test('비행과 탐색은 같은 시각에도 반사하는 하늘을 따로 그린다', () => {
  for (const minute of [420, 780, 1150, 1230]) {
    const clock = { day: 225, minute };
    assert.notEqual(flightLight(clock).key, sunLight(clock, { above: true }).key);
    assert.notEqual(flightLight(clock).key, sunLight(clock).key);
  }
});
