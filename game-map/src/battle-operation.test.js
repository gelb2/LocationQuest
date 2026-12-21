// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { argosPlans } from './battle/argos-plans.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { decodeRoads } from './battle/navigation-data.js';
import { defaultOrigin, operationClock, operationLog, operationStart, operationStops, presetsFromStart, readOperation, restoreStops, saveOperation, stopToRoad } from './battle/operation-plan.js';
import { argosRun } from './battle/argos-run.js';
import { createArgos } from './battle/argos/state.js';
import { epsg5186 } from './mapped/tile-index.js';
import index from '../public/cities/seoul/tiles/index.json' with { type:'json' };

const fixture = argosPlans({ point(lon, lat) {
  const [x,z] = epsg5186(lon,lat);
  return [x-index.grid.west,index.grid.north-z];
} });
const hongdae = fixture.candidates.find(place => place.id === 'hongdae_daeheung');
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key,value) => values.set(key,value), removeItem: key => values.delete(key) };
}

test('을지로와 홍대에서 시작하는 세 길의 경유지와 실제 도로 거리가 다르다', () => {
  const file = new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url);
  const net = cityGraph(decodeRoads(gunzipSync(readFileSync(file))));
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
  assert.deepEqual(operationStops([hongdae, fixture.final, hongdae], defaultOrigin(fixture), fixture.final), [hongdae, fixture.final]);
});

test('10초 전의 남은 초를 표시하고 조작 뒤 자동 출발을 멈춘다', () => {
  const time = operationClock(300);
  assert.equal(time.read(300), 10);
  assert.equal(time.read(10299), 1);
  assert.equal(time.read(10300), 0);
  time.stop();
  assert.equal(time.read(23000), undefined);
  assert.deepEqual(operationLog({ automatic:true }), ['> NO INPUT. AUTONOMOUS ROUTE ENGAGED.']);
});

test('이전 출발점과 경로를 읽고 처음부터를 고르면 방문만 비운다', () => {
  const store = storage(), operation = { origin: hongdae, plan:'long', stops:['euljiro_3ga','sillim_dong'] };
  saveOperation(store, operation);
  assert.deepEqual(readOperation(store).stops, operation.stops);
  const euljiro = defaultOrigin(fixture);
  const byId = new Map(fixture.candidates.map(stop => [stop.id, stop]));
  const stops = restoreStops([hongdae.id, euljiro.id, hongdae.id, fixture.final.id], hongdae, byId);
  const restored = presetsFromStart(fixture, hongdae, { plan: 'long', stops });
  assert.deepEqual(restored.find(plan => plan.id === 'long').stops, [euljiro, hongdae, fixture.final]);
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
