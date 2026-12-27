// 정본: [해의 길](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
// 하루 1440분을 훑어 이웃한 두 분 사이에 빛이 튀지 않는지, 첫 화면과 탐색이 서로의 빛을 남기지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Vector3 } from 'three';
import { balanceMapDusk, sunLight } from './lighting.js';
import { sunAt } from './sun-path.js';
import { flightClock } from './mapped/flight-clock.js';
import { riverSky } from './world-real/sky.js';
import { settleMist } from './world-real/film.js';
import { lightWater } from './world-real/water.js';
import { landingLight } from './world-real/landing-light.js';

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
const lights = { '땅에서 본 빛': clock => sunLight(clock), '위에서 본 빛': clock => sunLight(clock, { above: true }) };

test('강의 노을은 이웃한 두 분 사이에 20분의 1 넘게 바뀌지 않는다', () => {
  for (const [name, light] of Object.entries(lights)) for (const [a, b, when] of minutes(light)) {
    assert.ok(Math.abs(a.waterDusk - b.waterDusk) <= .05, `${name} ${when}: ${a.waterDusk.toFixed(3)} → ${b.waterDusk.toFixed(3)}`);
  }
});

test('땅의 밝기는 이웃한 두 분 사이에 12분의 1 넘게 바뀌지 않는다', () => {
  for (const [name, light] of Object.entries(lights)) for (const [a, b, when] of minutes(light)) {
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

test('내려오는 동안 빛은 위에서 본 빛에서 착지한 곳의 빛까지 이어진다', () => {
  const frames = 132, ease = part => part * part * (3 - 2 * part);
  for (const minute of [420, 780, 1150, 1230]) for (const above of [true, false]) {
    const clock = { day: 225, minute }, flight = sunLight(clock, { above: true }), landed = sunLight(clock, { above });
    balanceMapDusk(flight);
    balanceMapDusk(landed);
    let before = onGround(flight);
    const whole = Math.abs(onGround(landed) - before);
    for (let frame = 0; frame <= frames; frame++) {
      const light = landingLight(flight, landed, ease(frame / frames)), now = onGround(light);
      assert.equal(light.key, flight.key);
      assert.ok(Math.abs(now - before) <= Math.max(.02 * whole, .012 * now), `${minute}분 ${frame}장: ${before.toFixed(3)} → ${now.toFixed(3)}`);
      before = now;
    }
    const end = landingLight(flight, landed, 1);
    for (const key of ['exposure', 'fog', 'cloud', 'water', 'shadow', 'waterDusk']) assert.deepEqual(end[key], landed[key], key);
    assert.deepEqual(end.sun, landed.sun);
    assert.deepEqual(end.air, landed.air);
    for (const key of ['color', 'ground', 'intensity', 'reflect', 'gradient']) assert.deepEqual(end.sky[key], landed.sky[key], key);
  }
});

test('하늘과 물에 비친 해는 지평선까지 내려가고 그림자를 만드는 빛은 10°에 머문다', () => {
  const sky = riverSky(), water = Object.fromEntries(['sun', 'sunColor', 'skyTop', 'skyLow', 'fogColor', 'color', 'waterDusk', 'softDusk'].map(name => [name, { value: name === 'sun' ? new Vector3() : new Color() }]));
  const height = direction => Math.asin(direction.y) * 180 / Math.PI;
  for (const day of days) for (let minute = 0; minute < 1440; minute += 5) {
    const profile = sunLight({ day, minute }), { altitude } = sunAt(day, minute);
    sky.light(profile);
    lightWater(water, profile, true);
    const wanted = altitude < -4 ? 38 : altitude;
    for (const seen of [sky.mesh.material.uniforms.sunDirection.value, water.sun.value]) assert.ok(Math.abs(height(seen) - wanted) < 1e-6, `${day}일 ${minute}분: ${height(seen)} ≠ ${wanted}`);
    assert.ok(profile.sun.height >= 9.99);
  }
});

test('안개 바닥은 달리는 동안 땅을 따라오고 한 장면에 튀지 않는다', () => {
  // 20m/s로 100m를 달려 30m를 오르고 다시 평지를 달린다.
  const ground = x => 30 * Math.min(1, Math.max(0, (x - 40) / 100));
  let floor = ground(0), widest = 0;
  for (let frame = 1; frame <= 60 * 12; frame++) {
    const next = settleMist(floor, ground(frame / 60 * 20), 1 / 60);
    widest = Math.max(widest, Math.abs(next - floor));
    assert.ok(Math.abs(next - ground(frame / 60 * 20)) < 3, `${frame}번째 장면에 ${Math.abs(next - ground(frame / 60 * 20)).toFixed(1)}m 뒤처졌다`);
    floor = next;
  }
  assert.ok(widest < .11, `한 장면에 ${widest.toFixed(3)}m`);
  assert.ok(Math.abs(floor - 30) < .1);
  assert.equal(settleMist(20, 130, 1 / 60), 130);
});
