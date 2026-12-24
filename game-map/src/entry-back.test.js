// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 무장고를 연 채 뒤로 가기, 첫 화면 없이 연 페이지의 뒤로 가기, 2D에서 연 무장고의 취소를 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as bootModule from './boot.js';
import { flightSpare } from './world-real/tile-stream.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const explorer = read('./mapped/explorer.js'), map = read('./world-real/map.js');
const AsyncFunction = (async () => {}).constructor;
/** 코드의 한 함수를 이름 붙은 값만 바꿔 그대로 돌린다. */
const lift = (source, pattern, names) => new Function(...names, `return ${source.match(pattern)[0]};`);
const later = () => new Promise(done => setImmediate(done));

function armoryOf({ prepare = async () => {} } = {}) {
  const calls = [];
  let done;
  const prepared = { view: {}, position() {}, previewLights: on => calls.push('빛 ' + on),
    armory: { open: () => { calls.push('열림'); return new Promise(resolve => { done = resolve; }); }, shut: () => { calls.push('닫힘'); done?.(); } } };
  const body = map.match(/async openArmory\(([^)]*)\) \{([\s\S]*?)\n      \},/);
  const names = ['tiles', 'closed', 'battle', 'previewPoint', 'flyover', 'prepared', 'world', 'warmBehindCover', 'beforeDescent', 'prepare', 'operationPreview'];
  const run = new AsyncFunction(...names, ...body[1].split(',').map(name => name.trim()), 'let armoryView, dirty;' + body[2]);
  const world = { prepareBattle: prepare, prepareBattleDetails: async () => {}, approach() {} };
  return { calls, open: signal => run({}, false, undefined, () => ({ x: 0, z: 0 }), undefined, prepared, world, async () => {}, async () => {}, () => {}, undefined, [0, 0], undefined, signal) };
}

test('투입 화면이 닫히면 그 위에 연 무장고도 닫힌다', async () => {
  const { calls, open } = armoryOf(), life = new AbortController(), opened = open(life.signal);
  await later();
  assert.deepEqual(calls, ['빛 true', '열림']);
  life.abort();
  await later();
  assert.deepEqual(calls, ['빛 true', '열림', '닫힘', '빛 false']);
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

/** 투입 화면을 한 번 여닫는다. `during` 은 화면이 떠 있는 동안 할 일이다. */
async function plan(during) {
  const calls = [], names = ['prefetch', 'indexed', 'preparedOperation', 'visits', 'city', 'base', 'coords', 'choose', 'loadingCover', 'guard', 'changeMode', 'setAside', 'boot', 'bootOpening', 'status', 'chrome', 'shouldReload', 'reloadInFront', 'console'];
  const source = explorer.match(/async function planBattle\([\s\S]*?\n  \}\n/)[0];
  const renderer = { tiled: true, battleReady: true, clearOperationPreview: () => calls.push('미리보기 지움'),
    openArmory: (at, cover, signal) => new Promise(done => signal.addEventListener('abort', () => { calls.push('무장고 닫힘'); setTimeout(() => { calls.push('무장고 정리'); done(); }, 5); })) };
  const start = new Function('renderer', ...names, `let planning=false, switching=false; ${source} return planBattle;`)(renderer, () => {}, async () => ({}),
    { openOperation: options => during(options, calls) }, { pending: undefined, resume: () => calls.push('주소 따름') }, {}, '', () => {}, async () => {}, () => ({ close() {} }), { run: work => work() },
    async () => calls.push('투입'), () => calls.push('2D로'), undefined, undefined, {}, { open() {} }, () => false, () => {}, { error: error => calls.push(String(error)), warn() {} });
  await start();
  return calls;
}

test('뒤로 가면 무장고를 닫고 정리한 뒤에 주소를 따른다', async () => {
  assert.deepEqual(await plan(async ({ armory }) => { armory([0, 0]); await later(); }),
    ['무장고 닫힘', '무장고 정리', '미리보기 지움', '2D로', '주소 따름']);
});

test('투입은 무장고를 정리한 뒤에 한다', async () => {
  const calls = await plan(async ({ armory }) => { armory([0, 0]); await later(); return { origin: {} }; });
  assert.deepEqual(calls.slice(0, 3), ['무장고 닫힘', '무장고 정리', '투입']);
});

test('투입하지 않으면 뒤에서 만든 3D 지도를 치우고 2D 지도의 상태로 되돌린다', () => {
  const calls = [], mount = { classList: { remove: name => calls.push('떼기 ' + name) }, remove: () => calls.push('치움') };
  const names = ['host', 'stops', 'printStops', 'modeForControls', 'showRegion'];
  const source = explorer.match(/function setAside\(\) \{[\s\S]*?\n  \}\n/)?.[0] ?? 'function setAside(){}';
  const flat = { name: '2D' }, deep = { name: '3D', suspend: on => calls.push('쉼 ' + on) };
  const state = new Function('flat', 'deep', ...names, `let renderer=deep, data='3D 자료', opened='jongno', live='3D 장소', mode='3d', controller='3D', parked, selected=2, stopButtons=[1], previousView={renderer:flat,data:'2D 자료',live:'2D 장소',mode:'2d',controller:'2D'};
    ${source} setAside(); const once={renderer,data,live,mode,controller,parked,previousView,selected}; setAside(); return once;`)(flat, deep,
    { querySelector: () => mount }, { replaceChildren() {} }, () => calls.push('장소 목록'), view => calls.push('단추 ' + view), () => calls.push('이름'));
  assert.deepEqual([state.renderer, state.data, state.live, state.mode, state.controller, state.previousView, state.selected], [flat, '2D 자료', '2D 장소', '2d', '2D', undefined, -1]);
  assert.deepEqual(state.parked, { renderer: deep, data: '3D 자료', opened: 'jongno', live: '3D 장소', controller: '3D', mount });
  assert.deepEqual(calls, ['떼기 mode-staged', '치움', '쉼 true', '장소 목록', '단추 2d', '이름']);
});

test('첫 화면 주소만 첫 화면으로 본다', () => {
  const { firstScreen } = bootModule, at = (path, query = '') => firstScreen(path, new URLSearchParams(query));
  assert.equal(at('/'), true);
  assert.equal(at('/', 'measure=1'), true);
  assert.equal(at('/game-map/home.html'), true);
  assert.equal(at('/', 'city=seoul&view=3d&region=jongno'), false);
  assert.equal(at('/game-map/index.html'), false);
});

test('첫 화면 없이 연 페이지에서 첫 화면까지 뒤로 가면 페이지를 새로 연다', async () => {
  const source = explorer.match(/async function restoreAddress\(address\)\{[\s\S]*?\n  \}\n/)[0];
  const go = (path, query, boot) => {
    const calls = [], names = ['boot', 'battle', 'location', 'firstScreen', 'dropBattle', 'window', 'reloadInFront', 'choose', 'changeMode', 'visits', 'loading', 'parked'];
    new Function(...names, `${source} return restoreAddress;`)(boot, false, { pathname: path }, bootModule.firstScreen, () => calls.push('전투 자리 지움'), {}, () => calls.push('새로 엶'),
      async view => calls.push(view), async () => calls.push('모드'), {}, undefined, undefined)(new URLSearchParams(query));
    return calls;
  };
  assert.deepEqual(go('/', ''), ['전투 자리 지움', '새로 엶']);
  assert.deepEqual(go('/', 'city=seoul&view=2d'), ['2d']);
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
