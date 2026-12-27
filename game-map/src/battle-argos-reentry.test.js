// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { tileFrame } from './mapped/tile-index.js';
import index from '../public/cities/seoul/tiles/index.json' with { type: 'json' };
import { createArgos } from './battle/argos/state.js';
import { argosLaps, argosRun } from './battle/argos-run.js';
import { euljiro, sillim } from './battle/argos-order.js';
import { readOperation, restoreStops, roadGrid } from './battle/operation-plan.js';

// 지도 창·지명 다운로드를 빼고 작전 선택부터 저장까지 같은 경로를 밟는다.
const stubs = new Map([
  ['./navigation-maps.js', 'export const smallMap = () => ({ button: new EventTarget(), dispose() {} }), largeMap = (nav, button, name, contains, routes) => { globalThis.mapRoutes = routes; return { dispose() {} }; };'],
  ['./navigation-dongs.js', 'export const loadDongs = async () => null, dongTracker = null, nextDong = null;'],
  ['./navigation-label.js', 'export const locationLabel = () => {};'],
]);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/navigation-hud.js') && stubs.has(id))
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs.get(id)) };
    return next(id, context);
  },
});
const { mountNavigation } = await import('./battle/navigation-hud.js').finally(() => hook.deregister());
const { routeDraft } = await import('./battle/navigation-maps/draft.js');

const hongdae = 'hongdae_daeheung', daeheung = 'daeheung_dong';
const argosOf = ({ plans, presets }) => ({ plans, candidates: presets, final: presets.find(place => place.final) });
function mount(t) {
  const values = new Map();
  globalThis.window = new EventTarget();
  globalThis.document = { getElementById() {} };
  globalThis.localStorage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const city = { id: 'seoul', regions: [] }, frame = tileFrame(index, 'namsan');
  const grid = roadGrid(index, 'namsan'), position = { x: 0, y: 0, z: 0 };
  const nav = { grid, showMap() {}, set(stops) { this.stops = stops; }, preview(stops, done) { done([], 8400); } };
  const field = { navigation: nav, clock: 0, deckAt() {}, ford: { wet: false } };
  const hud = mountNavigation(field, { index, city }, frame, null, { position, rotation: { y: 0 } }, new URLSearchParams(), null, () => true);
  t.after(() => { hud.dispose(); delete globalThis.window; delete globalThis.document; delete globalThis.localStorage; });
  const places = new Map(hud.presets.map(place => [place.id, place]));
  const at = () => [position.x - grid[0], position.z - grid[1]];
  function scan(id) {
    const stop = places.get(id);
    [position.x, position.z] = stop.at;
    nav.onStep(stop, true, true, false);
    field.clock += 7;
    nav.onStep(stop, true, true, false);
    assert.ok(nav.hasScanned(id));
  }
  [position.x, position.z] = places.get(hongdae).at;
  hud.start({ origin: { id: hongdae, at: at(), name: '홍대·대흥' }, plan: 'short', stops: [euljiro, sillim], fresh: true });
  scan(hongdae); scan(euljiro);
  return { places, position, at, hud, nav, scan };
}

test('중간에 경로를 바꾸고 이어서 열면 새로 길을 잡은 자리와 남은 경유지를 복원한다', t => {
  const { position, at, hud, nav } = mount(t);
  globalThis.history = { state: { argosOperation: { metres: 9999 }, keep: true }, replaceState(value) { this.state = value; } };
  t.after(() => { delete globalThis.history; });
  position.x += 900;
  hud.set([{ at: [position.x, position.z + 360], name: '정류장' }]);
  const saved = readOperation(localStorage);
  assert.deepEqual(saved.origin.at, at());
  assert.equal(saved.origin.id, undefined);
  assert.deepEqual(restoreStops(saved.stops, saved.origin, argosOf(hud)).map(s => s.name), ['정류장', '신림동']);
  assert.equal(nav.stops.length, 2);
  assert.equal(history.state.keep, true);
  assert.deepEqual(history.state.argosOperation.stops, saved.stops);
  assert.deepEqual(history.state.argosOperation.origin.at, at());
  assert.equal(history.state.argosOperation.metres, undefined);
});

test('큰 지도에서 고른 길은 다녀온 곳이 있어도, 전차가 어디서 어느 쪽을 보고 있어도 처음 그대로 다 나온다', t => {
  const { hud, nav, places, position, scan } = mount(t), ids = stops => stops.map(stop => stop.id), long = hud.plans[2];
  for (const { id } of long.stops) if (id !== sillim) scan(id);
  const argos = argosOf(hud);
  const draft = routeDraft({ nav, argos, routes: globalThis.mapRoutes, isOpen: () => true, changed() {}, answered() {} });
  for (const [x, z] of [places.get(hongdae).at, places.get(euljiro).at, places.get(sillim).at]) {
    [position.x, position.z] = [x, z];
    draft.start();
    draft.clear(); draft.refresh();
    assert.deepEqual(ids(draft.listed), [sillim], '경유지 지우기는 신림동만 남긴다');
    for (const plan of [...hud.plans, long]) {
      draft.pick(plan); draft.refresh();
      assert.deepEqual([ids(draft.stops), ids(draft.listed)], [ids(plan.stops), ids(plan.stops)], plan.id);
    }
    assert.equal(draft.listed.length, 13);
    draft.send();
    assert.deepEqual([ids(nav.stops), hud.activePlan], [ids(long.stops), 'long']);
  }
  // 직접 찍은 곳도 빼지 않는다. 다녀온 곳을 다시 넣은 길과 지도에 찍은 자리가 그대로 남는다.
  const spot = { at: [position.x + 900, position.z], name: '정류장' };
  draft.start(); draft.clear(); draft.include(places.get(hongdae)); draft.include(spot); draft.refresh(); draft.send();
  assert.deepEqual(nav.stops.map(stop => stop.id ?? stop.name), [hongdae, daeheung, '정류장', sillim]);
  delete globalThis.mapRoutes;
});

test('재출격은 을지로3가부터 신림동까지의 길이로 다음 회차를 열고, 앞으로 가기의 작전도 바꾼다', async t => {
  const { hud, nav, places, position, scan } = mount(t), start = places.get(euljiro), asked = [];
  globalThis.history = { state: { argosOperation: { plan: 'short', origin: { id: hongdae } }, keep: true }, replaceState(value) { this.state = value; } };
  t.after(() => { delete globalThis.history; });
  const end = [start.at[0] + 4, start.at[1] - 3];
  nav.preview = (stops, done, fromFirst) => { asked.push([stops.map(stop => stop.id), fromFirst]); done([[[position.x, position.z], end], [end, [0, 0]]], 41000); };
  const operation = await hud.nextSortie();
  assert.deepEqual(asked, [[[euljiro, ...operation.stops], true]]);
  assert.equal(operation.stops.at(-1), sillim);
  assert.deepEqual([operation.metres, operation.resortie, operation.fresh], [41000, true, false]);
  assert.deepEqual(operation.origin.at, [end[0] - nav.grid[0], end[1] - nav.grid[1]]);
  // 스캔 값은 새 회차에서 다시 준다.
  const rewards = [];
  window.addEventListener('lq:argos-place', ({ detail }) => { if (detail.reward) rewards.push(detail.id); });
  hud.start(operation);
  const { resortie, ...kept } = operation;
  assert.deepEqual(history.state, { argosOperation: kept, keep: true });
  assert.deepEqual(readOperation(localStorage).origin.at, operation.origin.at);
  scan(euljiro);
  assert.deepEqual(rewards, [euljiro]);
  // 길을 끝까지 잇지 못하면 길이를 비운다. 을지로3가까지도 못 가면 재출격하지 않는다.
  nav.preview = (stops, done) => done([[[0, 0], end]], undefined);
  assert.equal((await hud.nextSortie()).metres, undefined);
  nav.preview = (stops, done) => done([], undefined);
  assert.equal(await hud.nextSortie(), undefined);
});

test('신림동에서 돌아갈 때 큰 지도를 열었다 닫거나 다음 길을 바꿔도 을지로에서 먼저 정차한다', async t => {
  const { places, hud, nav, scan } = mount(t);
  const arrive = (id, detail) => window.dispatchEvent(new CustomEvent('lq:argos-' + id, { detail }));
  const end = places.get(sillim), start = places.get(euljiro), first = places.get(hongdae);
  nav.stops = [end];
  scan(sillim);
  assert.equal(nav.canDepart(end), false);
  arrive('reboot', { count: 1 });
  nav.stops = nav.onArrival(end);
  hud.set(nav.stops.slice());
  assert.deepEqual(nav.stops, [start]);
  hud.set([first, end]);
  assert.deepEqual(nav.stops, [start]);
  const held = hud.checkpoint();
  assert.equal(held.returning, true);
  assert.deepEqual(held.nextRound.stops, [euljiro, hongdae, daeheung, sillim]);
  hud.start(undefined, held);
  assert.deepEqual(nav.stops, [start]);
  scan(euljiro);
  window.addEventListener('lq:argos-route-selected', event => arrive('route-printed', event.detail), { once: true });
  arrive('euljiro-ready');
  assert.equal(nav.canDepart(start), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(nav.canDepart(start));
  assert.deepEqual(nav.onArrival(start), [first, places.get(daeheung), end]);
  assert.equal(hud.checkpoint().nextRound, undefined);
});

test('홍대 출발 뒤 다음 회차를 이어서 열면 을지로가 새 출발점이고 원래 출발점은 경유지로만 남는다', async t => {
  const { places, position, at, hud, nav, scan } = mount(t);
  const arrive = (id, detail) => window.dispatchEvent(new CustomEvent('lq:argos-' + id, { detail }));
  const last = places.get(sillim), start = places.get(euljiro);
  nav.stops = [last];
  scan(sillim);
  assert.equal(nav.canDepart(last), false);
  arrive('reboot', { count: 1 });
  assert.ok(nav.canDepart(last));
  nav.stops = nav.onArrival(last);
  assert.deepEqual(nav.stops, [start]);
  scan(euljiro);
  position.x += 3;
  window.addEventListener('lq:argos-route-selected', event => arrive('route-printed', event.detail), { once: true });
  arrive('euljiro-ready');
  assert.equal(nav.canDepart(start), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(nav.canDepart(start));
  const remaining = nav.onArrival(start);
  const saved = readOperation(localStorage);
  assert.equal(saved.origin.id, euljiro);
  assert.deepEqual(saved.origin.at, at());
  assert.deepEqual(restoreStops(saved.stops, saved.origin, argosOf(hud)), remaining);
  assert.equal(remaining.filter(s => s.id === hongdae).length, 1);
});

test('신림동 마지막 기록 도중 길을 바꾸고 재진입해도 같은 바퀴를 한 번만 마친다', () => {
  const end = { id: sillim, at: [0, 0], tier: 'CORE', radiusM: 460, final: true, scanDurationMs: 6000 };
  const first = { id: euljiro };
  let goal = end, reboots = 0, now = 0;
  const view = { logOpen() {}, logText() {}, logLine() {}, logClose() {}, radioOpen() {}, radioText() {}, radioClose() {} };
  const argos = createArgos({ view, reboot: count => { reboots++; laps.reboot(goal, count); } });
  const advance = ms => { for (const target = now + ms; now < target; now += 100) argos.step(now); };
  argos.place({ id: euljiro, phase: 'scanned' });
  argos.place({ id: hongdae, phase: 'scanned' });
  advance(18000);
  const run = argosRun([end], null, (_, detail) => argos.place(detail), false, argos.canFinish);
  const laps = argosLaps(run, end, () => [first], (_, detail) => argos.loop(detail.count), () => 'short', argos.canFinish);
  function scanFinal() {
    run.update(0, 0, now, goal, true, true);
    advance(end.scanDurationMs);
    run.update(0, 0, now, goal, true, true);
    assert.ok(run.scanned(sillim));
  }
  scanFinal();
  assert.equal(laps.canDepart(goal), false);
  goal = first;
  run.update(550, 0, now, goal, false, false);
  advance(12000);
  assert.equal(reboots, 1);
  assert.equal(argos.state.loops, 0);
  goal = end;
  scanFinal();
  assert.ok(laps.canDepart(goal));
  assert.deepEqual(laps.arrived(goal), [first]);
  assert.equal(argos.state.loops, 1);
  assert.equal(argos.state.pendingReturn, 0);
  assert.equal(laps.canDepart(goal), false);
});
