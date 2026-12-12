import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { airshipPanel, bannerPanel, testCreative } from './ads/catalog.js';
import { skyAdsEnabled } from './ads/enabled.js';
import { exposureGate, limits, meets } from './ads/exposure.js';
import { readSkyModels } from './ads/models.js';
import { planOrbit, planRacetrack, stepOrbit, stepRoute } from './ads/routes.js';

const query = text => new URLSearchParams(text);

test('하늘 광고는 서울에서 ads=1이거나 도시 설정이 켜졌을 때만 켠다', () => {
  assert.equal(skyAdsEnabled({ id: 'gwangju' }, query('ads=1')), false);
  assert.equal(skyAdsEnabled({ id: 'gwangju', ads: true }, query('')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('ads=0')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('ads=1')), true);
  assert.equal(skyAdsEnabled({ id: 'seoul', ads: true }, query('')), true);
  assert.equal(skyAdsEnabled(undefined, query('ads=1')), false);
});

test('업체별 비행선 판과 플래카드 크기, 시험 소재와 토큰', () => {
  assert.deepEqual(airshipPanel.metamoa, [39, 15]);
  assert.deepEqual(airshipPanel.targetpick, [64, 10]);
  assert.deepEqual(bannerPanel, [27.4, 9.1]);
  const a = testCreative('/game-map/', 'airship', 'metamoa'), b = testCreative('/game-map/', 'airship', 'targetpick'), c = testCreative('/game-map/', 'banner');
  assert.equal(a.src, '/game-map/ads/test-metamoa-2.6x1.svg');
  assert.deepEqual(a.panel, [39, 15]);
  assert.deepEqual(b.panel, [64, 10]);
  assert.deepEqual(c.panel, [27.4, 9.1]);
  assert.equal(new Set([a.token, b.token, c.token]).size, 3);
  assert.throws(() => testCreative('/', 'airship', 'unknown'));
  // 시험 소재 파일이 저장소에 있다.
  for (const creative of [a, b, c]) assert.match(readFileSync(new URL('../public/' + creative.src.slice('/game-map/'.length), import.meta.url), 'utf8'), /^<svg /u);
});

test('정한 거리에서 광고 면을 정면으로 보면 화면 1.5%를 넘는다(세로 390×574, 세로 시야각 57°)', () => {
  const share = ([w, h], d) => w * h / ((2 * d * Math.tan(28.5 * Math.PI / 180)) ** 2 * 390 / 574);
  assert(share(airshipPanel.metamoa, 180) > limits.screen);
  assert(share(airshipPanel.targetpick, 180) > limits.screen);
  assert(share(bannerPanel, 120) > limits.screen);
  // 그림 한 장이 판의 41%인 배치(26.1×10m)는 180m에서 모자란다.
  assert(share([26.1, 10], 180) < limits.screen);
});

test('경기장형 길: 가까운 다리는 카메라 앞을 곧게 가로지르고 일정 속도로 경유점을 돈다', () => {
  const frame = { anchor: [100, 300, -50], flat: [0, -1], rightward: [1, 0] };
  const route = planRacetrack(frame, { reach: 188, depth: 200, speed: 15 });
  assert.deepEqual([route.x, route.z], [-88, -50]);
  assert.deepEqual(route.waypoints, [[288, -50], [288, -250], [-88, -250], [-88, -50]]);
  let travelled = 0, previous = [route.x, route.z];
  // 가까운 다리 376m를 15m/s로 약 25초에 지난다. 닿은 다음 걸음에 다음 경유점으로 바꾼다(DuskSortie와 같다).
  for (let i = 0; i < 26 * 60 && route.x < 288; i++) {
    const at = stepRoute(route, 1 / 60);
    assert.equal(at.z, -50);
    travelled += Math.hypot(at.x - previous[0], at.z - previous[1]);
    previous = [at.x, at.z];
  }
  assert(Math.abs(travelled - 376) < .01);
  assert.equal(route.next, 0);
  stepRoute(route, 1 / 60);
  assert.equal(route.next, 1);
  // DuskSortie 방향각: 전방 = (−sin yaw, −cos yaw). 가까운 다리에서는 +x(화면 오른쪽).
  const near = planRacetrack(frame, { reach: 188, depth: 200, speed: 15 });
  assert(Math.abs(-Math.sin(near.yaw) - 1) < 1e-9);
});

test('원 선회: 가장 가까운 호가 기준점을 지나고 일정 속도로 화면 오른쪽으로 돈다', () => {
  const frame = { anchor: [0, 250, -180], flat: [0, -1], rightward: [1, 0] };
  const orbit = planOrbit(frame, { radius: 150, speed: 12, reach: 205 });
  assert.deepEqual(orbit.centre, [0, -330]);
  const a0 = Math.atan2(-180 + 330, 0);
  assert(Math.abs(orbit.angle - (a0 - orbit.sense * 205 / 150)) < 1e-9);
  const xs = [];
  let previous = stepOrbit(orbit, 0);
  for (let i = 0; i < 60; i++) {
    const at = stepOrbit(orbit, .1);
    assert(Math.abs(Math.hypot(at.x - previous.x, at.z - previous.z) - 1.2) < .01);
    xs.push(at.x);
    previous = at;
  }
  assert(xs.every((x, i) => !i || x > xs[i - 1]));
  // 지나가는 호의 가운데에서 원은 기준점을 지난다.
  const probe = planOrbit(frame, { radius: 150, speed: 12, reach: 0 });
  const at = stepOrbit(probe, 0);
  assert(Math.abs(at.x) < 1e-9 && Math.abs(at.z + 180) < 1e-9);
});

test('노출: 기준을 2초 연속 채우면 한 건, 놓치면 처음부터, 토큰 하나에 한 건', () => {
  const good = { screenShare: .02, creativeShare: .8, angleDegrees: 20 }, recorded = [];
  assert(meets(good));
  assert(!meets({ ...good, screenShare: .014 }));
  assert(!meets({ ...good, creativeShare: .49 }));
  assert(!meets({ ...good, angleDegrees: 56 }));
  const gate = exposureGate({ token: 't1', provider: 'metamoa', slot: 'airship' }, entry => recorded.push(entry));
  for (let t = 0; t <= 1800; t += 200) gate.update(t, good, true);
  gate.update(2000, { ...good, creativeShare: .3 }, true);
  assert.equal(recorded.length, 0);
  for (let t = 2200; t <= 4200; t += 200) gate.update(t, good, true);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].continuousMs, 2000);
  for (let t = 4400; t <= 9000; t += 200) gate.update(t, good, true);
  assert.equal(recorded.length, 1);
  const hidden = exposureGate({ token: 't2' }, entry => recorded.push(entry));
  for (let t = 0; t <= 4000; t += 200) hidden.update(t, good, false);
  assert.equal(recorded.length, 1);
});

test('DuskSortie 모형 파일: L 30과 C-130J의 근거리·원거리, m 단위 크기', () => {
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { header, models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(header.source.repository, 'DuskSortie');
  assert.match(header.source.commit, /^[0-9a-f]{7,}$/u);
  assert.deepEqual(models.airship.lods.map(lod => lod.detail), ['near', 'far']);
  const length = lod => lod.bounds[5] - lod.bounds[2];
  assert(Math.abs(length(models.airship.lods[0]) - 198) < 1);
  assert(Math.abs(length(models.transport.lods[0]) - 29.8) < .5);
  for (const model of Object.values(models)) for (const lod of model.lods) {
    assert.equal(lod.position.length, lod.vertices * 3);
    assert(lod.index.every(i => i < lod.vertices));
    assert(lod.triangles > 1000 && lod.triangles < 6000);
  }
});
