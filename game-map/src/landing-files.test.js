// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tileFrame } from './mapped/tile-index.js';
import { epsg5186 } from './mapped/tile-index.js';
import { landingFiles, landingFocus } from './world-real/landing-files.js';
import { flightPeriod, makeFlyover } from './world-real/flyover.js';

const [east, north] = epsg5186(126.986, 37.525), size = 960;
const grid = { size, west: east - 20 * size, north: north + 20 * size }, tiles = {};
for (let e = 0; e < 40; e++) for (let s = 0; s < 40; s++) tiles[e + '_' + s] = {};
const index = { grid, tiles, regions: { here: [east, north] } }, frame = tileFrame(index, 'here');
const around = (seconds, reach) => {
  const flight = makeFlyover(frame);
  flight.at(seconds);
  const { x, z } = landingFocus(flight, frame, index);
  return frame.around(x, z, reach).map(({ id }) => id);
};

test('첫 로딩은 처음 10초 안에 탐색을 눌러 내려앉을 자리를 모두 받는다', async () => {
  const got = new Set(), follow = landingFiles({ frame, index, reach: 820, receive: async id => { assert.ok(!got.has(id)); got.add(id); } });
  let steps = 0;
  await follow(0, { progress: () => steps++ });
  for (let t = 0; t <= 10; t += .5) for (const id of around(t, 820)) assert.ok(got.has(id), t + '초의 ' + id);
  assert.equal(steps, got.size);
});

test('비행 한 바퀴 어느 때 눌러도 그 자리의 파일이 이미 있고, 같은 조각을 두 번 받지 않는다', async () => {
  const got = new Set(), follow = landingFiles({ frame, index, reach: 820, receive: async id => { assert.ok(!got.has(id)); got.add(id); } });
  await follow(0);
  for (let t = 0; t < flightPeriod + 5; t += .5) {
    for (const id of around(t % flightPeriod, 820)) assert.ok(got.has(id), t + '초의 ' + id);
    await follow(t);
  }
});

test('못 받은 조각은 다시 받고, 멈추라고 하면 새 조각을 시작하지 않는다', async () => {
  let fail = true, asked = 0, stop = false;
  const errors = [], follow = landingFiles({ frame, index, reach: 440, report: error => errors.push(error), receive: async () => { asked++; if (fail) throw new Error('끊김'); } });
  await follow(0);
  const first = asked;
  assert.ok(first > 0 && errors.length === first);
  fail = false; stop = true;
  await follow(0, { stopped: () => stop });
  assert.equal(asked, first);
  stop = false;
  await follow(0, { stopped: () => stop });
  assert.equal(asked, 2 * first);
});

test('첫 화면의 로딩이 착지 자리의 파일까지 기다린다', () => {
  const source = readFileSync(new URL('./world-real/map.js', import.meta.url), 'utf8');
  assert.match(source, /Promise\.all\(\[entryAssets, geometry\(\), world\.launchReady\(\), world\.receiveLanding\(0, \{ progress \}\)\]\)/);
});
