// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 두 도시를 이은 2D 지도: 조각 고르기, 늦은 합침, 시점, 핀, 2D와 3D를 오갈 때 잇는 것.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { citiesBeside, cityFor } from './mapped/city.js';
import { joinCities } from './mapped/city-join.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { following } from './mapped/opening/follow.js';
import { mapOpening } from './mapped/opening/index.js';
import { loadPlaces, pinsOf, regionPins, samePlace } from './mapped/region-pins.js';
import { boxOf } from './mapped/area-index.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame, tileName, tileOf } from './mapped/tile-index.js';
import { mergeLayers } from './mapped/tile-merge.js';
import { pixelCamera } from './pixel-real/camera.js';
import { openCity } from './pixel-real/city-ground.js';
import { cityReader, joinedReader } from './pixel-real/city-tiles.js';
import { cityWorld } from './pixel-real/city-world.js';
import { numberPixels, pinsBeside } from './pixel-real/markers.js';
import { pixelPointer } from './pixel-real/pointer.js';
import { rise, steps } from './pixel-real/projection.js';
import { flatMatrix } from './pixel-real/signs.js';

const root = new URL('../public/', import.meta.url).href, bases = { gwangju: root, seoul: root + 'cities/seoul/' };
const part = async id => ({ id, base: bases[id], index: await loadTileIndex(bases[id], { fetcher: fileFetch }) });
const gwangju = await part('gwangju'), seoul = await part('seoul'), none = () => {}, later = () => new Promise(done => setTimeout(done, 1));
const settle = async () => { for (let i = 0; i < 8; i++) await later(); };

test('두 도시를 이으면 어느 도시에서 열어도 같은 1,317칸이고, 겹친 칸은 서울 것 하나다', () => {
  const one = joinCities([gwangju, seoul]), other = joinCities([seoul, gwangju]), ids = Object.keys(one.index.tiles);
  assert.equal(ids.length, 1317);
  assert.deepEqual(new Set(ids), new Set(Object.keys(other.index.tiles)));
  for (const id of ids) assert.equal(one.ownerOf(id), other.ownerOf(id));
  assert.deepEqual(Object.keys(gwangju.index.tiles).filter(id => seoul.index.tiles[id]), ['4_7']);
  assert.equal(one.ownerOf('4_7'), 'seoul');
  assert.equal(one.index.tiles['4_7'], seoul.index.tiles['4_7']);
  assert.ok(one.index.regions.gyeongan && one.index.regions.namsan);
});

test('이은 칸은 모두 변으로 이어져 끌기만 해도 두 도시를 오간다', () => {
  const { index: { tiles } } = joinCities([gwangju, seoul]), seen = new Set(['4_7']), queue = ['4_7'];
  while (queue.length) {
    const [col, row] = tileOf(queue.pop());
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const id = tileName(col + dc, row + dr); if (tiles[id] && !seen.has(id)) { seen.add(id); queue.push(id); } }
  }
  assert.equal(seen.size, 1317);
});

test('격자가 다른 도시는 잇지 않는다', () => {
  const index = size => ({ schemaVersion: 1, grid: { projection: 'EPSG:5186', size, west: 0, north: 0 }, tiles: { ['0_' + size]: {} }, regions: {} });
  assert.deepEqual(Object.keys(joinCities([{ id: 'gwangju', index: index(960) }, { id: 'seoul', index: index(480) }]).index.tiles), ['0_960']);
});

test('조각은 가진 도시의 주소에서만 받고, 두 도시가 함께 가진 4_7은 두 주소에서 받는다', async () => {
  const cities = [gwangju, seoul], { index, ownerOf, holdersOf } = joinCities(cities), frame = tileFrame(index, 'gyeongan'), asked = [];
  assert.deepEqual([holdersOf('4_7'), holdersOf(frame.at(0, 0)), holdersOf('999_999')], [['seoul', 'gwangju'], ['gwangju'], []]);
  const read = joinedReader({ cities, frame, ownerOf, holdersOf }, () => ({ fetcher: url => { asked.push(url); return fileFetch(url); } }));
  const shared = await read('4_7');
  assert.ok(asked.some(url => url.startsWith(bases.seoul)) && asked.some(url => !url.startsWith(bases.seoul)));
  assert.equal(shared.data.manifest.recordedWalls, true);
  asked.length = 0;
  const own = await read(frame.at(0, 0));
  assert.ok(asked.length && asked.every(url => !url.startsWith(bases.seoul)));
  assert.equal(own.data.manifest.recordedWalls, false);
});

test('4_7에는 두 도시의 건물이 모두 있고, 더한 건물은 서울 땅에서 같은 높이에 선다', async () => {
  const cities = [gwangju, seoul], { index, ownerOf, holdersOf } = joinCities(cities), frame = tileFrame(index, 'gyeongan');
  const [both, east, west] = await Promise.all([joinedReader({ cities, frame, ownerOf, holdersOf }, () => ({ fetcher: fileFetch })), ...cities.map(city => cityReader({ ...city, frame, seoul: city.id === 'seoul', fetcher: fileFetch }))].map(read => read('4_7')));
  const lists = [both, east, west].map(({ data }) => data.structures.buildings), [merged, own, held] = lists, ids = new Set(held.map(({ id }) => id)), added = merged.filter(({ id }) => !ids.has(id));
  assert.equal(merged.length, held.length + added.length, '서울 건물은 하나도 빠지지 않는다');
  assert.equal(new Set(merged.map(({ id }) => id)).size, merged.length);
  const touching = (a, b) => { const [p, q] = [boxOf(a), boxOf(b)]; return p[0] <= q[2] && p[2] >= q[0] && p[1] <= q[3] && p[3] >= q[1]; };
  for (const item of own) assert.ok(merged.some(other => touching(item, other)), item.id);
  const grounds = [west, east].map(({ data }) => groundSampler(data.elevation)), before = new Map(own.map(item => [item.id, item]));
  for (const item of added) {
    const first = before.get(item.id.replace(/^gwangju\//, ''));
    assert.ok(Math.abs(item.baseY - grounds[0](...item.point) - first.baseY + grounds[1](...item.point)) < 1e-6);
  }
});

test('같은 물건은 한 번만 남고, 한쪽에만 있는 것과 번호만 같은 것은 더한다', () => {
  const box = (id, x, z, more) => ({ id, point: [x + 5, z + 5], ring: [[x, z], [x + 10, z], [x + 10, z + 10], [x, z + 10], [x, z]], holes: [], ...more });
  const layers = (height, buildings, trees, fences) => ({ elevation: { data: { origin: [-10, -10], pitch: 120, cols: 2, rows: 2, heights: Array(4).fill(height) } }, structures: { data: { buildings } }, vegetation: { data: { trees } }, street: { data: { fences } } });
  const seoulOnes = layers(50, [box('a', 0, 0, { baseY: 50 })], [{ id: 't', point: [40, 40] }], [{ id: 'f', role: 'fence', path: [[0, 60], [50, 60]] }]);
  const others = layers(47, [box('x', 1, 1, { baseY: 47 }), box('a', 60, 0, { baseY: 48, sourceId: 'a' }), box('y', 30, 0, { baseY: 47 })], [{ id: 'u', point: [41, 40] }, { id: 'v', point: [70, 40] }], [{ id: 'g', role: 'fence', path: [[1, 61], [49, 61]] }, { id: 'h', role: 'median', path: [[1, 61], [49, 61]] }]);
  const made = mergeLayers(seoulOnes, { city: 'gwangju', layers: others });
  assert.deepEqual(made.structures.data.buildings.map(({ id, baseY }) => [id, baseY]), [['a', 50], ['gwangju/a', 51], ['y', 50]]);
  assert.deepEqual(made.vegetation.data.trees.map(({ id }) => id), ['t', 'v']);
  assert.deepEqual(made.street.data.fences.map(({ id }) => id), ['f', 'h']);
  assert.equal(made.elevation, seoulOnes.elevation);
  assert.equal(seoulOnes.structures.data.buildings.length, 1, '받은 층은 고치지 않는다');
});

test('도시가 바뀌는 자리에서는 이웃 도시의 조각도 함께 읽는다', () => {
  const index = { grid: { size: 960, west: 0, north: 960 }, tiles: { '0_0': {}, '1_0': {} }, regions: { here: [480, 480] } }, frame = tileFrame(index, 'here'), area = [380, 0, 400, 20];
  const loaded = new Map([['0_0', { links: [], world: { buildings: () => ['서울'] } }], ['1_0', { links: [], world: { buildings: () => ['광주'] } }]]);
  assert.deepEqual(cityWorld(index, frame, loaded).buildings(area), ['서울']);
  assert.deepEqual(cityWorld(index, frame, loaded, id => id === '0_0' ? 'seoul' : 'gwangju').buildings(area), ['서울', '광주']);
});

/** 구역 하나의 자료. */
const flatData = id => ({ manifest: { id, bounds: [-100, -100, 100, 100] }, elevation: { origin: [-100, -100], pitch: 100, cols: 3, rows: 3, heights: Array(9).fill(50), datumM: 0 } });
const open = (options, data = flatData('gyeongan')) => openCity({ id: 'gwangju', path: '' }, data, { index: gwangju.index, base: bases.gwangju, others: [{ id: 'seoul', base: bases.seoul }], small: true, again: [1], ...options });

test('이웃 도시가 늦게 오면 뒤에 이어지고 끌 수 있는 끝이 넓어진다', async () => {
  const gate = Promise.withResolvers(), land = await open({ wait: 1, load: () => gate.promise }), before = land.bounds, told = [];
  assert.deepEqual([land.cities.map(({ id }) => id), Object.keys(land.index.tiles).length], [['gwangju'], 556]);
  land.joined = () => told.push(land.cities.length);
  gate.resolve(seoul.index);
  await settle();
  assert.deepEqual([told, Object.keys(land.index.tiles).length], [[2], 1317]);
  assert.ok(land.bounds[0] < before[0] && land.bounds[1] < before[1]);
  const [x, z] = land.frame.middle('-12_0');
  assert.equal(land.cityAt([x, z]), 'seoul');
  assert.equal(land.cityAt(land.frame.middle('4_7')), 'gwangju', '연 도시에도 있는 자리에서는 도시를 바꾸지 않는다');
  assert.equal(land.cityAt([1e6, 1e6]), undefined);
  land.stop();
});

test('이웃 도시의 목록은 끊기면 다시 받고, 앱에 없으면 있는 도시만 연다', async t => {
  t.mock.method(console, 'warn', none);
  let calls = 0;
  const again = await open({ wait: 2000, load: async () => { if (++calls === 1) throw new TypeError('끊김'); return seoul.index; } });
  assert.deepEqual([calls, again.cities.length], [2, 2]);
  calls = 0;
  const alone = await open({ wait: 2000, load: async () => { calls++; throw Object.assign(new Error('없음'), { status: 404 }); } });
  assert.deepEqual([calls, alone.cities.map(({ id }) => id)], [1, ['gwangju']]);
});

test('다른 구역의 장소로 연 지도는 그 구역의 땅과 틀을 원점에서 떨어진 자리에 놓는다', async () => {
  const other = Object.keys(gwangju.index.regions).find(id => id !== 'gyeongan'), land = await open({ others: [], opened: 'gyeongan' }, flatData(other)), [dx, dz] = land.frame.shift(other);
  assert.deepEqual(land.shown, [dx - 100, dz - 100, dx + 100, dz + 100]);
  assert.equal(land.ground(dx, dz), 50);
});

const canvas = { width: 300, height: 400 }, wideCamera = () => pixelCamera(canvas, [-9000, -9000, 9000, 9000], () => 40, [-800, -800, 800, 800], [], () => 40);

test('커서가 가리키는 땅은 확대하고 축소해도 그 자리에 남는다', () => {
  const camera = wideCamera(), spot = [90, -120];
  const under = () => { const { left, top, metres } = camera.snapshot(); return [(left + 150 + spot[0]) * metres, (top + 200 + spot[1]) * metres]; };
  const [x, z] = under();
  for (const factor of [1.5, 1.5, 1 / 1.5]) {
    const { metres } = camera.snapshot();
    camera.zoom(factor, spot);
    assert.notEqual(camera.snapshot().metres, metres);
    const [nx, nz] = under();
    assert.ok(Math.hypot(nx - x, nz - z) < 1e-6);
  }
});

test('휠은 커서 자리를, 두 손가락은 그 가운데를 확대할 자리로 알린다', () => {
  const target = Object.assign(new EventTarget(), { setPointerCapture: none }), zooms = [], close = pixelPointer(target, none, none, (factor, x, y) => zooms.push([factor > 1, x, y]));
  const send = (name, values) => target.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), values));
  send('wheel', { deltaY: -80, clientX: 30, clientY: 40 });
  send('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
  send('pointerdown', { pointerId: 2, clientX: 200, clientY: 100 });
  send('pointermove', { pointerId: 2, clientX: 300, clientY: 100 });
  close();
  assert.deepEqual(zooms, [[true, 30, 40], [true, 200, 100]]);
});

test('2D의 시점은 적어 두었다가 되돌리고, 시점 복귀는 마지막에 고른 구역으로 간다', () => {
  const camera = wideCamera();
  camera.pan(40, -60); camera.zoom(1.5);
  const { state } = camera, seen = camera.snapshot();
  camera.reset();
  camera.restore(state);
  assert.deepEqual([camera.snapshot().left, camera.snapshot().top, camera.snapshot().metres], [seen.left, seen.top, seen.metres]);
  camera.restore({ ...state, target: [state.target[0] + 5, 0, state.target[2]] });
  assert.equal(camera.state.target[0], state.target[0] + 5);
  camera.moveTo([3000, -4000], true);
  assert.equal(camera.snapshot().metres, seen.metres, '구역을 옮겨도 확대는 그대로다');
  camera.focus({ point: [3200, -3900] });
  camera.reset();
  assert.deepEqual(camera.state.target, [3000, 0, -4000]);
  camera.widen([-20000, -9000, 9000, 9000]);
  camera.moveTo([-15000, 0]);
  assert.equal(camera.state.target[0], -15000);
});

test('2D의 끄트머리 확대 단계에서도 시점이 어긋나지 않는다', () => {
  const camera = wideCamera();
  for (let i = 0; i < 20; i++) camera.zoom(1.5, [50, 50]);
  const { target } = camera.state;
  camera.zoom(1.5, [50, 50]);
  assert.deepEqual([camera.snapshot().metres, camera.state.target], [steps.at(-1), target]);
});

test('행사 마크의 행렬은 2D 그림과 같은 자리를 가리킨다', () => {
  const view = { metres: .8, left: -120.5, top: 60.25 }, scale = 2, [width, height] = [640, 480], m = flatMatrix(view, scale, width, height), [x, y, z] = [35, 90, 210];
  const at = row => m[row] * x + m[row + 4] * y + m[row + 8] * z + m[row + 12];
  assert.ok(Math.abs((at(0) + 1) * width / 2 - (x / view.metres - view.left) * scale) < 1e-6);
  assert.ok(Math.abs((1 - at(1)) * height / 2 - ((z - y * rise) / view.metres - view.top) * scale) < 1e-6);
  assert.deepEqual([at(2), at(3)], [0, 1]);
});

test('여러 구역이 함께 싣는 장소는 한 번만 세우고, 이름만 같은 먼 곳은 구역 이름으로 가른다', () => {
  const place = (id, title, point, ref) => ({ id, title, point, ref });
  const pins = pinsOf([
    { city: 'seoul', region: 'samseong', title: '삼성', shift: [0, 0], places: [place('a', '봉은사', [10, 0], 'gis/1'), place('b', '중앙공원', [500, 0], 'gis/2')] },
    { city: 'seoul', region: 'gangnam-gu', title: '강남구', shift: [1000, 0], places: [place('a', '봉은사', [-990, 0], 'gis/1'), place('c', '봉은사', [-960, 0], 'gis/9')] },
    { city: 'gwangju', region: 'gyeongan', title: '경안천', shift: [9000, 0], places: [place('b', '중앙공원', [0, 0], 'gis/2')] },
  ]);
  assert.deepEqual(pins.map(({ id, twin }) => [id, twin]), [['seoul/samseong/a', false], ['seoul/samseong/b', true], ['gwangju/gyeongan/b', true]]);
  assert.deepEqual(pins[2].point, [9000, 0]);
  assert.equal(samePlace(pins[1], pins[2]), false, '번호가 같아도 다른 도시의 먼 곳은 다른 장소다');
  assert.deepEqual(pinsBeside(pins, [place('b', '봉은사', [12, 0], 'gis/1'), { id: 'self', title: '내 위치', live: true }]).map(({ id }) => id), ['seoul/samseong/b', 'gwangju/gyeongan/b']);
});

test('구역의 장소는 보이는 곳부터 받고, 받지 못하면 쉬었다가 다시 받는다', async t => {
  t.mock.method(console, 'error', none);
  const { index } = joinCities([gwangju, seoul]), land = { index, frame: tileFrame(index, 'gyeongan') }, cities = [cityFor(new URLSearchParams('city=gwangju')), ...citiesBeside('gwangju')], asked = [];
  let time = 0, broken = true;
  const pins = regionPins({ now: () => time, load: async (city, id) => { asked.push(city + '/' + id); if (broken) throw new Error('끊김'); return [{ id: 'x', title: id, point: [0, 0] }]; } });
  const look = ([x, z]) => pins.look(land, cities, [x - 10, z - 10, x + 10, z + 10]);
  look([0, 0]); await settle();
  assert.ok(asked.includes('gwangju/gyeongan') && asked.every(name => name.startsWith('gwangju/')));
  const first = asked.filter(name => name === 'gwangju/gyeongan').length;
  look([0, 0]); await settle();
  assert.equal(asked.filter(name => name === 'gwangju/gyeongan').length, first, '쉬는 동안에는 다시 묻지 않는다');
  time = 9000; broken = false;
  for (let i = 0; i < 6; i++) { look([0, 0]); await settle(); }
  assert.ok(pins.pins.some(({ id, point }) => id === 'gwangju/gyeongan/x' && Math.hypot(...point) < 1));
  for (let i = 0; i < 6; i++) { look(land.frame.shift('namsan')); await settle(); }
  assert.ok(pins.pins.some(({ from }) => from.city === 'seoul' && from.region === 'namsan'), '같은 지도에서 서울의 장소도 선다');
});

test('구역의 장소 목록은 원본 파일의 해시와 맞을 때만 쓴다', async () => {
  const places = await loadPlaces(bases.gwangju, 'songjeong', { fetcher: fileFetch });
  assert.ok(places.some(({ title }) => title === '송정공원'));
  await assert.rejects(loadPlaces(bases.gwangju, 'songjeong', { fetcher: fileFetch, hash: async () => 'x' }), /해시/);
});

test('코스의 차례는 핀 안에 들어가는 숫자로 적는다', () => {
  for (let number = 1; number <= 12; number++) {
    const pixels = numberPixels(number);
    assert.ok(pixels.length > 4 && pixels.every(([x, y]) => Math.abs(x) + Math.abs(y) <= 6), String(number));
  }
  assert.notDeepEqual(numberPixels(1), numberPixels(7));
});

test('2D와 3D를 오가면 보던 가운데로 가고 고른 장소의 표시는 남는다', () => {
  const calls = [], place = { id: 'a', point: [1, 2] }, data = { places: { landmarks: [place] } };
  const solid = { tiled: true, looking: () => [0, 0], view: () => '시점', moveTo: (list, at, region = false) => calls.push(['moveTo', at, region]), focus: ({ id }) => calls.push(['focus', id]), restore: view => calls.push(['restore', view]) };
  const flat = { wide: true, looking: () => [70, 80], view: () => ({ zoom: 5 }), restore: state => calls.push(state) }, follow = following({ chosen: () => place });
  assert.deepEqual(follow.seen({ renderer: solid }), [0, 0]);
  assert.equal(following({ fresh: () => true }).seen({ renderer: solid }), undefined, '2D 주소의 첫 2D는 뒤에 세운 3D의 자리를 잇지 않는다');
  assert.deepEqual(follow.seen({ renderer: flat, data }), [70, 80]);
  const left = follow.flat({ renderer: flat, data, home: [9, 9] });
  follow.back(solid, left, false);
  assert.deepEqual(calls.splice(0), [['moveTo', [70, 80], false], ['focus', 'a'], ['restore', '시점']]);
  follow.back(solid, { ...left, at: [1, 1] }, false);
  assert.deepEqual(calls, [], '2D에서 움직이지 않았으면 3D의 시점을 그대로 둔다');
  follow.back(solid, left, true, [37, 127]);
  assert.deepEqual(calls.splice(0), [['moveTo', [9, 9], true]], '투입할 자리는 부르는 쪽이 정한다');
  assert.equal(follow.open(flat, data, [3, 4], false), true);
  assert.deepEqual(calls.splice(0), [{ target: [3, 0, 4], zoom: 5 }]);
  assert.equal(follow.open({}, data, [3, 4], true), false, '구역 하나만 그리는 지도에는 잇지 않는다');
});

test('조각을 그리는 2D는 3D와 자료, 원점, 고른 구역을 함께 쓰고, 목록이 없으면 구역 하나를 연다', async t => {
  const before = globalThis.document;
  t.after(() => { globalThis.document = before; });
  t.mock.method(console, 'error', none);
  const run = broken => {
    const made = [], asked = [], shown = [], forgot = [];
    const box = () => Object.assign(new EventTarget(), { classList: { add: none, remove: none }, remove: none });
    globalThis.document = { hidden: false, createElement: box, querySelector: () => null };
    const host = { dataset: {}, firstElementChild: undefined, append: none, replaceChildren(one) { this.firstElementChild = one; }, querySelector: () => null };
    const scene = (id, lite) => ({ lite, manifest: { id, originWgs84: [127.26, 37.41], bounds: [-9, -9, 9, 9] }, elevation: { origin: [-9, -9], pitch: 9, cols: 3, rows: 3, heights: Array(9).fill(1) }, places: { landmarks: [] } });
    globalThis.fetch = async () => ({ ok: false });
    const map = mapOpening({ host, onBoot: none, places: { upcoming: Promise.resolve({}), configuration: new URLSearchParams(), inCity: () => false },
      files: { load: async () => { if (broken) throw new Error('끊김'); return gwangju.index; }, places: async id => { asked.push('장소 ' + id); return scene(id, true); }, scene: async id => { asked.push('구역 ' + id); return scene(id, false); }, ring: async () => { asked.push('둘레'); }, dropScene: none, dropRing: none, keep: none },
      page: { leaving: none, refuses2d: () => false, wantsTiles: () => true, needsTiles: none, starting: none, forget: () => forgot.push(1), restored: none, coming: none, whole: async () => {}, uncover: none, goal: none, region: () => 'gyeongan', modules: async () => ({}), prepare: none, placed: none, sun: none, opened: none, returned: none, failed: (next, failure, error) => { throw error; }, ended: none, shown: (_, { wide, tiled }) => shown.push([Boolean(wide), tiled]),
        make: async (module, mount, { next, data, wide, there }) => { made.push({ next, data, there }); return { wide: wide || undefined, tiled: next === '3d' || undefined, moveTo: none, restore: none, looking: () => [100, 200], view: () => ({ zoom: 3, target: [0, 0, 0] }), destroy: none, focus: none }; } } });
    return { map, made, asked, shown, forgot };
  };
  const { map, made, asked, shown, forgot } = run(false);
  await map.choose('2d');
  assert.deepEqual([asked, shown, map.renderer.tiled], [['장소 gyeongan'], [[true, false]], undefined], '2D에는 전투로 갈 수 있는 지도라는 표시가 없다');
  const next = { ...made[0].data, manifest: { ...made[0].data.manifest, id: 'songjeong', originWgs84: [127, 37] } }, origin = map.coords([0, 0]);
  map.moveTo(next, [500, 600]);
  assert.equal(map.loading, null, '2D는 옮긴 자리를 막으로 덮지 않는다');
  assert.deepEqual(map.coords([0, 0]), origin, '구역을 바꿔도 원점은 처음 연 구역이다');
  await map.choose('3d');
  assert.equal(made[1].data, next);
  assert.deepEqual([asked.length, forgot.length], [1, 1], '3D로 바꿔도 자료를 다시 받거나 고른 곳을 잊지 않는다');
  assert.ok(Math.hypot(made[1].there[0] - map.coords([100, 200])[0], made[1].there[1] - map.coords([100, 200])[1]) < 1e-9);
  const poor = run(true);
  await poor.map.choose('2d');
  assert.deepEqual([poor.asked, poor.shown], [['구역 gyeongan', '둘레'], [[false, false]]]);
});

test('2D에서도 구역 이동, 코스, 행사, 시간 막대를 3D와 같은 조건으로 연다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8'), explore = read('./explore/index.js');
  assert.match(explore, /const roams = \(\) => \{ const \{ renderer \} = map\.view\(\); return Boolean\(renderer\?\.tiled \|\| renderer\?\.wide\); \};/);
  assert.equal(explore.match(/map\.moving\(\)\) && roams\(\)/g).length, 2);
  for (const name of ['courses', 'events']) assert.doesNotMatch(read(`./explore/${name}/index.js`), /dataset\.mode === '3d'/);
  assert.match(read('./mapped/day-clock.js'), /bar\?\.show\(view === '2d' \|\| view === '3d'\)/);
  const flat = read('./pixel-real/map.js');
  assert.doesNotMatch(flat, /\btiled\b|\bmode:/, '2D 지도에서 전투로 들어가는 길을 만들지 않는다');
  for (const name of ['signs', 'height', 'moveTo', 'view', 'restore', 'focus', 'route', 'zoom', 'reset', 'detailView', 'light', 'flow']) assert.match(flat, new RegExp('\\b' + name + '\\b'));
});
