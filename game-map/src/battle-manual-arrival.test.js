// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { argosPlans } from './battle/argos-plans.js';
import { argosDeparture, argosLaps, argosRun } from './battle/argos-run.js';
import { epsg5186 } from './mapped/tile-index.js';

// 경로는 한 번 꺾이고 도로 종점은 장소의 중심에서 40m 떨어져 있다.
const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, tankRoot = { position: {} };
  export const roadSession = roads => roads;
`);
const { field, tankRoot: { position } } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/navigation.js') &&
        ['../../../game-mode/src/field/hook.js', '../../../game-mode/src/tank/hull.js', './road-session.js'].includes(id))
      return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireNavigation } = await import('./battle/navigation.js').finally(() => hook.deregister());
const { plans, final } = argosPlans({ point: epsg5186 });
const [first, hongdae, daeheung] = plans[0].stops, park = plans[1].stops.at(-2);
const settle = () => new Promise(resolve => setImmediate(resolve));

async function drive(t, stops, offset = 40) {
  const base = {
    async request({ from, stops }) {
      return { paths: stops.map(([x, z]) => {
        const path = [from, [from[0], from[1] + 200], [x + offset, z]];
        from = path.at(-1);
        return path;
      }) };
    },
    close() {},
  };
  field.clock = 0;
  position.x = final.at[0] - 1000; position.z = final.at[1];
  const index = { regions: { origin: [0, 0] }, grid: { west: 0, north: 0 } };
  t.after(wireNavigation({ index, region: 'origin', city: { id: 'seoul' }, base }));
  const nav = field.navigation, scans = [], loops = [];
  const send = (type, detail) => {
    if (type === 'place' && detail.phase === 'scanned') scans.push(detail.id);
    if (type === 'loop') loops.push(detail.count);
  };
  const canFinish = () => scans.includes(first.id) && scans.includes(hongdae.id);
  const run = argosRun([first, hongdae, daeheung, park, final], undefined, send, false, canFinish);
  const departure = argosDeparture(first, () => plans[0], () => {});
  const laps = argosLaps(run, final, departure.begin, send, () => 'short', canFinish);
  nav.onStep = (stop, reached, stopped, manual) =>
    run.update(position.x, position.z, field.clock * 1000, stop, reached, stopped, manual, departure.returning);
  nav.hasScanned = run.scanned;
  nav.canDepart = stop => laps.canDepart(stop) && departure.canDepart(stop, field.clock);
  nav.onArrival = stop => departure.take(stop)?.stops.slice(1) ?? laps.arrived(stop);
  nav.set(stops, false);
  await settle();
  function step(place, ms, dx = offset, stopped = true, manual = true) {
    position.x = place.at[0] + dx; position.z = place.at[1];
    field.clock = ms / 1000;
    nav.step(!manual, stopped, manual);
  }
  return { nav, step, run, scans, loops, departure, reboot: count => laps.reboot(nav.stops[0], count) };
}

test('직접 몰아 필수 두 곳을 역순으로 지나고 다른 길로 신림동 도로 종점에 서면 마지막 기록 뒤 한 번만 회차를 올린다', async t => {
  const { nav, step, run, scans, loops, departure, reboot } = await drive(t, [first, hongdae, final]);
  step(hongdae, 0, hongdae.radiusM, false);
  assert.deepEqual(nav.stops, [first, final]);
  step(first, 100, first.radiusM, false);
  await settle();
  assert.deepEqual(nav.stops, [final]);
  assert.deepEqual(scans, [hongdae.id, first.id]);
  assert.equal(nav.cursor, 0);
  step(final, 200);
  step(final, 6199);
  assert.equal(run.scanned(final.id), false);
  step(final, 6200);
  assert.equal(run.scanned(final.id), true);
  assert.equal(nav.remaining, 0);
  assert.equal(nav.holding, true);
  assert.equal(run.progress.count, 0);
  reboot(1); reboot(1);
  step(final, 6300);
  await settle();
  assert.deepEqual(loops, [1]);
  assert.deepEqual(nav.stops, [first]);
  assert.equal(departure.returning, true);
  step(final, 13000);
  step(first, 14000);
  step(first, 18499);
  assert.equal(run.scanned(first.id), false);
  step(first, 18500);
  assert.equal(run.scanned(first.id), true);
  assert.deepEqual(nav.stops, [first]);
  departure.logged();
  step(first, 18600);
  assert.deepEqual(nav.stops, [first]);
  departure.printed(1);
  step(first, 18700);
  assert.deepEqual(nav.stops, [hongdae, daeheung, final]);
  assert.deepEqual(scans, [hongdae.id, first.id, final.id, first.id]);
  assert.deepEqual(loops, [1]);
});

test('신림동 중심에 직접 정차해도 필수 스캔이 빠졌으면 방문과 회차를 늘리지 않는다', async t => {
  const { step, nav, run, scans, loops } = await drive(t, [final]);
  step(final, 0, 0);
  step(final, 6000, 0);
  assert.deepEqual(scans, [final.id]);
  assert.equal(run.progress.visits[final.id], undefined);
  assert.deepEqual(loops, []);
  assert.deepEqual(nav.stops, [first]);
});

test('선택 경유지를 건너뛰어도 직접 신림동에 6초 정차하기 전에는 경로를 유지한다', async t => {
  const { nav, step, run, scans, reboot, loops } = await drive(t, [first, park, hongdae, final]);
  step(first, 0, 0, false);
  step(hongdae, 100, 0, false);
  await settle();
  step(final, 200);
  step(final, 6199);
  assert.deepEqual(nav.stops, [park, final]);
  assert.equal(nav.scanningStop, final);
  assert.equal(nav.holding, true);
  step(final, 6200);
  assert.deepEqual(scans, [first.id, hongdae.id, final.id]);
  assert.equal(run.progress.visits[park.id], undefined);
  assert.deepEqual(nav.stops, [final]);
  assert.equal(run.progress.count, 0);
  reboot(1);
  await settle();
  step(final, 6300);
  assert.deepEqual(nav.stops, [first]);
  assert.deepEqual(loops, [1]);
});

test('신림동 도로 종점에 직접 멈춘 채 3초 뒤 자동으로 돌아가도 정차 시간은 이어진다', async t => {
  const { nav, step, scans } = await drive(t, [final]);
  step(final, 0);
  step(final, 3000);
  nav.resume();
  step(final, 3010, 40, true, false);
  assert.equal(nav.holding, true);
  await settle();
  step(final, 5999, 40, true, false);
  assert.deepEqual(scans, []);
  step(final, 6000, 40, true, false);
  assert.deepEqual(scans, [final.id]);
  assert.deepEqual(nav.stops, [first]);
  assert.equal(nav.scanningStop, undefined);
});

test('복귀 중 화면을 복구하면 이전 신림동 스캔을 다시 보내지 않는다', () => {
  const events = [];
  const run = argosRun([first, final], null, (_, detail) => events.push(detail));
  run.resume([final.id], first, true);
  assert.equal(run.scanned(final.id), false);
  assert.deepEqual(events, []);
});

test('도로 종점에서 9m 이상 떨어지거나 움직이면 정차 시간을 처음부터 센다', async t => {
  const { step, scans } = await drive(t, [final]);
  step(final, 0, 49);
  step(final, 7000, 49);
  step(final, 8000, 48);
  step(final, 13999, 48, false);
  step(final, 14000, 48);
  step(final, 19999, 48);
  assert.deepEqual(scans, []);
  step(final, 20000, 48);
  assert.deepEqual(scans, [final.id]);
});

test('반경 밖의 도로 종점이나 자동 조종이 건너뛴 경로는 수동 도착으로 세지 않는다', async t => {
  const { step, scans } = await drive(t, [final], final.radiusM + 1);
  step(final, 0);
  step(final, 7000);
  step(final, 8000, final.radiusM, true, false);
  step(final, 15000, final.radiusM, true, false);
  assert.deepEqual(scans, []);
});

test('복귀 중 신림동을 벗어났다가 거듭 도착해도 다시 스캔하거나 재기동하지 않는다', async t => {
  const { nav, step, scans, reboot, loops, departure } = await drive(t, [first, hongdae, final]);
  step(first, 0, 0, false);
  step(hongdae, 100, 0, false);
  await settle();
  step(final, 200); step(final, 6200); reboot(1);
  step(final, 6300);
  assert.equal(departure.returning, true);
  nav.set([final], false);
  await settle();
  step(final, 6400);
  step(final, 6500, final.radiusM + 1);
  step(final, 6600); step(final, 12600);
  reboot(2);
  step(final, 12700);
  assert.deepEqual(scans, [first.id, hongdae.id, final.id]);
  assert.deepEqual(loops, [1]);
});

test('복귀 중 경로를 다시 고르면 새 경로를 모두 출력한 뒤에만 출발한다', () => {
  let choice = plans[0];
  const requests = [];
  const departure = argosDeparture(first, () => choice, (stops, token, failed) => {
    if (stops.length) requests.push({ stops, token, failed });
  });
  departure.begin();
  departure.reselect();
  assert.equal(departure.canDepart(first, 0), false);
  assert.equal(requests.length, 0);
  departure.logged();
  assert.equal(departure.canDepart(first, 1), false);
  choice = plans[1];
  departure.reselect();
  assert.equal(departure.canDepart(first, 1.1), false);
  assert.deepEqual(requests[1].stops, choice.stops.slice(1));
  requests[0].failed();
  departure.printed(requests[0].token);
  assert.equal(departure.canDepart(first, 5), false);
  assert.equal(departure.take(first), undefined);
  departure.printed(requests[1].token);
  assert.equal(departure.canDepart(first, 5.1), true);
  assert.equal(departure.take(first), choice);
  departure.reselect();
  assert.equal(departure.returning, false);
});

test('직접 몰아 홍대입구를 먼저 지나면 남아 있던 경유지보다 대흥동으로 먼저 안내한다', async t => {
  const { nav, step, scans } = await drive(t, [first, hongdae, daeheung, final]);
  step(daeheung, 0, 0, false);
  assert.deepEqual(scans, []);
  step(hongdae, 200, 0, false);
  await settle();
  assert.deepEqual(nav.stops, [daeheung, first, final]);
  step(daeheung, 400, 0, false);
  await settle();
  assert.deepEqual(nav.stops, [first, final]);
  assert.deepEqual(scans, [hongdae.id, daeheung.id]);
});
