import assert from 'node:assert/strict';
import test from 'node:test';
import { profiles, sunLight } from './lighting.js';
import { dayTimes } from './mapped/day-time.js';
import { clockFor, clockNow, dayTimeOf, readDay, readMinute, sceneDirection, skies, skyOver, sunAt } from './sun-path.js';

const near = (value, expected, within, label) => assert.ok(Math.abs(value - expected) <= within, `${label}: ${value} not within ${within} of ${expected}`);

test('the sun over Seoul rises, stands and sets where the almanac puts it', () => {
  // KASI almanac for Seoul: 21 June rise 05:11, set 19:57, noon height 75.9°; 22 December rise 07:43, set 17:17, noon height 29.0°.
  const june = sunAt(172, 720), december = sunAt(356, 720);
  near(june.rise, 5 * 60 + 11, 3, 'June rise');
  near(june.set, 19 * 60 + 57, 3, 'June set');
  near(sunAt(172, june.noon).altitude, 75.9, .3, 'June noon height');
  near(december.rise, 7 * 60 + 43, 3, 'December rise');
  near(december.set, 17 * 60 + 17, 3, 'December set');
  near(sunAt(356, december.noon).altitude, 29.0, .3, 'December noon height');
  // Morning sun in the east, noon sun due south, evening sun in the west.
  near(sunAt(80, 8 * 60).azimuth, 105, 15, 'March morning bearing');
  near(sunAt(80, sunAt(80, 720).noon).azimuth, 180, 1, 'noon bearing');
  assert.ok(sunAt(80, 17 * 60).azimuth > 230);
});

test('광주를 열면 광주의 해를 따르고, 서울의 값은 그대로다', () => {
  const before = sunAt(347, 720);
  skyOver('gwangju');
  const at = time => dayTimeOf(clockNow(new Date(time + ':00+09:00')));
  assert.deepEqual(sunAt(347, 720), sunAt(347, 720, skies.gwangju));
  assert.notDeepEqual(sunAt(347, 720), before);
  assert.deepEqual(['2026-12-05T03:00', '2026-12-05T08:30', '2026-12-05T12:30', '2026-12-05T16:50', '2026-12-05T21:00'].map(at), ['night', 'dawn', 'day', 'dusk', 'night']);
  assert.deepEqual(['2026-06-21T05:40', '2026-06-21T10:00', '2026-06-21T19:20', '2026-06-21T23:00'].map(at), ['dawn', 'day', 'dusk', 'night']);
  assert.deepEqual(Object.keys(dayTimes), Object.keys(profiles.region));
  skyOver('seoul');
  assert.deepEqual(sunAt(347, 720), before);
});

test('one minute of the clock moves the sun about a quarter degree', () => {
  for (const minute of [8 * 60, 12 * 60, 16 * 60]) {
    const a = sunAt(98, minute), b = sunAt(98, minute + 1);
    const step = Math.acos(sceneDirection(a.azimuth, a.altitude).reduce((sum, value, index) => sum + value * sceneDirection(b.azimuth, b.altitude)[index], 0)) * 180 / Math.PI;
    near(step, .25, .05, `step at ${minute}`);
  }
});

test('the scene direction puts east on +x, south on +z and up on +y', () => {
  const [ex, , ez] = sceneDirection(90, 0), [sx, , sz] = sceneDirection(180, 0), [, uy] = sceneDirection(0, 90);
  near(ex, 1, 1e-9, 'east'); near(ez, 0, 1e-9, 'east z');
  near(sx, 0, 1e-9, 'south x'); near(sz, 1, 1e-9, 'south');
  near(uy, 1, 1e-9, 'up');
});

test('each named light has a minute that shows it, in summer and in winter', () => {
  for (const day of [15, 98, 182, 290, 347]) for (const name of Object.keys(dayTimes)) assert.equal(dayTimeOf(clockFor(name, day)), name, `${name} on day ${day}`);
});

test('the clock light lights lamps after sunset, mixes the presets and keeps the sun out of the ground', () => {
  const day = 347;
  for (let minute = 0; minute < 1440; minute += 7) {
    const clock = { day, minute }, profile = sunLight(clock), name = dayTimeOf(clock);
    assert.equal(profile.lamps, name === 'dusk' || name === 'night', `${minute}`);
    assert.ok(profile.sun.height >= 9.99, `${minute}: ${profile.sun.height}`);
    near(Math.hypot(...profile.sun.position), 1, 1e-9, 'unit sun');
    assert.match(profile.fog, /^#[0-9a-f]{6}$/);
    assert.ok(profile.sun.intensity > 0 && profile.exposure > 0);
  }
  // Every camera sees the same sun: a world direction, not one turned to the look.
  assert.deepEqual(sunLight({ day, minute: 840 }).sun.position, sunLight({ day, minute: 840 }).sun.position);
  // A mirrored sky per 2° of sun height: the minutes of a quiet afternoon share it.
  assert.equal(sunLight({ day, minute: 840 }).key, sunLight({ day, minute: 841 }).key);
});

test('the clock reads Korean time and the address forms', () => {
  assert.deepEqual(clockNow(new Date('2026-12-13T15:22:00+09:00')), { day: 347, minute: 15 * 60 + 22 });
  assert.deepEqual(clockNow(new Date('2026-01-01T00:05:00+09:00')), { day: 1, minute: 5 });
  assert.equal(readMinute('13:51'), 831);
  assert.equal(readMinute('0630'), 390);
  assert.equal(readMinute('25:00'), undefined);
  assert.equal(readDay('12-13'), 347);
  assert.equal(readDay('04-08'), 98);
  assert.equal(readDay('x'), undefined);
});

test('the shadow filter finds three.js PCF taps to replace and leaves no Vogel taps in the sun shadow', async () => {
  const THREE = await import('three');
  await import('./world-real/shadow-filter.js');
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, start = chunk.indexOf('float getShadow( sampler2DShadow');
  const body = chunk.slice(start, chunk.indexOf('return mix', start));
  assert.ok(start > 0);
  assert.match(body, /SHADOW_TAP\( high \)/);
  assert.doesNotMatch(body, /vogelDiskSample/);
  assert.match(body, /dFdx\( shadowCoord\.xyz \)/);
});
