import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fetchChecked } from './mapped/load-scene.js';
import { GraphicsLost, cameClosed, leaveClosed, lostAtStart, lostFile, mayReopen, openFailure, reopened, shouldReload } from './mapped/open-failure.js';
import { letLostGo } from './webgl-resources.js';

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

test('3D 조각 목록을 못 받으면 한 구역짜리 지도로 바꾸지 않고 실패를 알린다', () => {
  const source = readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8');
  assert.match(source, /const index=await loadIndex\(\);/);
  assert.doesNotMatch(source, /const index=await indexed\(\);\s+if\(stale\(\)\)return;\s+tileIndex=index;/);
});
