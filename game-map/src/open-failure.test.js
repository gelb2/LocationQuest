import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { failureKinds, failureScreens } from '../../src/shared/failures.ts';
import { fetchChecked } from './mapped/load-scene.js';
import { GraphicsLost, cameClosed, leaveClosed, lostAtStart, lostFile, mayReopen, openFailure, reopened, shouldReload, tellFailure, watchScripts } from './mapped/open-failure.js';
import { ui as de } from './shared/copy/de.js';
import { ui as en } from './shared/copy/en.js';
import { ui as ja } from './shared/copy/ja.js';
import { letLostGo, solidContext } from './webgl-resources.js';

const pageOf = src => ({ querySelector: () => src && { getAttribute: () => src } });
function storage() {
  const kept = new Map();
  return () => ({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) });
}
const safari = new TypeError('Importing a module script failed.');
const chrome = new TypeError('Failed to fetch dynamically imported module: https://a/map-1.js');

test('배포로 없어진 파일을 찾으면 한 번만 새로 불러온다', () => {
  const store = storage();
  assert.equal(shouldReload(safari, { page: pageOf('/index-1.js'), store }), true);
  assert.equal(shouldReload(safari, { page: pageOf('/index-1.js'), store }), false);
  assert.equal(shouldReload(chrome, { page: pageOf('/index-2.js'), store }), true, '다음 배포에서는 다시 한 번 불러온다');
});

test('다른 실패나 저장할 수 없는 브라우저에서는 새로 불러오지 않는다', () => {
  const page = pageOf('/index-1.js');
  assert.equal(shouldReload(new Error('지도 자료 크기가 계약을 넘습니다.'), { page, store: storage() }), false);
  assert.equal(shouldReload(safari, { page, store() { throw new Error('막힘'); } }), false);
});

test('지도 자료의 404도 없어진 파일이다', async () => {
  const get = status => fetchChecked('a.json', async () => new Response('x', { status }), undefined, 10).catch(error => error);
  assert.equal(lostFile(await get(404)), true);
  assert.equal(lostFile(await get(500)), false);
});

test('원인마다 할 일을 알린다', () => {
  assert.match(openFailure(new Error('THREE.WebGLRenderer: Error creating WebGL context.')).title, /3D 화면/);
  assert.match(openFailure(safari).action, /인터넷 연결/);
  assert.deepEqual(openFailure(new Error('그 밖')), { title: '지도 자료를 열 수 없습니다.' });
});

test('지도를 보여 주기 전에 끊긴 그래픽은 한 번만 다시 열고, 지도가 열리면 다시 셀 수 있다', () => {
  const store = storage();
  assert.equal(mayReopen(store), true);
  assert.equal(mayReopen(store), false);
  reopened(store);
  assert.equal(mayReopen(store), true);
  assert.equal(mayReopen(() => { throw new Error('막힘'); }), false);
  assert.match(openFailure(new GraphicsLost()).title, /메모리/);
});

test('끊긴 그래픽을 되살려 달라고 하지 않는다', () => {
  const canvas = new EventTarget(), event = new Event('webglcontextlost', { cancelable: true });
  let told = 0;
  letLostGo(canvas, () => told++);
  canvas.addEventListener('webglcontextlost', late => late.preventDefault());
  canvas.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
  assert.equal(told, 1);
});

test('지도 캔버스는 불투명하게 연다', () => {
  let asked;
  const gl = {}, canvas = { getContext: (kind, options) => { asked = [kind, options]; return gl; } };
  assert.equal(solidContext(canvas, 'default'), gl);
  assert.equal(asked[0], 'webgl2');
  assert.equal(asked[1].alpha, false);
  assert.equal(asked[1].powerPreference, 'default');
  // three.js는 스스로 열면 늘 투명하게 연다. 연 것을 넘겨야 한다.
  assert.match(readFileSync(new URL('./world-real/map.js', import.meta.url), 'utf8'), /new THREE\.WebGLRenderer\(\{ canvas, context: solidContext\(canvas, graphicsChip\),/);
});

test('끊긴 지도의 안내는 새로 연 화면에서 한 번만 띄운다', () => {
  const kept = new Map(), store = () => ({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) });
  assert.equal(cameClosed(store), false);
  assert.equal(leaveClosed(store), true);
  assert.equal(cameClosed(store), true);
  assert.equal(cameClosed(store), false);
  const blocked = () => { throw new Error('막힘'); };
  assert.equal(leaveClosed(blocked), false);
  assert.equal(cameClosed(blocked), false);
});

test('3D 화면을 만드는 도중에 끊긴 연결을 지도 자료 실패와 가른다', () => {
  // 2026-12-24 아이폰 에어에서 받은 오류 글이다.
  assert.equal(lostAtStart(new TypeError("null is not an object (evaluating 'e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision')")), true);
  assert.equal(lostAtStart(new TypeError("Cannot read properties of null (reading 'precision')")), true);
  assert.equal(lostAtStart(new Error('지도 자료를 열 수 없습니다.')), false);
  assert.equal(lostAtStart(new TypeError('Importing a module script failed.')), false);
});

test('전투를 열지 못한 일을 세고, 탐색과 전투의 화면 이름을 가른다', () => {
  const source = readFileSync(new URL('./mapped/change-mode.js', import.meta.url), 'utf8');
  const start = source.indexOf('async function turn('), failed = source.slice(source.indexOf('} catch (error) {', start), source.indexOf('} finally {', start));
  assert.match(failed, /tellFailure\(next \? 'battle_failed' : 'map_failed'\)/);
  const sent = [], send = (url, { body }) => { sent.push(...JSON.parse(body).failures); return Promise.resolve(); };
  tellFailure('battle_failed', { place: { search: '?view=3d' }, send });
  tellFailure('graphics_lost', { place: { search: '?view=3d&battle=1' }, send });
  assert.deepEqual(sent, ['battle_failed game-map', 'graphics_lost game-map/battle']);
  for (const [kind, screen] of sent.map(line => line.split(' '))) assert.ok(kind in failureKinds && screen in failureScreens, kind + ' ' + screen);
});

test('잡지 못한 스크립트 오류는 탐색과 전투에서 한 번씩만 센다', () => {
  const page = Object.assign(new EventTarget(), { location: { origin: 'https://lq.test', search: '' }, navigator: { onLine: true } }), told = [];
  watchScripts(page, kind => told.push(kind + page.location.search));
  const own = Object.assign(new TypeError('x'), { stack: 'at tick (https://lq.test/game-map/assets/battle-1.js:1:2)' });
  const fail = (error, type = 'error') => page.dispatchEvent(Object.assign(new Event(type), type === 'error' ? { error } : { reason: error }));
  fail(undefined);
  fail(Object.assign(new Error('x'), { stack: 'at chrome-extension://abc/inject.js:1:2' }));
  fail(Object.assign(new Error('x'), { name: 'AbortError', stack: own.stack }), 'unhandledrejection');
  fail(Object.assign(new Error('Importing a module script failed.'), { stack: own.stack }), 'unhandledrejection');
  assert.deepEqual(told, []);
  fail(own); fail(own); fail(own, 'unhandledrejection');
  page.location.search = '?battle=1';
  fail(own, 'unhandledrejection'); fail(own);
  assert.deepEqual(told, ['script_failed', 'script_failed?battle=1']);
});

test('3D 조각 목록을 못 받으면 한 구역짜리 지도로 바꾸지 않고 실패를 알린다', () => {
  const source = readFileSync(new URL('./mapped/opening/index.js', import.meta.url), 'utf8');
  assert.match(source, /const index = await files\.load\(\);\s+if \(stale\(\)\) return;\s+tileIndex = index;/);
  assert.doesNotMatch(source, /files\.index\(\)/);
});

test('탐색을 열지 못하면 전투 화면에 알리고, 재출격의 실패는 결산 판에 돌려준다', async t => {
  t.mock.method(console, 'error', () => {});
  const source = readFileSync(new URL('./mapped/change-mode.js', import.meta.url), 'utf8');
  const start = source.indexOf('async function turn('), failed = source.slice(source.indexOf('} catch (error) {', start) + 17, source.indexOf('} finally {', start));
  const line = '탐색 지도를 열지 못했습니다. 다시 누르세요.';
  for (const pack of [en, ja, de]) assert.ok(pack[line] && pack['다음 회차를 열지 못했습니다. 다시 누르세요.']);
  const run = (next, battle, panel = {}) => {
    const told = [], status = {}, opened = [];
    new Function('next', 'battle', 'fromBoot', 'field', 'map', 'page', 'error', 'tellFailure', 'console', 'say', 'panel', failed)(
      next, battle, false, { broke() {} }, { rollback() {}, renderer: { mode: { notice: text => told.push(text) } } }, { say(text) { status.textContent = text; opened.push(true); }, stopped: text => told.push(text) }, new Error('끊김'), () => {}, { error() {} }, text => text, panel);
    return [told, status.textContent, opened];
  };
  assert.deepEqual(run(false, true), [[line], undefined, []], '전투가 이어지면 말풍선에 알린다');
  const back = [];
  assert.deepEqual(run(false, true, { failed: text => back.push(text) }), [[], undefined, []], '멈춤 화면이 부른 나가기는 말풍선을 띄우지 않는다');
  assert.deepEqual(back, [line], '결산 판에 알린다');
  assert.deepEqual(run(false, false), [[], line, [true]], '이미 탐색으로 나왔으면 상태 줄에 알린다');
  assert.deepEqual(run(true, false), [['전투 화면을 열 수 없습니다.'], undefined, []], '투입하지 못하면 다시 열 단추가 있는 판을 띄운다');

  const body = source.match(/async resortie\(operation, failed\) \{([\s\S]*?)\n    \},/)[1];
  const Run = Object.getPrototypeOf(async () => {}).constructor;
  const resortie = async (battle, open) => {
    const order = [];
    await new Run('battle', 'switching', 'map', 'cover', 'visits', 'console', 'operation', 'failed', body)(battle, false, { renderer: { mode: { resortie: open } } },
      () => ({ close: () => order.push('막') }), { resume() {} }, { error() {} }, {}, () => order.push('실패'));
    return order;
  };
  assert.deepEqual(await resortie(true, async () => {}), ['막']);
  assert.deepEqual(await resortie(true, async () => { throw new Error('끊김'); }), ['막', '실패']);
  assert.deepEqual(await resortie(false, async () => {}), ['실패'], '열 수 없는 때에 온 부탁도 돌려준다');
});

test('Safari 가 오류에 적는 줄 번호를 통신 실패로 보지 않는다', () => {
  const shader = Object.assign(new Error('지도 3D 재질을 컴파일할 수 없습니다.'), { line: 713 });
  assert.equal(openFailure(shader).title, '지도 자료를 열 수 없습니다.');
  assert.equal(openFailure(Object.assign(new Error('파일을 받지 못했습니다.'), { line: true })).title, '지도 파일을 받지 못했습니다.');
});
