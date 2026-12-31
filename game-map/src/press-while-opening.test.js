// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 탐색 지도에서 구역과 2D·3D를 고르는 동안 앞의 요청이 늦게 끝나는 조건을 확인한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapOpening } from './mapped/opening/index.js';
import { wholeWait } from './mapped/whole-wait.js';

const none = () => {}, later = () => new Promise(done => setTimeout(done, 1));
const settle = async () => { for (let i = 0; i < 8; i++) await later(); };
function page(t, { still = false } = {}) {
  // `still` 이면 조각이 설 때까지 덮은 막을 `waiting` 의 `done()` 까지 걷지 않는다.
  const calls = [], gates = [], waiting = [], old = { document: globalThis.document, location: globalThis.location, history: globalThis.history, addEventListener: globalThis.addEventListener };
  const box = () => { const names = new Set(), one = new EventTarget(); return Object.assign(one, { classList: { add: name => names.add(name), remove: name => names.delete(name), contains: name => names.has(name) }, remove() { host.list = host.list.filter(item => item !== one); } }); };
  const host = { list: [], dataset: {}, get firstElementChild() { return this.list[0]; }, append(one) { this.list.push(one); }, replaceChildren(...all) { this.list = all; }, querySelector() { return this.list.find(one => one.classList.contains('mode-staged')); } };
  globalThis.document = { hidden: false, createElement: box, querySelector: () => null };
  globalThis.location = { pathname: '/game-map/index.html', search: '', reload: () => calls.push('새로 엶'), replace: none };
  globalThis.history = { state: null, pushState: state => calls.push(state?.argosOperation ? '작전을 들고 감' : '주소'), replaceState: none };
  globalThis.dispatchEvent ??= none;
  t.after(() => Object.assign(globalThis, old));
  const scene = name => ({ name, lite: name === '3D', manifest: { originWgs84: [127, 37], bounds: [-100, -100, 100, 100] }, places: { landmarks: [] } });
  const standing = wholeWait({ away: () => false, cover: none, uncover: none });
  const map = mapOpening({ host, onBoot: none,
    files: { load: async () => ({ tiles: {}, regions: { jongno: [200000, 550000] }, grid: { west: 199520, north: 550480, size: 960 } }), places: async () => scene('3D'), scene: async () => scene('2D'), ring: async () => undefined, dropScene: none, dropRing: none, keep: id => calls.push('자료 ' + id) },
    page: { settled: undefined, leaving: none, refuses2d: () => false, wantsTiles: () => true, needsTiles: () => undefined, starting: next => calls.push(next + ' 여는 중'), forget: none, restored: none, coming: none, whole: standing.whole, uncover: none, goal: none, region: () => 'jongno', modules: async () => ({}), prepare: none, placed: none, sun: none, opened: none, handOver: none,
      shown: (candidate, { next }) => calls.push(next + ' 보임'), returned: none, failed: (next, failure) => calls.push('실패 화면'), ended: none,
      // 지도 열기를 일부러 늦춘다. 문을 열어야 다음으로 간다.
      make: async (module, mount, { next }) => { await new Promise((open, fail) => gates.push({ next, open, fail })); return { name: next, tiled: next === '3d', whole: (told, signal) => new Promise((done, fail) => { waiting.push({ signal, done }); signal.addEventListener('abort', () => fail(signal.reason), { once: true }); if (!still) done(); }), view: none, light: none, looking: () => [0, 0], suspend: none, snapshot: none, destroy: none,
        mode: undefined }; } } });

  return { calls, map, waiting, async gate(next) {
    for (let i = 0; !gates.some(item => item.next === next) && i < 20; i++) await later();
    const index = gates.findIndex(item => item.next === next);
    assert.ok(index >= 0, next);
    return gates.splice(index, 1)[0];
  } };
}

test('2D로 열면 3D를 만들지 않고, 문서를 닫으면 늦게 도착한 지도를 붙이지 않는다', async t => {
  const { map, gate, calls } = page(t);
  const opening = map.choose('2d');
  const flat = await gate('2d');
  map.leave();
  flat.open();
  await opening;
  assert.deepEqual(calls, ['2d 여는 중']);
  assert.equal(map.renderer, null);
});

test('여는 중인 지도를 다시 고르면 새로 열지 않고 그 지도를 함께 기다린다', async t => {
  const { calls, map, gate } = page(t);
  map.choose('3d');
  const opening = await gate('3d');
  let ready = false;
  const again = map.choose('3d').then(() => { ready = true; });
  await settle();
  assert.equal(ready, false);
  opening.open(); await again;
  assert.equal(map.renderer.name, '3d');
  assert.equal(calls.filter(call => call === '3d 여는 중').length, 1);
});

test('구를 옮기면 그 자리의 조각이 설 때까지 덮고, 그 사이 다른 구나 2D를 고르면 앞의 기다림을 그만둔다', async t => {
  const { map, waiting, gate, calls } = page(t, { still: true }), moved = [];
  map.choose('3d');
  (await gate('3d')).open(); await settle();
  waiting.pop().done(); await settle();
  assert.equal(map.loading, null);
  map.renderer.moveTo = (places, at) => moved.push(at);
  const there = { manifest: { id: 'mapo' }, places: { landmarks: [] } };
  map.moveTo(there, [10, 20]); await settle();
  assert.equal(calls.at(-1), '자료 mapo', '옮긴 구역의 2D 자료를 옮기는 막 안에서 받기 시작한다');
  assert.equal(map.loading, '3d');
  map.moveTo(there, [30, 40]); await settle();
  assert.deepEqual([moved, waiting.map(({ signal }) => signal.aborted)], [[[10, 20], [30, 40]], [true, false]]);
  waiting[0].done(); await settle();
  assert.equal(map.loading, '3d', '그만둔 앞의 기다림이 뒤의 막을 걷지 않는다');
  waiting[1].done(); await settle();
  assert.equal(map.loading, null);
  map.moveTo(there, [50, 60]); await settle();
  map.choose('2d'); await settle();
  assert.equal(waiting[2].signal.aborted, true);
  waiting[2].done();
  (await gate('2d')).open(); await settle();
  assert.deepEqual([map.mode, map.loading], ['2d', null]);
});

test('2D에서 돌아와 조각을 기다리는 사이 다른 구를 고르면 두 기다림이 새 구에서 함께 끝난다', async () => {
  const { standTurn } = await import('./mapped/opening/stand-turn.js'), life = new AbortController(), waits = [], ended = [];
  let loading = null;
  const turn = standTurn({ at: () => ({ renderer: {}, controller: life }), loading: () => loading, load: mode => { loading = mode; }, ended: () => ended.push(turn.moving),
    whole: (_, signal) => new Promise(done => waits.push({ signal, done })) });
  const back = turn.wait(), move = turn.move();
  assert.deepEqual([waits.map(({ signal }) => signal.aborted), turn.moving], [[true, false], false]);
  waits[0].done(); await settle();
  assert.equal(loading, '3d');
  waits[1].done();
  assert.equal(await back, true); await move;
  assert.deepEqual([loading, ended], [null, [false]]);
  // 다 열린 지도에서 옮기는 동안은 코스가 다음 장소를 받는다. 지도를 새로 열면 기다리던 쪽은 모두 그만둔다.
  const first = turn.move(), second = turn.move();
  assert.equal(turn.moving, true);
  turn.stop();
  waits[2].done(); waits[3].done();
  await Promise.all([first, second]);
  assert.deepEqual([turn.moving, ended.length], [false, 1]);
});
