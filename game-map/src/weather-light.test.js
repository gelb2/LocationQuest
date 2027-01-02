// 정본: design/LIGHTING-EFFECTS-CANON.md#날씨의-빛
import assert from 'node:assert/strict';
import test from 'node:test';
import { profiles, regionLight, sunLight } from './lighting.js';
import { setSky, skyNow, onSky, weathers } from './world-real/sky-state.js';
import { greyed, weathered } from './world-real/weather-light.js';

const luminance = hex => [1, 3, 5].reduce((sum, at, i) => { const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255; return sum + [.2126, .7152, .0722][i] * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4); }, 0);
const clocks = [sunLight({ day: 98, minute: 720 }), sunLight({ day: 98, minute: 1300 }), regionLight('day'), regionLight('night'), regionLight('dusk', { above: true })];

test('맑음은 받은 빛 그대로이고, 흐림과 비는 사본에만 얹는다', () => {
  const kept = JSON.stringify(profiles);
  for (const profile of clocks) {
    const before = JSON.stringify(profile);
    assert.equal(weathered(profile, 'clear'), profile);
    for (const sky of ['cloudy', 'rain']) {
      const out = weathered(profile, sky);
      assert.ok(out.sun.intensity < profile.sun.intensity);
      assert.ok(out.air.density > profile.air.density && out.air.far < profile.air.far);
      assert.ok(out.overcast > 0);
    }
    assert.ok(weathered(profile, 'rain').air.wet >= .75);
    assert.equal(JSON.stringify(profile), before);
  }
  assert.equal(JSON.stringify(profiles), kept);
});

test('회색으로 옮겨도 밝기는 같고, 밤의 하늘빛은 밝아지지 않는다', () => {
  for (const hex of ['#b4c6c7', '#2f70b8', '#ff9c57', '#000000', '#ffffff']) assert.ok(Math.abs(luminance(greyed(hex, .7)) - luminance(hex)) < .01, hex);
  const night = regionLight('night');
  for (const sky of ['cloudy', 'rain']) {
    const out = weathered(night, sky);
    assert.equal(out.sky.intensity, night.sky.intensity);
    assert.ok(luminance(out.fog) <= luminance(night.fog) + .005);
  }
});

test('하늘을 비추는 그림은 날씨마다 다시 그린다', () => {
  const noon = clocks[0];
  assert.equal(new Set(weathers.map(sky => weathered(noon, sky).key)).size, 3);
});

test('날씨는 고를 때만 알리고, 전투 화면은 맑다', t => {
  const heard = [], stop = onSky(value => heard.push(value)), before = globalThis.document;
  t.after(() => { stop(); setSky('clear'); globalThis.document = before; });
  assert.equal(skyNow(), 'clear');
  setSky('rain'); setSky('rain'); setSky('눈보라');
  assert.deepEqual([heard, skyNow()], [['rain'], 'rain']);
  globalThis.document = { body: { hasAttribute: name => name === 'data-battle' } };
  assert.equal(skyNow(), 'clear');
});
