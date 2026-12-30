// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 무장고를 연 채 뒤로 가기, 첫 화면 없이 연 페이지의 뒤로 가기, 2D에서 연 무장고의 취소를 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { armoryOnMap } from './battle/on-map/armory.js';
import { battleWarmth } from './battle/on-map/warm.js';
import { firstScreen } from './boot.js';
import { flightSpare } from './world-real/tile-stream.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const later = () => new Promise(done => setImmediate(done));
const none = () => {};
const control = { setAttribute: none, removeAttribute: none, style: { getPropertyValue: () => '', setProperty: none } };
globalThis.document = { hidden: false, querySelector: selector => selector === '[data-entry=battle]' ? control : null };
globalThis.location = { pathname: '/game-map/index.html', search: '' };
globalThis.dispatchEvent = () => true;
/** 작전 화면(operation.js)만 대역으로 바꾼다. 여닫는 차례는 작전 화면을 부르는 plan.js 의 것이다. */
let openScreen;
globalThis.entryBackOpen = options => openScreen(options);
const stub = 'data:text/javascript,' + encodeURIComponent('export const openOperation = options => globalThis.entryBackOpen(options);');
registerHooks({ resolve: (id, context, next) => id === '../operation.js' && context.parentURL?.endsWith('/on-page/plan.js') ? { shortCircuit: true, url: stub } : next(id, context) });
const { operationPlan } = await import('./battle/on-page/plan.js');

function armoryOf({ prepare = async () => {} } = {}) {
  const calls = [];
  let done;
  const prepared = { view: {}, position: none, previewLights: on => calls.push('빛 ' + on),
    armory: { open: () => { calls.push('열림'); return new Promise(resolve => { done = resolve; }); }, shut: () => { calls.push('닫힘'); done?.(); } } };
  const armory = armoryOnMap({ session: { prepared }, gate: { closed: false, mark: none }, flight: {}, spots: { point: none },
    world: { prepareBattle: prepare, prepareBattleDetails: async () => {}, approach: none } });
  return { calls, armory, open: signal => armory.open([0, 0], undefined, signal) };
}

test('투입 화면이 닫히면 그 위에 연 무장고도 닫힌다', async () => {
  const { calls, armory, open } = armoryOf(), life = new AbortController(), opened = open(life.signal);
  await later();
  assert.deepEqual(calls, ['빛 true', '열림']);
  assert.ok(armory.over);
  life.abort();
  await later();
  assert.deepEqual(calls, ['빛 true', '열림', '닫힘', '빛 false']);
  assert.equal(armory.over, undefined);
  await opened;
});

test('무장고를 준비하다 투입 화면이 닫히면 무장고를 열지 않는다', async () => {
  let ready;
  const { calls, open } = armoryOf({ prepare: () => new Promise(done => { ready = done; }) }), life = new AbortController(), opened = open(life.signal);
  await later();
  life.abort(); ready();
  await opened;
  assert.deepEqual(calls, []);
});

test('전투를 만들기 전에 연 무장고는 막 뒤에서 전투를 만든다', async () => {
  const log = [], session = {}, prepared = { view: {}, position: none, previewLights: none, armory: { open: async () => { log.push('열림'); }, shut: none } };
  const armory = armoryOnMap({ session, gate: { mark: none }, flight: {}, spots: { point: none }, veil: on => log.push(on ? '가림' : '보임'),
    warmth: { async load(start, cover) { log.push('만듦 ' + Boolean(cover)); session.prepared = prepared; } }, world: { prepareBattle: async () => {}, prepareBattleDetails: async () => {}, approach: none } });
  await armory.open([0, 0], { close: () => log.push('막 걷음') });
  assert.deepEqual(log, ['가림', '만듦 true', '보임', '막 걷음', '열림']);
});

test('전투를 준비하는 쪽이 부르는 함수는 모두 있다', () => {
  const warmth = battleWarmth({ tiles: {}, session: {}, flight: {} });
  for (const file of ['armory', 'entry', 'index', 'stage', 'starts'])
    for (const [, name] of read(`./battle/on-map/${file}.js`).matchAll(/\bwarmth\.(\w+)/g)) assert.ok(name in warmth, `${file}.js 의 warmth.${name}`);
});

test('작전 화면이 떠 있는 동안에만 뒤의 지도를 가리고, 무장고를 여는 동안에는 보인다', async () => {
  const hides = [];
  openScreen = async ({ preview, armory }) => { await preview([0, 0]); hides.push('지음'); armory([0, 0]); await later(); return undefined; };
  const mode = { battleReady: true, hideMap: on => hides.push(on), async previewOperation() {}, clearOperationPreview: none, openArmory: (at, cover, signal) => new Promise(done => signal.addEventListener('abort', done)) }, renderer = { mode };
  const screen = operationPlan({ city: {}, base: '', files: { index: async () => ({}) }, guard: { run: work => work() } });
  screen.begin();
  await screen.choose({ center: none, cancelled: () => false, cover: none, map: { renderer: () => renderer, stage: () => mode, standing: none, tiled: none } });
  assert.deepEqual([hides.slice(0, 3), hides.at(-1)], [[true, '지음', false], false]);
  hides.length = 0;
  openScreen = async ({ preview }) => { await preview([0, 0]); return {}; };
  screen.begin();
  assert.ok(await screen.choose({ center: none, cancelled: () => false, cover: none, map: { renderer: () => renderer, stage: () => mode, standing: none, tiled: none } }));
  assert.deepEqual(hides, [true], '작전을 고르고 닫으면 투입이 이어받을 때까지 가려 둔다');
  screen.end([{ renderer }]);
  assert.deepEqual(hides, [true, false]);
});

test('작전 화면이 닫히면 무장고의 정리가 끝날 때까지 투입을 넘기지 않는다', async () => {
  const calls = [];
  const mode = {
    battleReady: true,
    openArmory: (_at, _cover, signal) => new Promise(done => signal.addEventListener('abort', async () => {
      calls.push('무장고 닫힘');
      await later();
      calls.push('무장고 정리');
      done();
    })),
  };
  const screen = operationPlan({ city: {}, files: { index: async () => ({}) }, guard: { run: work => work() } });
  const chosen = { origin: { at: [0, 0] } };
  openScreen = async ({ armory, launch }) => { armory([0, 0]); await later(); launch(); return chosen; };
  screen.begin();
  assert.equal(await screen.choose({
    center: none, cancelled: () => false, cover: none, launch: () => calls.push('오프닝 시작'),
    map: { renderer: () => ({ mode }), stage: () => mode, standing: none, tiled: none },
  }), chosen);
  calls.push('투입');
  assert.deepEqual(calls, ['오프닝 시작', '무장고 닫힘', '무장고 정리', '투입']);
});

test('첫 화면 주소만 첫 화면으로 본다', () => {
  const at = (path, query = '') => firstScreen(path, new URLSearchParams(query));
  assert.equal(at('/'), true);
  assert.equal(at('/', 'measure=1'), true);
  assert.equal(at('/game-map/home.html'), true);
  assert.equal(at('/', 'city=seoul&view=3d&region=jongno'), false);
  assert.equal(at('/game-map/index.html'), false);
});

/** 전투의 한 동작을 그대로 돌린다. 건네지 않은 이름은 아무 일도 하지 않는 값이다. */
function runBattle(name, given) {
  const none = new Proxy(function () {}, { get: (_, key) => key === Symbol.iterator ? function* () {} : key === Symbol.toPrimitive ? () => 0 : none, set: () => true, apply: () => none });
  const body = read('./battle/index.js').match(new RegExp(`\\n    ${name}\\(\\) \\{([\\s\\S]*?)\\n    \\},`))[1];
  const scope = new Proxy(given, { has: (_, key) => typeof key === 'string' && key !== 'undefined', get: (own, key) => key === Symbol.unscopables ? undefined : key in own ? own[key] : key === 'Object' ? Object : none, set: (own, key, value) => { own[key] = value; return true; } });
  new Function('scope', `with (scope) { ${body} }`)(scope);
}

test('잔해가 선 조각은 전투하는 동안만 붙들어, 첫 화면이 예약한 칸을 막지 않는다', () => {
  const field = new Proxy({ keepRuins: tile => tile.ruined }, { get: (own, key) => own[key] ?? (() => {}) }), hooks = {};
  const near = [0, 1, 2].map(i => ({ id: 't' + i, offset: [i * 480, 0], state: 'built', group: { visible: false }, ruined: i === 2 }));
  const spare = () => flightSpare(near, { x: 0, z: 0 }, 't0', undefined, tile => tile.id === 't1' || hooks.keepTile?.(tile))?.id;
  let queued = 1;
  Object.assign(field, { boards: { settle() {} }, queue: { clear() { queued = 0; } } });
  runBattle('enter', { field, hooks });
  assert.equal(spare(), undefined, '전투하는 동안에는 잔해를 붙든다');
  runBattle('dispose', { field, hooks });
  assert.equal(spare(), 't2', '전투를 떠나면 그 칸을 내준다');
  assert.equal(queued, 0, '예약한 발사를 비운다');
  assert.doesNotMatch(read('./battle/field.js'), /hooks\.keepTile/);
});
