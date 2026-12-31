import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { indoors, regionLight, sunLight } from './lighting.js';
import { clockAfter, clockText, partOfDay, sunAt } from './sun-path.js';

const winter = 354, summer = 172;
const rgb = text => [1, 3, 5].map(at => parseInt(text.slice(at, at + 2), 16));

test('the running clock passes midnight into the day after, and the last day of the year into the first', () => {
  assert.deepEqual(clockAfter({ day: 12, minute: 600 }, 10.5), { day: 12, minute: 610.5 });
  assert.deepEqual(clockAfter({ day: 12, minute: 1435 }, 10), { day: 13, minute: 5 });
  assert.deepEqual(clockAfter({ day: 365, minute: 1439 }, 1), { day: 1, minute: 0 });
  assert.deepEqual(clockAfter({ day: 1, minute: 5 }, -10), { day: 365, minute: 1435 });
  // Four hours a second for a minute of real time is ten days.
  let clock = { day: 360, minute: 0 };
  for (let frame = 0; frame < 3600; frame++) clock = clockAfter(clock, 240 / 60);
  assert.equal(clock.day, 5);
  assert.ok(Math.abs(clock.minute) < 1e-6);
});

test('the bar writes the minute and the part of the day', () => {
  assert.deepEqual([0, 65, 830.6, 1439.99, 1440].map(clockText), ['00:00', '01:05', '13:50', '23:59', '00:00']);
  const parts = day => [2, 5, 8, 13, 16, 22].map(hour => partOfDay({ day, minute: hour * 60 }));
  assert.deepEqual(parts(winter), ['밤', '새벽', '아침', '낮', '오후', '밤']);
  assert.deepEqual(parts(summer), ['밤', '새벽', '아침', '낮', '오후', '밤']);
  assert.equal(partOfDay({ day: winter, minute: 17 * 60 }), '저녁');
  assert.equal(partOfDay({ day: summer, minute: 19 * 60 + 40 }), '저녁');
});

test('through a whole day the light goes from minute to minute without a jump', () => {
  for (const day of [winter, summer, 98]) for (const above of [false, true]) {
    let before = sunLight({ day, minute: 0 }, { above });
    const full = Math.max(...Array.from({ length: 24 }, (_, hour) => sunLight({ day, minute: hour * 60 }, { above }).sun.intensity));
    for (let minute = 1; minute <= 1440; minute++) {
      const now = sunLight(clockAfter({ day, minute: 0 }, minute), { above }), at = `${day} ${above} ${clockText(minute)}`;
      for (const name of ['glow', 'pools', 'exposure', 'full', 'shadow']) assert.ok(Math.abs(now[name] - before[name]) < (name === 'glow' ? .14 : .09), `${at} ${name} ${before[name]} → ${now[name]}`);
      for (const name of ['fog', 'cloud', 'water']) rgb(now[name]).forEach((value, i) => assert.ok(Math.abs(value - rgb(before[name])[i]) < 12, `${at} ${name}`));
      assert.ok(Math.abs(now.sky.intensity - before.sky.intensity) < .8, `${at} sky ${before.sky.intensity} → ${now.sky.intensity}`);
      // What the sun and the moon throw on the ground, as a vector: it may turn only where there is none of it.
      const thrown = ({ sun }) => sun.position.flatMap(axis => rgb(sun.color).map(value => axis * value / 255 * sun.intensity / full));
      const a = thrown(now), b = thrown(before);
      assert.ok(Math.hypot(...a.map((value, i) => value - b[i])) < .16, `${at} sun`);
      before = now;
    }
  }
});

test('lamps and windows come up in the evening and go out in the morning, and the four named lights keep theirs', () => {
  const { noon } = sunAt(winter, 720), glow = minute => sunLight({ day: winter, minute }).glow;
  assert.equal(glow(noon), 0);
  assert.equal(glow(0), 1);
  const evening = Array.from({ length: 300 }, (_, i) => glow(900 + i)), morning = Array.from({ length: 200 }, (_, i) => glow(360 + i));
  assert.ok(evening.every((value, i) => !i || value >= evening[i - 1]) && evening.some(value => value > .2 && value < .8));
  assert.ok(morning.every((value, i) => !i || value <= morning[i - 1]) && morning.some(value => value > .2 && value < .8));
  assert.deepEqual(['dawn', 'day', 'dusk', 'night'].map(name => regionLight(name)).map(({ glow, pools }) => [glow, pools]), [[0, 0], [0, 0], [1, .31], [1, 1]]);
  assert.deepEqual([indoors({ glow: 0 }), indoors({ glow: 0, lit: .5 }), indoors({ glow: 0, lit: .375 }), indoors({ glow: 1, lit: 0 })], [0, 0, .55, 1]);
});

test('the bar leaves the space bar to the main gun in the battle and carries its license', () => {
  const source = readFileSync(new URL('./mapped/timeline.js', import.meta.url), 'utf8');
  assert.match(source, /addEventListener\('keydown'[\s\S]*?if \(!spaceToPlay \|\|[^\n]*event.code !== 'Space'[^\n]*\) return;/);
  assert.match(readFileSync(new URL('./battle/on-page/page.js', import.meta.url), 'utf8'), /spaceToPlay: false/);
  assert.match(source, /setMode\(on\) \{\s*battle = on;/);
  assert.match(source, /MIT License\s+Copyright \(c\) 2026 fifteenmania[\s\S]+WITHOUT WARRANTY OF ANY KIND/);
});
