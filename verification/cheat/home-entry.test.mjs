// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 앱과 휴대폰의 검사가 전투에 들어가는 글(home-entry.js)을 대역 화면에서 돌린다. 기다리는 시간은 바로 지나간다. 대역은 모르는 선택자를 받으면 실패한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import regions from '../../game-map/geodata/cities/seoul/regions.json' with { type: 'json' };
import { battleStart } from '../../game-map/src/battle/entry.js';
import { clockAfter, clockNow, clockText, sunAt } from '../../game-map/src/sun-path.js';
import { entryScript, homeAddress, oldAddress, openingDay, usual } from './home-entry.mjs';

const text = entryScript(), order = regions.map(({ id }) => id);
const frame = { shift: id => [order.indexOf(id) * 900, order.indexOf(id) * -300], point: (longitude, latitude) => [(longitude - 126.9) * 88000, (37.6 - latitude) * 111000] };
const seoul = { id: 'seoul' };

/** `opens` 가 거짓이면 투입을 눌러도 작전 화면이 뜨지 않고, `stuckClock` 이면 시계가 돌지 않고, `state` 는 조각의 상태, `pushed` 는 전차가 밀린 거리다. `old` 는 주소로 전투가 열린 옛 판이다. */
function standIn({ address = homeAddress(), old = false, split = true, error, loading = false, city = 'seoul', opens = true, stuckClock = false, state = 'built', pushed = 0, seed } = {}) {
  let now = 0, url = new URL(address, 'http://localhost/');
  const app = { screen: old ? 'battle' : 'home', gestures: [], locks: [], placed: [], city, operation: false, clock: old ? { day: clockNow().day, minute: 840 } : { day: openingDay, minute: 1150 } };
  const tank = { position: { x: 0, z: 0 }, rotation: { y: 0 } };
  const stand = ({ at: [x, z], yaw }) => { Object.assign(tank.position, { x: x + pushed, z }); tank.rotation.y = yaw; app.placed.push([x, z]); };
  const battle = { game: {}, world: { frame }, tankRoot: tank, position: stand, field: { clock: 5, seeded: true, seed: seed ?? Number(url.searchParams.get('seed')), lockDrive: on => app.locks.push(on), ready2: () => true, tiles: new Map([['a', { state }]]) } };
  if (old) stand(battleStart(frame, { region: 'yongsan', city: seoul, center: frame.point(126.990997, 37.566344) }));
  const map = () => new URL('/game-map/' + (split ? 'battle' : 'index') + '.html?city=seoul&view=3d&battle=1&debug&seed=' + url.searchParams.get('seed'), url);
  const key = { disabled: false, closest: () => null, checkVisibility: () => true, click() {
    app.gestures.push('투입'); app.operation = opens;
    if (split) { app.screen = 'setup'; url = map(); }
  } };
  const go = { click() { app.gestures.push('출발'); app.operation = false; app.screen = 'battle'; url = map(); } };
  const turn = { dataset: { get city() { return app.city; } }, click() { app.gestures.push('도시'); app.city = 'seoul'; } };
  const dial = { getAttribute: name => ({ 'aria-valuenow': String(app.clock.minute), 'aria-description': `해 뜨는 시각 ${clockText(sunAt(app.clock.day, 720).rise)} · 해 지는 시각 ${clockText(sunAt(app.clock.day, 720).set)}` })[name] };
  const found = {
    'dialog.frame-stalled': () => error === 'stalled' ? {} : null, '#boot[data-error]': () => error === 'boot' ? {} : null, '#overlay[data-error]': () => null,
    '#boot:not([hidden]):not([data-loading]) [data-entry=battle]': () => app.screen === 'home' && !loading ? key : null,
    '.boot-turn': () => turn, '.argos-operation[open] [data-go]:enabled': () => app.operation ? go : null,
    '.argos-operation[open], [data-entry][aria-busy=true]': () => app.operation ? {} : null,
    '#boot': () => app.screen === 'home' ? { hidden: false } : null, '#overlay': () => ({ hidden: true }),
    '#timeline .time-dial': () => dial, '#timeline': () => ({ dispatchEvent({ deltaY }) { app.gestures.push('시계'); if (!stuckClock) app.clock = clockAfter(app.clock, -deltaY / 10); } }),
  };
  const document = { body: { dataset: { page: split ? 'home' : undefined }, hasAttribute: name => name === 'data-battle' && app.screen === 'battle' }, querySelector(selector) { if (!found[selector]) throw new Error('대역이 모르는 선택자: ' + selector); return found[selector](); } };
  const window = { get __battle() { return app.screen === 'battle' ? battle : undefined; } };
  class WheelEvent { constructor(_, { deltaY }) { this.deltaY = deltaY; } }
  class PerformanceObserver { observe() { app.gestures.push('오프닝 넘기기'); } }
  const kept = new Map(), sessionStorage = { setItem: (key, value) => kept.set(key, value), getItem: key => kept.get(key), removeItem: key => kept.delete(key) };
  const context = { window, document, sessionStorage, WheelEvent, PerformanceObserver, URLSearchParams, performance: { now: () => now }, setTimeout(done, ms) { now += ms; setImmediate(done); },
    location: { get pathname() { return url.pathname; }, get search() { return url.search; } }, history: { state: null, replaceState(_, __, next) { url = new URL(next, url); } } };
  runInNewContext(text, context);
  const run = async given => {
    const entered = await window.lqEntry.run(given);
    if (entered || app.screen !== 'setup') return entered;
    assert.equal(url.pathname, '/game-map/battle.html');
    runInNewContext(text, context);
    return window.lqEntry.run(given);
  };
  return { app, run, query: () => url.searchParams };
}
const failsWith = (options, given, why) => assert.rejects(standIn(options).run(given), error => why.test(error.message));

test('첫 화면의 투입과 출발 단추를 눌러 들어가 정한 시각과 출발 자리, 씨앗으로 선다', async () => {
  const { app, run, query } = standIn(), told = await run();
  assert.deepEqual(app.gestures, ['투입', '오프닝 넘기기', '출발', '시계']);
  assert.deepEqual([app.clock.day, app.clock.minute], [(clockNow().day - 1) % 365 + 1, 840]);
  const { at } = battleStart(frame, { region: usual.region, city: seoul, center: frame.point(126.990997, 37.566344) });
  assert.deepEqual(app.placed.at(-1), at, '주소로 열던 전투와 같은 자리다');
  assert.deepEqual(app.locks, [true, false], '재기 전에 운전을 돌려준다');
  assert.deepEqual([query().get('at'), query().get('clock'), query().get('seed')], [usual.at, usual.clock, usual.seed], '재는 대본이 읽을 값');
  assert.deepEqual([told.seed, told.clock, told.at], [2, usual.clock, usual.at]);
});
test('부르기 전에는 아무것도 누르지 않는다', async () => {
  const { app } = standIn();
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual([app.screen, app.gestures], ['home', []]);
});
test('자리를 주지 않으면 구역의 출발 자리에 서고, 다른 도시가 골라져 있으면 서울로 넘긴다', async () => {
  const { app, run, query } = standIn({ city: 'gwangju' });
  await run({ at: null, clock: '13:51' });
  assert.deepEqual(app.gestures.slice(0, 3), ['도시', '투입', '오프닝 넘기기']);
  assert.deepEqual(app.placed.at(-1), battleStart(frame, { region: 'yongsan', city: seoul }).at);
  assert.equal(app.clock.minute, 831); assert.equal(query().has('at'), false);
});
test('조건을 확인하지 못하면 까닭을 적고 실패한다', async () => {
  await failsWith({ loading: true }, {}, /첫 화면의 투입 단추: 120초/);
  await failsWith({ error: 'boot' }, {}, /첫 화면이 열리지 않았습니다/);
  await failsWith({ error: 'stalled' }, {}, /화면이 멈췄습니다/);
  await failsWith({ opens: false }, {}, /출발 단추: 90초/);
  await failsWith({ stuckClock: true }, {}, /오늘 14:00 의 시계/);
  await failsWith({ state: 'fetching' }, {}, /지도 조각/);
  await failsWith({ pushed: 5 }, {}, /출발 자리에 서지 않았습니다/);
  await failsWith({ seed: 9 }, {}, /씨앗이 다릅니다/);
  await failsWith({}, { region: 'jongno' }, /yongsan 의 지도만/);
  await failsWith({}, { region: 'busan' }, /모르는 구역/);
  await failsWith({}, { clock: '25:00' }, /시각을 읽지 못했습니다/);
  await failsWith({}, { entry: 'adress' }, /모르는 입장 방법/);
});
test('옛 판은 주소로 열고 아무것도 누르지 않는다. 새 판을 옛 판으로 적으면 실패한다', async () => {
  const { app, run } = standIn({ address: oldAddress(), old: true }), placed = app.placed.length;
  await run({ entry: 'address' });
  assert.deepEqual([app.gestures, app.locks, app.placed.length], [[], [], placed]);
  await failsWith({}, { entry: 'address' }, /주소로 전투를 열지 않습니다/);
  await failsWith({ address: oldAddress(), old: true }, { entry: 'address', clock: '15:00' }, /오늘 15:00/);
});
test('첫 화면의 주소에는 전투나 자리가 없고, 옛 주소는 그대로다', () => {
  assert.equal(homeAddress(), 'game-map/home.html?debug&seed=2');
  assert.equal(homeAddress({ seed: 7 }), 'game-map/home.html?debug&seed=7');
  assert.equal(oldAddress(), 'game-map/index.html?city=seoul&view=3d&battle=1&light=day&debug&region=yongsan&at=37.566344,126.990997&clock=14:00&seed=2');
});
