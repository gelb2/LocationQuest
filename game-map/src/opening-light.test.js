// 정본: [해의 길](../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
import assert from 'node:assert/strict';
import test from 'node:test';
import { flightClock, openingLight } from './mapped/flight-clock.js';
import { balanceMapDusk, sunLight } from './lighting.js';
import { clockAfter, clockFor, clockText, dayTimeOf } from './sun-path.js';

const open = (query, today = { day: 355, minute: 135 }) => openingLight(new URLSearchParams(query), today);

test('탐색과 전투는 도시와 현재 시각에 관계없이 첫 비행과 같은 노을에 연다', () => {
  for (const city of ['seoul', 'gwangju']) for (const mode of ['view=2d', 'view=3d', 'battle=1']) {
    const query = 'city=' + city + '&' + mode;
    for (const today of [{ day: 1, minute: 0 }, { day: 225, minute: 750 }, { day: 365, minute: 1439 }]) {
      const { clock } = open(query, today);
      assert.deepEqual(clock, flightClock);
      assert.equal(clockText(clock.minute), '19:10');
      assert.equal(dayTimeOf(clock), 'dusk');
    }
  }
});

test('주소가 시각과 날을 지정하면 그 값을 쓰고 잘못된 시각은 기본값으로 연다', () => {
  for (const name of ['dawn', 'day', 'dusk', 'night']) {
    assert.deepEqual(open('light=' + name), { named: name, clock: clockFor(name, 355) });
  }
  assert.deepEqual(open('clock=00:00&light=day'), { clock: { day: 355, minute: 0 } });
  assert.deepEqual(open('clock=13:51&date=1-1'), { clock: { day: 1, minute: 831 } });
  assert.deepEqual(open('date=1-1'), { clock: { day: 1, minute: 1150 } });
  assert.deepEqual(open('light=unknown&clock=26:00'), { clock: flightClock });
});

test('타임랩스와 사용자가 옮긴 시각은 다음 열기의 기본값을 바꾸지 않는다', () => {
  const { clock } = open('');
  clock.minute = 725;
  assert.equal(clockAfter(clock, 10).minute, 735);
  assert.equal(open('').clock.minute, 1150);
  assert.equal(flightClock.minute, 1150);
});

test('지도 노을의 하늘빛과 햇빛 색을 보정하고 낮과 밤의 빛을 유지한다', () => {
  const dusk = sunLight(flightClock);
  const { color, intensity } = dusk.sun, sky = dusk.sky.intensity;
  balanceMapDusk(dusk);
  assert.notEqual(dusk.sun.color, color);
  assert.equal(dusk.sun.intensity, intensity);
  assert.equal(dusk.sky.intensity, sky + .18);
  for (const minute of [540, 831, 1260]) {
    const when = { day: flightClock.day, minute }, profile = sunLight(when);
    balanceMapDusk(profile);
    assert.deepEqual(profile, sunLight(when));
  }
});

test('화면을 새로 여는 주소에 적은 시각은 그대로 다시 열린다', async () => {
  const { withClock } = await import('./mapped/flight-clock.js');
  const address = withClock('?city=seoul&view=3d&light=night', { day: 347, minute: 831.6 });
  assert.equal(address.get('clock'), '13:51');
  assert.equal(address.get('date'), '12-13');
  assert.equal(address.get('city'), 'seoul');
  assert.deepEqual(openingLight(address).clock, { day: 347, minute: 831 });
  for (const clock of [{ day: 1, minute: 0 }, { day: 365, minute: 1439 }, { day: 60, minute: 65 }])
    assert.deepEqual(openingLight(withClock('', clock)).clock, clock);
});

test('뒤에 둔 3D 지도로 돌아오면 2D 지도에서 고른 시각의 빛을 넣는다', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  const back = source.match(/parked=null;\n([\s\S]*?)return renderer;/)[1], lit = [];
  const { wake } = await import('./mapped/one-mode.js');
  const run = new (async () => {}).constructor('wake', 'mode', 'renderer', 'sun', 'there', 'stops', 'keep', 'printStops', 'let stopButtons;' + back);
  await run(wake, '3d', { light: clock => lit.push(clock), suspend: off => lit.push(off) }, view => view + ' 21:00', undefined, { replaceChildren() {} }, true, () => {});
  assert.deepEqual(lit, ['3d 21:00', false]);
});
