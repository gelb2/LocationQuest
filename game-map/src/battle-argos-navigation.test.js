import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import source from './battle/argos-places.json' with { type: 'json' };
import { argosPlans, autoPlan, continueRoute, editStops, sameStops, withFinal } from './battle/argos-plans.js';
import { argosDeparture, argosLaps, argosRun, argosSelection, insidePlace, roundLabel, routeDeviation, scanDurationMs } from './battle/argos-run.js';
import { euljiro, orderByRoad, sillim } from './battle/argos-order.js';
import { decodeRoads } from './battle/navigation-data.js';
import { cityGraph, cityRoute, routeToRadius } from './battle/navigation-graph.js';
import { mapItinerary } from './battle/navigation-map-places.js';
import { epsg5186 } from './mapped/tile-index.js';
import { manualSteering } from './battle/navigation-stops.js';

const ids = stops => stops.map(stop => stop.id);
const fixture = argosPlans({ point: (x, z) => [x, z] });

test('셋째 정류장 뒤에 바꾼 길은 방문 장소와 앞쪽 첫 경유지 전의 구간을 건너뛴다', () => {
  const frame = { point(lon, lat) { const [x, y] = epsg5186(lon, lat); return [x, -y]; } };
  const { plans, final } = argosPlans(frame), middle = plans[1].stops;
  const visited = new Set(ids(middle.slice(0, 3)));
  const [x, z] = middle[2].at;
  const long = continueRoute(plans[2].stops, stop => visited.has(stop.id), { x, z }, 0);
  assert.deepEqual(ids(long), ['han_river_park', sillim]);
  assert.deepEqual(continueRoute([middle[0], final], () => true, { x, z }, 0), [final]);
  assert.ok(sameStops(long, long.map(stop => ({ ...stop }))));
  assert.ok(!sameStops(long, plans[2].stops));
});

test('작전을 확정한 시점부터 아직 방문하지 않은 진행 상황과 기존 회차를 구분한다', () => {
  const disk = new Map(), key = 'lq-battle-argos';
  const storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v) };
  const open = () => argosRun([{ id: euljiro }], storage, () => {});
  const first = open();
  assert.equal(disk.has(key), false);
  first.deploy(false);
  assert.deepEqual(JSON.parse(disk.get(key)), { count: 0, visits: {} });
  const saved = { count: 2, visits: { [euljiro]: 3 }, lastPlan: 'short' };
  disk.set(key, JSON.stringify(saved));
  open().deploy(false);
  assert.deepEqual(JSON.parse(disk.get(key)), saved);
  open().deploy(true);
  assert.deepEqual(JSON.parse(disk.get(key)), { ...saved, visits: {} });
});

test('자동 투입은 이전 직접 조종 잠금과 잔여 시간을 지우고 을지로에서 4.5초 멈춘다', () => {
  for (const previous of ['locked', 'steering', 'unlocked', 'none']) {
    const drive = manualSteering(previous === 'locked' || previous === 'unlocked');
    if (previous === 'steering') drive.active(12, true);
    if (previous === 'unlocked') drive.lock(false, 12);
    drive.startAutomatic();
    assert.equal(drive.locked, false, previous);
    const stop = { id: euljiro, tier: 'CORE', at: [0, 0], radiusM: 70, scanDurationMs: 4500 };
    const run = argosRun([stop], undefined, () => {});
    for (const ms of [0, 1, 2999, 4499, 4500]) {
      const manual = drive.active(ms / 1000, false);
      assert.equal(manual, false, previous);
      run.update(0, 0, ms, stop, true, true, manual);
      assert.equal(Boolean(run.scanned(stop.id)), ms === 4500, previous);
    }
    assert.ok(drive.active(5, true));
    assert.ok(drive.active(7.999, false));
    assert.equal(drive.active(8, false), false);
  }
});

test('직접 몰며 핵심 경유지 반경을 지나면 정지 없이 한 번 기록한다', () => {
  const stop = { id: euljiro, tier: 'CORE', at: [300, 0], radiusM: 70 };
  const final = { id: sillim, tier: 'CORE', at: [400, 0], radiusM: 80, final: true };
  const events = [], run = argosRun([stop, final], undefined, (_, event) => events.push(event));
  assert.equal(run.update(200, 0, 0, stop, false, false, true), undefined);
  assert.deepEqual(run.update(300, 0, 500, stop, false, false, true), [stop.id]);
  assert.equal(run.update(325, 0, 750, final, false, false, true), undefined);
  assert.equal(run.update(420, 0, 1000, final, false, false, false), undefined);
  assert.deepEqual(events.filter(({ phase }) => phase === 'scanned').map(({ id }) => id), [euljiro]);
});

test('필수 스캔을 마치기 전 신림동에서는 보류를 알리고 방문을 저장하지 않는다', () => {
  const end = { id: sillim, at: [0, 0], radiusM: 80, tier: 'CORE', final: true, scanDurationMs: 6000 };
  const store = new Map(), phases = [];
  const storage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) };
  let eligible = false;
  const run = argosRun([end], storage, (_, e) => phases.push(e.phase), false, () => eligible);
  const step = (x, ms) => run.update(x, 0, ms, end, x === 0, true, false, false);
  step(0, 0); step(0, 6000); step(0, 6800);
  assert.ok(run.scanned(sillim));
  assert.deepEqual(phases, ['enter', 'scanned']);
  assert.equal(run.progress.visits[sillim], undefined);
  assert.equal(run.progress.count, 0);
  step(100, 7000);
  eligible = true;
  step(0, 8000); step(0, 14000); step(0, 16000);
  assert.equal(run.progress.visits[sillim], 1);
  assert.equal(argosRun([end], storage, () => {}).progress.visits[sillim], 1);
});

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

test('강가 자료를 고쳐도 긴 길 열한 구간의 거리는 그대로다', () => {
  const zipped = readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url));
  const raw = decodeRoads(gunzipSync(zipped)), net = cityGraph(raw), [west, north] = raw.grid;
  const { plans } = argosPlans({ point(lon, lat) {
    const [x, y] = epsg5186(lon, lat);
    return [x - west, north - y];
  } });
  const stops = plans[2].stops, metres = stops.slice(1).map((stop, i) => {
    const path = cityRoute(net, stops[i].at, stop.at);
    return Math.round(path.reduce((sum, p, k) => k ? sum + Math.hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1]) : 0, 0));
  });
  const known = [6097, 2247, 9343, 12387, 9477, 7258, 8039, 3602, 12400, 12311, 7568];
  assert.equal(metres.length, known.length);
  metres.forEach((m, i) => assert.ok(Math.abs(m - known[i]) <= 10, `${stops[i].id} → ${stops[i + 1].id} ${known[i]}m → ${m}m`));
});

test('기본 길은 서강대교 북쪽 끝에서 강변북로 고가를 뚫지 않는다', () => {
  const raw = decodeRoads(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url)))), net = cityGraph(raw), [west, north] = raw.grid;
  const { plans } = argosPlans({ point(lon, lat) {
    const [x, y] = epsg5186(lon, lat);
    return [x - west, north - y];
  } });
  // 전차가 고가를 뚫던 자리. 상판을 제 높이로 올리면 이 시험을 지운다.
  const [x, z] = [-16504, 1765];
  for (const { id, stops } of plans.slice(0, 2)) stops.slice(1).forEach((stop, i) => {
    const path = cityRoute(net, stops[i].at, stop.at);
    path.slice(1).forEach((b, k) => {
      const a = path[k], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
      assert.ok(Math.hypot(x - a[0] - u * t, z - a[1] - v * t) > 40, `${id} ${stops[i].id} → ${stop.id}`);
    });
  });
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

test('첫 바퀴는 중간, 미방문이 남으면 가장 많은 길, 전부 다녀오면 바퀴마다 다른 길을 고른다', () => {
  const { plans, candidates } = fixture;
  const first = { count: 0, visits: {} };
  assert.equal(autoPlan(plans, first).id, 'middle');
  const visited = Object.fromEntries(plans[1].stops.map(stop => [stop.id, 1]));
  assert.equal(autoPlan(plans, { count: 1, visits: visited, lastPlan: 'middle' }).id, 'long');
  const visits = Object.fromEntries(candidates.map(stop => [stop.id, 1]));
  const original = plans.map(plan => ids(plan.stops));
  let lastPlan = 'long';
  for (let count = 2; count < 62; count++) {
    const plan = autoPlan(plans, { count, visits, lastPlan });
    assert.notEqual(plan.id, lastPlan);
    assert.equal(plan.stops[0].id, euljiro);
    assert.equal(plan.stops.at(-1).id, sillim);
    lastPlan = plan.id;
  }
  assert.deepEqual(plans.map(plan => ids(plan.stops)), original);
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
  run.lap('middle');
  const loaded = argosRun([stop, pass, transit], storage, () => {});
  assert.equal(loaded.progress.count, 1);
  assert.equal(loaded.progress.lastPlan, 'middle');
  assert.equal(loaded.lap('long', 1), 2);
  assert.deepEqual({ ...loaded.progress.visits }, { pass: 1, transit: 1, [euljiro]: 1 });
});

test('신림동 조기 진입은 고리를 늘리지 않고 최종 기록은 재기동을 기다린다', () => {
  const events = [], completedPlans = [], end = { id: sillim }, next = [{ id: euljiro }];
  let scanned = false, ready = false, selections = 0, activePlan = 'middle';
  const run = { lap(plan, count) { completedPlans.push([plan, count]); return count; }, scanned: () => scanned };
  const returns = [];
  const laps = argosLaps(run, end, completed => { selections++; returns.push(completed); return next; }, (type, detail) => events.push([type, detail.count]), () => activePlan, () => ready);
  laps.reboot(end, 1);
  assert.equal(laps.canDepart(end), true);
  assert.deepEqual(laps.arrived(end), next);
  assert.deepEqual(events, []);
  activePlan = 'long'; scanned = ready = true;
  assert.equal(laps.canDepart(end), false);
  laps.reboot(end, 1);
  laps.reboot(end, 1);
  assert.equal(laps.canDepart(end), true);
  assert.deepEqual(laps.arrived(end), next);
  assert.deepEqual(events, [['loop', 1]]);
  laps.reboot(next[0], 2);
  laps.reboot(end, 1);
  assert.equal(laps.canDepart(end), false);
  assert.equal(laps.canDepart(next[0]), true);
  activePlan = 'short';
  laps.reboot(end, 2);
  assert.deepEqual(laps.arrived(end), next);
  assert.deepEqual(events, [['loop', 1], ['loop', 2]]);
  assert.deepEqual(completedPlans, [['long', 1], ['short', 2]]);
  assert.equal(selections, 3);
  assert.deepEqual(returns, [false, true, true]);
});

test('신림동 조기 진입과 완료 뒤의 복귀를 구별하고 출발하면 다음 회차를 표시한다', () => {
  assert.equal(roundLabel(0, false, false), '');
  assert.equal(roundLabel(1, true, false), '을지로3가와 홍대·대흥 스캔 필요');
  assert.equal(roundLabel(1, true, true), '1회차 클리어 · 을지로3가 복귀 중');
  assert.equal(roundLabel(1, false, true), '2회차 진행 중');
});

test('복귀는 을지로만 지정하고 로그와 경로 줄을 모두 마치면 다음 길로 출발한다', () => {
  const [first, ...outbound] = fixture.plans[1].stops;
  const selected = [], plan = { id: 'middle', stops: [first, ...outbound] };
  const departure = argosDeparture(first, () => plan, (stops, token, failed) => {
    if (stops.length) selected.push({ stops, token, failed });
  });
  assert.deepEqual(departure.begin(), [first]);
  assert.equal(departure.canDepart(first, 0), false);
  assert.equal(selected.length, 0);
  departure.logged();
  assert.equal(departure.canDepart(first, 1), false);
  assert.deepEqual(selected[0].stops, outbound);
  selected[0].failed();
  assert.equal(departure.canDepart(first, 3), false);
  assert.equal(selected.length, 1);
  assert.equal(departure.canDepart(first, 4), false);
  assert.equal(selected.length, 2);
  departure.printed(selected[0].token);
  assert.equal(departure.canDepart(first, 5), false);
  departure.printed(selected[1].token);
  assert.equal(departure.canDepart(first, 5), true);
  assert.equal(departure.take(first), plan);
  assert.equal(departure.take(first), undefined);
  departure.begin();
  departure.cancel();
  assert.equal(departure.canDepart(first, 6), true);
});

test('경로를 다시 고르면 이전 계산은 무시하고 선택한 순서와 km를 보낸다', async () => {
  const requests = [], events = [];
  const select = argosSelection((order, reply) => requests.push({ order, reply }),
    async order => order.map(stop => stop.name || '경유지'), (type, detail) => events.push({ type, detail }));
  select(fixture.plans[1].stops);
  const discarded = requests[0].reply([], 30000);
  const chosen = [fixture.plans[0].stops[1], { at: [0, 1], name: '' }, fixture.final];
  select(chosen);
  chosen.shift();
  await discarded;
  assert.deepEqual(events, []);
  assert.equal(requests[1].order.length, 3);
  await requests[1].reply([], 10271);
  assert.deepEqual(events, [{ type: 'route-selected', detail: { stops: ['홍대·대흥', '경유지', '신림동'], km: 10.3 } }]);
  select(fixture.plans[2].stops);
  await requests[2].reply([], undefined);
  assert.equal(events.length, 1);
});

test('스캔 값은 한 바퀴에 장소마다 한 번이고, 새 바퀴·새 작전·재출격에서 다시 준다', () => {
  const key = 'lq-battle-argos', disk = new Map(), storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v) };
  const pass = { id: 'pass', tier: 'PASS_THROUGH', at: [0, 0], radiusM: 120 };
  const open = () => {
    const paid = [], run = argosRun([pass], storage, (_, detail) => { if (detail.reward) paid.push(detail.phase); });
    return { run, paid, cross(times) { for (let i = 0; i < times * 2; i++) run.update(i % 2 ? 121 : 119, 0, i * 500, undefined, false, false, false, false); } };
  };
  const first = open();
  first.run.deploy(true);
  first.cross(10);
  assert.deepEqual(first.paid, ['scanned']);
  assert.equal(first.run.progress.visits.pass, 1);
  // 페이지를 다시 열어 이어 가도 같은 바퀴다.
  const again = open();
  again.run.deploy(false);
  again.cross(1);
  assert.deepEqual(again.paid, []);
  for (const next of [run => run.lap('short'), run => run.deploy(true), run => run.deploy(false, true)]) {
    again.paid.length = 0;
    next(again.run);
    again.cross(2);
    assert.deepEqual(again.paid, ['scanned']);
  }
  // 모르는 장소와 틀린 값은 버린다.
  disk.set(key, JSON.stringify({ count: 1, visits: {}, paid: ['없는 곳', 3, null] }));
  assert.deepEqual(open().run.progress.paid, []);
  disk.set(key, JSON.stringify({ count: 1, visits: {}, paid: 'pass' }));
  assert.deepEqual(open().run.progress.paid, []);
});

test('도착 기록이나 출발을 기다리다 화면을 복구하면 기록만 다시 열고 스캔 값은 다시 주지 않는다', () => {
  const start = { id: euljiro, tier: 'CORE', at: [0, 0], radiusM: 60 }, end = { id: sillim, tier: 'CORE', final: true, at: [5000, 0], radiusM: 100 };
  for (const [goal, returning] of [[end, false], [start, true]]) for (let i = 0; i < 3; i++) {
    const events = [], run = argosRun([start, end], undefined, (_, detail) => events.push(detail), false, () => true);
    run.resume([goal.id], goal, returning);
    assert.deepEqual(events.map(({ phase, reward }) => [phase, reward]), [['enter', undefined], ['scanned', undefined]]);
    assert.deepEqual(run.progress.paid, [goal.id]);
  }
});
