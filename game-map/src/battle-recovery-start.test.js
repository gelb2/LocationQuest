// 정본: [뒤로 내렸다 돌아올 때](../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { argosRun } from './battle/argos-run.js';
import { euljiro, sillim } from './battle/argos-order.js';
import { createArgos } from './battle/argos/story.js';
import { places } from './battle/argos/tables.js';
import { journal } from './battle/argos/journal.js';
import { openBreach } from './battle/breach.js';
import { recoveryStart } from './battle/recovery-start.js';
import { battleStorage, cityStorage } from './shared/storage.js';

const hook = registerHooks({
  resolve: (id, context, next) => id.endsWith('.css') ? { shortCircuit: true, url: 'data:text/javascript,' } : next(id, context),
});
const { openArgos } = await import('./battle/argos/index.js').finally(() => hook.deregister());

const hongdae = [...places.keys()][1];
const stops = [euljiro, hongdae, sillim].map((id, i) => ({ id, at: [i * 5000, 0], radiusM: 50, tier: 'CORE', final: id === sillim }));

function battle(t) {
  const values = new Map(), opened = [];
  let writes = 0;
  t.after(() => opened.forEach(argos => argos.dispose()));
  const disk = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { writes++; values.set(key, String(value)); }, removeItem: key => values.delete(key) };
  const page = new EventTarget(), node = () => new Proxy(new EventTarget(), {
    get: (target, key) => key in target ? typeof target[key] === 'function' ? target[key].bind(target) : target[key]
      : key === 'dataset' || key === 'style' || key === 'classList' ? new Proxy({}, { get: () => () => {} }) : key === 'children' || key === 'options' ? [] : () => node(),
  });
  const given = {
    window: Object.assign(page, { history: {} }), addEventListener: page.addEventListener.bind(page), removeEventListener() {},
    matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    document: Object.assign(new EventTarget(), { createElement: node, createElementNS: node, createTextNode: node, getElementById: node, querySelectorAll: () => [] }),
  };
  for (const [key, value] of Object.entries(given)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  function open(fresh, city = 'seoul') {
    const records = battleStorage(disk), tank = { position: { x: 7, y: 0, z: 9 }, rotation: { y: 1 } };
    const field = { records, clock: 0, tick: 1, seed: 3, waves: { number: 4 }, stats: { driven: 0, breachUsed: {} }, ford: { wet: false } };
    const breach = openBreach({ field, records: cityStorage(records, city) });
    const argos = openArgos({ field, library: { play: () => true }, frame: { point: () => [1e5, 1e5] }, city: { id: city }, query: new URLSearchParams(),
      position: tank.position, gunPitch: { rotation: { x: 0 } } });
    opened.push(argos);
    // 경로와 방문은 서울에만 있다.
    const run = city === 'seoul' ? argosRun(stops, records, (type, detail) => page.dispatchEvent(Object.assign(new Event('lq:argos-' + type), { detail })), false, argos.canFinish) : undefined;
    argos.start(); breach.start(fresh);
    if (fresh) { argos.deploy({ fresh, automatic: true }); run?.deploy(true); argos.checkpoint(); }
    const navigation = { checkpoint: () => ({ scanned: stops.filter(({ id }) => run?.scanned(id)).map(({ id }) => id) }) };
    return { field, argos, run, breach, start: () => recoveryStart({ field, tank, argos, navigation, debrief: { checkpoint: () => ({}) } }) };
  }
  const scan = ({ run }, stop) => { for (const at of [0, 9000]) run.update(...stop.at, at, stop, true, true, false, false); };
  return { disk, open, scan, writes: () => writes };
}
const saved = disk => ({ argos: JSON.parse(disk.getItem('lq:argos')), visits: JSON.parse(disk.getItem('lq-battle-argos')).visits, gauge: JSON.parse(disk.getItem('lq:breach'))?.gauge ?? 0 });

test('자리를 적는 순간 스캔·격파·주행·게이지도 같은 값으로 적어, 앱이 죽어도 완주로 이어진다', t => {
  const { disk, open, scan } = battle(t), live = open(true);
  scan(live, stops[0]); scan(live, stops[1]);
  live.field.stats.driven = 9000; live.argos.step(0);
  for (let i = 0; i < 50; i++) { live.field.argos.kill({ kind: 'light', country: 'US', name: 'Stryker' }); live.breach.kill({ kind: 'light' }); }
  const at = live.start();
  assert.deepEqual([at.at, at.yaw, at.wave, at.seed, at.navigation.scanned], [[7, 9], 1, 4, 3, [hongdae]]);
  // 여기서 앱이 죽는다. 적힌 것만 남는다.
  const { argos, visits, gauge } = saved(disk);
  assert.deepEqual([argos.kills, argos.driven, argos.scanned, visits, gauge], [50, 9000, [euljiro, hongdae], { [euljiro]: 1, [hongdae]: 1 }, 45]);
  assert.ok(argos.chapters.includes(4));
  assert.equal(open(false).argos.canFinish(), true);
});

test('스캔을 마친 순간에는 적고, 격파할 때는 적지 않는다', t => {
  const { disk, open, scan, writes } = battle(t), live = open(true);
  scan(live, stops[0]);
  assert.deepEqual([saved(disk).argos.scanned, saved(disk).visits, saved(disk).gauge], [[euljiro], { [euljiro]: 1 }, 10]);
  const before = writes();
  for (let i = 0; i < 200; i++) { live.field.argos.kill({ kind: 'heavy', country: 'US', name: 'M1A2' }); live.breach.kill({ kind: 'heavy' }); }
  assert.equal(writes(), before);
});

test('경기 광주의 격파·주행·게이지는 광주 이름으로 적고, 서울의 값은 읽지도 바꾸지도 않는다', t => {
  const { disk, open } = battle(t);
  const seoul = { 'lq:argos': JSON.stringify({ version: 1, kills: 700, driven: 5000 }), 'lq:argos-journal': '{"version":1}', 'lq:breach': JSON.stringify({ gauge: 90 }) };
  for (const [key, value] of Object.entries(seoul)) disk.setItem(key, value);
  const live = open(false, 'gwangju');
  live.field.stats.driven = 900; live.argos.step(0);
  for (let i = 0; i < 5; i++) { live.field.argos.kill({ kind: 'light', country: 'US', name: 'Stryker' }); live.breach.kill({ kind: 'light' }); }
  live.start();
  const own = cityStorage(disk, 'gwangju'), { kills, driven } = JSON.parse(own.getItem('lq:argos'));
  assert.deepEqual([kills, driven], [5, 900]);
  const { gauge } = JSON.parse(own.getItem('lq:breach'));
  assert.ok(gauge > 0 && gauge < 90, String(gauge));
  for (const [key, value] of Object.entries(seoul)) assert.equal(disk.getItem(key), value, key);
});
