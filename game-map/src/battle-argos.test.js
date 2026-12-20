import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import source from './battle/argos-places.json' with { type: 'json' };
import { argosPlans, editStops, nextPlan, withFinal } from './battle/argos-plans.js';
import { argosLaps, argosRun, insidePlace, routeDeviation, scanDurationMs } from './battle/argos-run.js';
import { euljiro, orderByRoad, sillim } from './battle/argos-order.js';
import { decodeRoads } from './battle/navigation-data.js';
import { cityGraph, cityRoute, routeToRadius } from './battle/navigation-graph.js';
import { mapItinerary } from './battle/navigation-map-places.js';
import { epsg5186 } from './mapped/tile-index.js';

const ids = stops => stops.map(stop => stop.id);
const fixture = argosPlans({ point: (x, z) => [x, z] });

test('장소에는 허용한 여섯 칸만 있고 서울의 세 길은 신림동에서 끝난다', () => {
  assert.equal(source.length, 12);
  for (const row of source) assert.deepEqual(Object.keys(row), ['id', 'name', 'district', 'tier', 'coords', 'radiusM']);
  const [short, middle, long] = fixture.plans.map(plan => ids(plan.stops));
  assert.deepEqual(short, [euljiro, 'hongdae_daeheung', sillim]);
  assert.deepEqual(middle, [euljiro, 'sinchon_yonsei_univ', 'hongdae_daeheung', 'han_river_park', sillim]);
  assert.equal(long[0], euljiro);
  assert.equal(long.at(-1), sillim);
  assert.deepEqual(new Set(long), new Set(ids(fixture.candidates)));
  assert.equal(mapItinerary('동교동', fixture.plans[1].stops.slice(1), () => '다른 동', 14200, true),
    '동교동 → 신촌 → 홍대·대흥 → 한강공원 → 신림동 14.2km');
});

test('저장소의 서울 도로망에서 세 길이 이어지고 긴 길의 최적화 순서를 재현한다', () => {
  const zipped = readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url));
  assert.ok(zipped.length <= 1_000_000);
  const raw = decodeRoads(gunzipSync(zipped)), net = cityGraph(raw), [west, north] = raw.grid;
  const { candidates, plans } = argosPlans({ point(lon, lat) {
    const [x, y] = epsg5186(lon, lat);
    return [x - west, north - y];
  } });
  const metres = new Map();
  const key = (a, b) => a < b ? a + '/' + b : b + '/' + a;
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    const a = candidates[i], b = candidates[j], path = cityRoute(net, a.at, b.at);
    assert.ok(path?.length > 1, a.name + ' → ' + b.name);
    assert.ok(Math.hypot(path.at(-1)[0] - b.at[0], path.at(-1)[1] - b.at[1]) < b.radiusM);
    metres.set(key(a.id, b.id), path.reduce((sum, p, k) => k ? sum + Math.hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1]) : sum, 0));
  }
  const distance = (a, b) => metres.get(key(a, b));
  assert.deepEqual(orderByRoad(ids(candidates), distance), ids(plans[2].stops));
  const lengths = plans.map(({ stops }) => stops.reduce((sum, stop, i) => i ? sum + distance(stops[i - 1].id, stop.id) : sum, 0));
  assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2]);
});

test('지나가는 곳은 도로에서 반경에 처음 닿는 곳까지 잇는다', () => {
  assert.deepEqual(routeToRadius([[0, 0], [100, 0], [200, 0]], [0, 0], [94, 0], 30), [[0, 0], [65, 0]]);
  assert.deepEqual(routeToRadius([[0, 0], [100, 0]], [30, 0], [40, 0], 30), [[30, 0]]);
  assert.deepEqual(routeToRadius([[0, 0], [100, 0]], [0, 0], [50, 10], 40).at(-1).map(Math.round), [12, 0]);
  assert.equal(routeDeviation([[0, 0], [50, 0], [50, 60]], 1, 17, 15), 15);
});

test('경유지 추가·삭제·순서 변경을 해도 신림동을 맨 뒤에 둔다', () => {
  const { final, plans } = fixture, [a, b] = plans[0].stops;
  const c = { at: [3, 4], name: '직접 찍은 곳' };
  const stops = withFinal([a, final, b, a, c], final);
  assert.deepEqual(stops, [a, b, c, final]);
  assert.deepEqual(editStops(stops, 0, 1), [b, a, c, final]);
  assert.deepEqual(editStops(stops, 0, 3), [b, c, a, final]);
  assert.deepEqual(editStops(stops, 1, -1), [a, c, final]);
  assert.deepEqual(editStops(stops, 2, -1, [5, 6]), [a, b, { at: [5, 6], name: '' }, final]);
  assert.equal(editStops(stops, 3, -1), stops);
  assert.deepEqual(withFinal([], final), [final]);
});

test('다음 바퀴는 들르지 않은 곳이 많은 길을 우선한다', () => {
  const { plans, candidates } = fixture;
  const visited = Object.fromEntries(plans[1].stops.map(stop => [stop.id, 1]));
  assert.equal(nextPlan(plans, visited, 'middle').id, 'long');
  const all = Object.fromEntries(candidates.map(stop => [stop.id, 1]));
  assert.equal(nextPlan(plans, all, 'long').id, 'short');
});

test('반경과 정지 시간을 지키며 장소별 방문과 바퀴 수를 복원한다', () => {
  const stop = { id: euljiro, tier: 'CORE', at: [0, 0], radiusM: 35 };
  const pass = { id: 'pass', tier: 'PASS_THROUGH', at: [100, 0], radiusM: 20 };
  const transit = { id: 'transit', tier: 'TRANSIT', at: [200, 0], radiusM: 10 };
  const events = [], disk = new Map(), storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v) };
  const run = argosRun([stop, pass, transit], storage, (type, detail) => events.push({ type, ...detail }));
  const step = (x, time, arrived, still) => run.update(x, 0, time, stop, arrived, still);
  assert.equal(insidePlace(pass, 120, 0), true);
  step(79.99, 0, false, false);
  assert.equal(events.length, 0);
  step(80, 1, false, false);
  step(97, 2, false, false);
  step(121, 3, false, false);
  step(190, 4, false, false);
  step(30, 5, false, true);
  step(3, 100, true, true);
  step(3, 100 + scanDurationMs - 1, true, true);
  assert.equal(run.scanned(stop.id), false);
  step(3, 3300, true, false);
  step(3, 3400, true, true);
  step(3, 3400 + scanDurationMs, true, true);
  assert.deepEqual(events.map(({ id, phase }) => [id, phase]), [
    ['pass', 'enter'], ['pass', 'scanned'], ['pass', 'leave'],
    ['transit', 'enter'], ['transit', 'scanned'], [euljiro, 'enter'], ['transit', 'leave'], [euljiro, 'scanned'],
  ]);
  run.water(true); run.water(true); run.water(false, '성산대교'); run.water(false, '성산대교'); run.water(false); run.water(false, '성산대교');
  assert.deepEqual(events.slice(-3), [
    { type: 'water', kind: 'river' }, { type: 'water', kind: 'bridge', name: '성산대교' }, { type: 'water', kind: 'bridge', name: '성산대교' },
  ]);
  run.lap();
  const loaded = argosRun([stop, pass, transit], storage, () => {});
  assert.equal(loaded.progress.count, 1);
  assert.deepEqual({ ...loaded.progress.visits }, { pass: 1, transit: 1, [euljiro]: 1 });
});

test('신림동을 지난 다음 바퀴와 로그가 알린 재시작을 가른다', () => {
  const events = [], starts = [], end = { id: sillim }, next = [{ id: euljiro }];
  let count = 0, scanned = false;
  const run = { lap: () => ++count, scanned: () => scanned };
  const laps = argosLaps(run, end, () => next, (type, detail) => events.push([type, detail.count]), order => starts.push(order));
  laps.reboot(end);
  assert.deepEqual(laps.arrived(end), next);
  assert.deepEqual(events, []);
  scanned = true;
  laps.reboot(end);
  assert.deepEqual(laps.arrived(end), next);
  assert.deepEqual(events, [['loop', 2]]);
  laps.reboot(next[0]);
  assert.deepEqual(starts, []);
  laps.arrived(end);
  laps.reboot(next[0]);
  assert.deepEqual(events, [['loop', 2], ['loop', 3]]);
  assert.deepEqual(starts, [next]);
});
