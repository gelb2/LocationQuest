// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 무장고를 연 채 뒤로 가기, 첫 화면 없이 연 페이지의 뒤로 가기, 2D에서 연 무장고의 취소를 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { armoryOnMap } from './battle/on-map/armory.js';
import { battleWarmth } from './battle/on-map/warm.js';
import { firstScreen } from './boot.js';
import { modeChanger } from './mapped/change-mode.js';
import { mapOpening } from './mapped/opening/index.js';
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
  for (const file of ['armory', 'entry', 'index', 'leave', 'stage', 'starts'])
    for (const [, name] of read(`./battle/on-map/${file}.js`).matchAll(/\bwarmth\.(\w+)/g)) assert.ok(name in warmth, `${file}.js 의 warmth.${name}`);
});

/** 진짜 작전 화면과 모드 바꾸기를 이어 투입 화면을 한 번 여닫는다. `during` 은 화면이 떠 있는 동안 할 일이다. */
async function plan(during, intro, calls = []) {
  const life = { signal: new AbortController().signal };
  let modes;
  openScreen = options => during(options, modes.visits);
  const mode = { battleReady: true, clearOperationPreview: () => calls.push('미리보기 지움'),
    openArmory: (at, cover, signal) => new Promise(done => signal.addEventListener('abort', () => { calls.push('무장고 닫힘'); setTimeout(() => { calls.push('무장고 정리'); done(); }, 5); })) };
  const renderer = { tiled: true, mode, looking: () => undefined };
  const map = { renderer, choose: async view => calls.push(view + '로 연 주소'), signal: life.signal, views: () => [{ renderer }], coords: point => point, rollback: none, setAside: () => { calls.push('2D로'); return '2D 지도'; } };
  const screen = operationPlan({ city: {}, base: '', files: { index: async () => ({}) }, guard: { run: work => work() } });
  // 투입은 고른 작전의 자리를 묻는 데서 시작한다. 거기서 멈춰 차례만 본다.
  const spy = Object.create(screen, { placeOf: { value: () => { calls.push('투입'); throw new Error('여기까지'); } } });
  const said = console.error; console.error = none;
  globalThis.fetch = async () => ({});
  try {
    const boot = { onScreen: true, loading: false, descending: none, failed: none, leave: none };
    modes = modeChanger({ battle: false, boot, map, plan: spy, field: { guard: {}, broke: none, over: none }, fade: none, day: {}, host: {}, cover: () => ({ close: none }), address: none, intro,
      page: { leaving: none, prefetch: none, say: none, controls: none, aside: view => calls.push('화면은 ' + view) } });
    await modes.accept('battle');
    await later();
  } finally { console.error = said; }
  return calls;
}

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

test('첫 화면의 작전 화면에서 뒤로 가면 무장고를 닫고 정리하며, 지도 주소가 나와도 탐색을 열지 않는다', async () => {
  assert.deepEqual(await plan(async ({ armory }, visits) => { armory([0, 0]); await later(); visits.visit(new URLSearchParams('view=2d')); }),
    ['무장고 닫힘', '무장고 정리', '미리보기 지움', '2D로', '화면은 2D 지도']);
});

test('투입은 무장고를 정리한 뒤에 한다', async () => {
  const calls = await plan(async ({ armory }) => { armory([0, 0]); await later(); return { origin: { at: [0, 0] } }; });
  assert.deepEqual(calls.slice(0, 3), ['무장고 닫힘', '무장고 정리', '투입']);
});

test('출격하기를 누르면 오프닝이 덮고, 투입하지 못하면 바로, 그 사이 뒤로 갔으면 그 화면이 선 뒤에 걷는다', async () => {
  const log = [], chosen = { origin: { at: [0, 0] } };
  let on = false;
  const intro = { wake: () => log.push('깨움'), begin() { on = true; log.push('시작'); }, drop() { if (on) log.push('걷음'); on = false; } };
  await plan(async ({ launch }) => { launch(); return chosen; }, intro);
  assert.deepEqual(log.splice(0), ['깨움', '시작', '걷음'], '투입하지 못했다');
  await plan(async ({ launch }, visits) => { launch(); visits.visit(new URLSearchParams('view=2d')); return chosen; }, intro, log);
  assert.deepEqual(log.splice(0), ['깨움', '시작', '미리보기 지움', '2D로', '화면은 2D 지도', '걷음'], '뒤로 갔다. 투입하지 않고 첫 화면에 머문 뒤에 걷는다');
  await plan(async () => undefined, intro);
  assert.deepEqual(log, ['깨움'], '고르지 않고 닫았다');
});

test('투입하지 않으면 뒤에서 만든 3D 지도를 치우고 2D 지도로 되돌린다. 다시 3D를 누르면 그 지도를 쓴다', async t => {
  const calls = [], made = [];
  const box = () => { const names = new Set(), one = new EventTarget(); return Object.assign(one, { classList: { add: name => names.add(name), remove: name => names.delete(name), contains: name => names.has(name) }, remove() { host.list = host.list.filter(each => each !== one); } }); };
  const host = { list: [], dataset: {}, get firstElementChild() { return this.list[0]; }, append(one) { this.list.push(one); }, replaceChildren(...all) { this.list = all; }, querySelector() { return this.list.find(one => one.classList.contains('mode-staged')); } };
  const before = globalThis.document;
  globalThis.document = { ...before, createElement: box };
  t.after(() => { globalThis.document = before; });
  const scene = name => ({ name, lite: name === '3D', manifest: { originWgs84: [127, 37], bounds: [-100, -100, 100, 100] }, places: { landmarks: [] } });
  const map = mapOpening({ host, onBoot: none, places: { upcoming: Promise.resolve({}), configuration: new URLSearchParams(), inCity: () => false },
    files: { load: async () => ({ tiles: {}, regions: { jongno: [200000, 550000] }, grid: { west: 199520, north: 550480, size: 960 } }), places: async () => scene('3D'), scene: async () => scene('2D'), ring: async () => undefined, dropScene: none, dropRing: none },
    page: { settled: undefined, leaving: none, refuses2d: () => false, wantsTiles: () => true, needsTiles: () => undefined, starting: none, forget: none, restored: none, coming: none, goal: none, region: () => 'jongno', modules: async () => ({}), sun: none, prepare: none, placed: none, shown: none, opened: none, ended: none,
      whole: async () => {}, uncover: none, returned: () => calls.push('남긴 지도로'), failed: (next, failure, error) => { throw error; },
      make: async (module, mount, { next }) => { made.push(next); return { name: next, tiled: next === '3d', mode: next === '3d' ? { battleReady: true } : undefined, view: none, light: none, destroy: () => calls.push('버림 ' + next), suspend: on => calls.push(next + ' 쉼 ' + on), restore: none }; } } });
  await map.choose('2d');
  const [flat] = host.list;
  await map.choose('3d', true);
  assert.deepEqual([map.renderer.name, host.list.length], ['3d', 2]);
  assert.equal(map.setAside().renderer.name, '2d');
  assert.deepEqual([map.renderer.name, map.mode, map.parked, host.list], ['2d', '2d', true, [flat]]);
  assert.equal(map.setAside(), undefined, '두 번 치우지 않는다');
  await map.choose('3d');
  assert.deepEqual([map.renderer.name, map.mode, map.parked, made], ['3d', '3d', false, ['2d', '3d']]);
  assert.deepEqual(calls, ['3d 쉼 true', '버림 2d', '3d 쉼 false', '남긴 지도로']);
});

test('첫 화면 주소만 첫 화면으로 본다', () => {
  const at = (path, query = '') => firstScreen(path, new URLSearchParams(query));
  assert.equal(at('/'), true);
  assert.equal(at('/', 'measure=1'), true);
  assert.equal(at('/game-map/home.html'), true);
  assert.equal(at('/', 'city=seoul&view=3d&region=jongno'), false);
  assert.equal(at('/game-map/index.html'), false);
});

test('첫 화면 없이 연 페이지에서 첫 화면까지 뒤로 가면 페이지를 새로 연다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const kept = globalThis.location;
  t.after(() => { globalThis.location = kept; });
  const go = async (path, query, battle = false) => {
    const calls = [];
    globalThis.location = { pathname: path, search: '', reload: () => calls.push('새로 엶'), replace: () => calls.push('새로 엶') };
    globalThis.window = { location: globalThis.location };
    const { visits } = modeChanger({ battle, map: { choose: async view => calls.push(view) }, plan: {}, field: { drop: () => calls.push('전투 자리 지움') }, page: { leaving: () => calls.push('코스 끝냄') } });
    await visits.visit(new URLSearchParams(query));
    return calls;
  };
  assert.deepEqual(await go('/', ''), ['새로 엶'], '둘러보기에서 나오면 저장한 전투 자리를 남긴다');
  assert.deepEqual(await go('/', '', true), ['전투 자리 지움', '새로 엶']);
  assert.deepEqual(await go('/', 'city=seoul&view=2d'), ['코스 끝냄', '2d']);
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
