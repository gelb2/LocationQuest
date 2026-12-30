// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { argosPlans } from './battle/argos-plans.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { decodeRoads } from './battle/navigation-data.js';
import { defaultOrigin, holdWhileHidden, operationClock, operationStart, operationStops, packStops, presetsFromStart, readOperation, restoreStops, saveOperation, stopToRoad, unpackStops } from './battle/operation-plan.js';
import { argosRun } from './battle/argos-run.js';
import { createArgos } from './battle/argos/story.js';
import { operationLog } from './battle/operation/log.js';

test('화면 복구 때 지난 출발점을 다시 넣지 않고 지도 원점에 맞춰 남은 핀을 옮긴다', () => {
  const stop = { id: 'sillim_dong', at: [80, 100] };
  const pins = [{ name: '경유지', at: [110, 170] }, stop];
  const saved = JSON.parse(JSON.stringify(packStops(pins, [90, 180])));
  const final = { id: stop.id, at: [-10, -80] };
  const presets = new Map([[final.id, final]]);
  assert.deepEqual(unpackStops(saved, presets, [0, 0]), [{ name: '경유지', at: [20, -10] }, final]);
  assert.deepEqual(packStops([stop], [90, 180]), ['sillim_dong']);
});

test('정차 중 화면을 복구하면 다음 출발에 필요한 기록을 열되 같은 방문을 두 번 세지 않는다', () => {
  const first = { id: 'euljiro_3ga', at: [10, 10], tier: 'CORE', radiusM: 10 };
  const events = [];
  const run = argosRun([first], null, (_, e) => events.push(e.phase));
  run.progress.visits[first.id] = 2;
  run.resume([first.id], first, true);
  run.update(10, 10, 5000, first, true, true, false, true);
  run.update(10, 10, 9000, first, true, true, false, true);
  assert.equal(run.progress.visits[first.id], 2);
  assert.deepEqual(events, ['enter', 'scanned']);
  run.update(100, 10, 11000, first, false, false, false, false);
  assert.equal(run.scanned(first.id), false);
});
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { detailReach } from './world-real/detail-range/names.js';
import { landingArea } from './world-real/flyover.js';
import index from '../public/cities/seoul/tiles/index.json' with { type:'json' };

const fixture = argosPlans({ point(lon, lat) {
  const [x,z] = epsg5186(lon,lat);
  return [x-index.grid.west,index.grid.north-z];
} });
const [hongdae, daeheung] = ['hongdae_daeheung', 'daeheung_dong'].map(id => fixture.candidates.find(place => place.id === id));
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key,value) => values.set(key,value), removeItem: key => values.delete(key) };
}

let network;
function cityRoads() {
  const file = new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url);
  return network ??= cityGraph(decodeRoads(gunzipSync(readFileSync(file))));
}

test('열세 출발점을 도로에 맞춘 뒤 작은 부품이 보이는 거리의 지도를 빠짐없이 예약한다', () => {
  const frame = tileFrame(index, 'yongsan');
  assert.equal(fixture.candidates.length, 13);
  for (const origin of fixture.candidates) {
    const at = roadOrigin(cityRoads(), origin.at);
    const { at: [x, z] } = operationStart({ origin: { at } }, index, 'yongsan');
    const expected = Object.keys(index.tiles).filter(id => {
      const [cx, cz] = frame.middle(id);
      return Math.hypot(Math.max(0, Math.abs(cx - x) - 480), Math.max(0, Math.abs(cz - z) - 480)) <= detailReach;
    });
    const ids = landingArea(frame, { x, z });
    assert.equal(ids[0], frame.at(x, z), origin.id);
    assert.deepEqual(ids.toSorted(), expected.toSorted(), origin.id);
  }
});

test('을지로와 홍대에서 시작하는 세 길의 경유지와 실제 도로 거리가 다르다', () => {
  const net = cityRoads();
  const trip = origin => presetsFromStart(fixture, origin).map(plan => {
    assert.equal(plan.stops.at(-1), fixture.final);
    assert(!plan.stops.includes(origin));
    const snapped = roadOrigin(net, origin.at);
    assert(Math.hypot(...snapped.map((coordinate,i) => coordinate - origin.at[i])) < 200);
    const route = routeLegs(net, snapped, plan.stops.map(stopToRoad));
    assert(route.metres > 0);
    assert.equal(route.paths.length, plan.stops.length);
    return route.metres;
  });
  assert.notDeepEqual(trip(defaultOrigin(fixture)), trip(hongdae));
  assert.deepEqual(operationStops([hongdae, fixture.final, hongdae], defaultOrigin(fixture), fixture), [hongdae, daeheung, fixture.final]);
  assert.deepEqual(operationStops([hongdae, fixture.final], hongdae, fixture), [daeheung, fixture.final], '홍대입구에서 출발하면 대흥동부터 간다');
});

test('10초 전의 남은 초를 표시하고 조작 뒤 자동 출발을 멈춘다', () => {
  const time = operationClock(300);
  assert.equal(time.read(300), 10);
  assert.equal(time.read(10299), 1);
  assert.equal(time.read(10300), 0);
  time.stop();
  assert.equal(time.read(23000), undefined);
  assert.deepEqual(operationLog({ automatic:true }), ['> 입력 없음. 자율 경로로 출발.']);
});

test('화면이 가려진 동안은 10초를 세지 않고 돌아오면 새로 센다', () => {
  const page = Object.assign(new EventTarget(), { hidden: false }), closed = new AbortController();
  let now = 0;
  const show = visible => { page.hidden = !visible; page.dispatchEvent(new Event('visibilitychange')); };
  const time = operationClock(now);
  holdWhileHidden(time, page, closed.signal, () => now);
  now = 6000; show(false);
  now = 66000;
  assert.equal(time.read(now), 10, '가려진 동안 자동으로 투입한다');
  show(true);
  assert.equal(time.read(now), 10);
  now += 9999; assert.equal(time.read(now), 1);
  now += 1; assert.equal(time.read(now), 0);
  // 손댄 뒤에는 다녀와도 다시 세지 않는다.
  time.stop(); show(false); show(true);
  assert.equal(time.read(now), undefined);
  page.hidden = true;
  const covered = operationClock(now);
  holdWhileHidden(covered, page, closed.signal, () => now);
  assert.equal(covered.read(now + 60000), 10, '가려진 채 열렸다');
});

test('이전 출발점과 경로를 읽고 처음부터를 고르면 방문만 비운다', () => {
  const store = storage(), operation = { origin: hongdae, plan:'long', stops:['euljiro_3ga','sillim_dong'] };
  saveOperation(store, operation);
  assert.deepEqual(readOperation(store).stops, operation.stops);
  const euljiro = defaultOrigin(fixture);
  // 대흥동이 없던 때 저장한 길에는 홍대입구 바로 다음에 대흥동이 들어간다.
  const stops = restoreStops([hongdae.id, euljiro.id, hongdae.id, fixture.final.id], hongdae, fixture);
  const restored = presetsFromStart(fixture, hongdae, { plan: 'long', stops });
  assert.deepEqual(restored.find(plan => plan.id === 'long').stops, [euljiro, hongdae, daeheung, fixture.final]);
  assert.deepEqual(restored[0].stops, presetsFromStart(fixture, hongdae)[0].stops);
  const [x,y] = operationStart(readOperation(store), index, 'namsan').at;
  assert(Number.isFinite(x) && Number.isFinite(y));

  const run = argosRun(fixture.candidates, store, () => {});
  const [a,b] = hongdae.at;
  run.update(a,b,0,hongdae,true,true);
  run.update(a,b,5000,hongdae,true,true);
  run.lap('long',2);
  run.deploy(false);
  assert.equal(run.progress.visits[hongdae.id],1);
  run.deploy(true);
  assert.equal(run.progress.visits[hongdae.id],undefined);
  assert.equal(run.progress.count,2);

  const argos = createArgos({ storage:store, view:{} });
  argos.state.visited.add(hongdae.id);
  argos.state.chapters.add(4);
  argos.loop(2);
  argos.deploy([],true);
  assert.equal(argos.state.visited.size,0);
  assert.equal(argos.state.loops,2);
  assert(argos.state.chapters.has(4));
});

test('입력이 없어 을지로 중간 길로 시작해도 직접 정한 출발점과 경로는 덮지 않는다', () => {
  const store = storage();
  const auto = { origin: defaultOrigin(fixture), plan: 'middle', stops: ['sillim_dong'], automatic: true };
  saveOperation(store, auto);
  assert.equal(readOperation(store).plan, 'middle');
  const chosen = { origin: hongdae, plan: 'long', stops: ['euljiro_3ga', 'sillim_dong'] };
  saveOperation(store, chosen);
  saveOperation(store, auto);
  assert.deepEqual(readOperation(store).stops, chosen.stops);
  assert.equal(readOperation(store).origin.id, hongdae.id);
  assert.doesNotMatch(operationLog({ origin: hongdae, names: ['신림동'] }).join(''), /NaN|undefined/);
});

test('고른 출발지를 다 지은 뒤에 떠나고(오프닝 준비 시 즉시 전환), 첫 로딩에서 받은 묶음으로 짓는다', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('./battle/operation.js'), /wanted = !instant && !answers\.ready;\n\s+if \(!wanted\) deploy\(/);
  assert.match(read('./battle/on-map/starts.js'), /return queue\.begin\(start, ids, progress\)/);
  assert.match(read('./battle/on-page/page.js'), /seoul && !isLocalApp\(\) && prefetch\.starts\(signal\)/);
});
