import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { loadMappedScene } from './mapped/load-scene.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { tileFrame, tileName, tileOf } from './mapped/tile-index.js';
import { sections } from './mapped/viaducts.js';
import { pixelCamera } from './pixel-real/camera.js';
import { openCity } from './pixel-real/city-ground.js';
import { cityPainter } from './pixel-real/city-painter.js';
import { cityReader, cityTiles } from './pixel-real/city-tiles.js';
import { MissingTiles, cityBounds, cityWorld, tilesInView } from './pixel-real/city-world.js';
import { drawTile } from './pixel-real/tile.js';
import { land } from './pixel-real/world.js';

const root = new URL('../public/', import.meta.url).href, bases = { gwangju: root, seoul: root + 'cities/seoul/' };
const open = async (city, region) => {
  const index = await loadTileIndex(bases[city], { fetcher: fileFetch }), frame = tileFrame(index, region);
  return { index, frame, read: cityReader({ base: bases[city], index, frame, fetcher: fileFetch }) };
};
const gwangju = await open('gwangju', 'gyeongan'), settle = () => new Promise(resolve => setImmediate(resolve));

/** 읽는 조각이 모자라면 받아서 다시 한다. 작업 스레드가 그림을 그리는 차례와 같다. */
async function whole({ index, frame, read }, loaded, work) {
  for (;;) {
    try { return work(cityWorld(index, frame, loaded)); } catch (error) {
      if (!(error instanceof MissingTiles)) throw error;
      for (const id of error.ids) loaded.set(id, await read(id));
    }
  }
}

test('두 도시의 조각 목록은 같은 960m 격자이고 자리와 번호가 서로 맞는다', async () => {
  for (const [{ index, frame }, count] of [[gwangju, 556], [await open('seoul', 'jongno'), 762]]) {
    const ids = Object.keys(index.tiles), { projection, size, west, north } = index.grid;
    assert.deepEqual([ids.length, projection, size, west, north], [count, 'EPSG:5186', 960, 210240, 551040]);
    for (const id of ids) assert.equal(frame.at(...frame.middle(id)), id);
    const bounds = cityBounds(index, frame);
    for (const id of ids) { const [x, z] = frame.middle(id); assert.ok(x > bounds[0] && x < bounds[2] && z > bounds[1] && z < bounds[3]); }
  }
});

test('조각의 다리는 구역 자료의 같은 다리와 자리와 높이가 같다', async () => {
  const region = await loadMappedScene(root + 'data/gyeongan/', { fetcher: fileFetch }), bridge = region.mobility.bridges.find(item => item.sourceId === 'bridges/9'), [x, z] = bridge.point;
  const found = await whole(gwangju, new Map(), world => world.bridges([x - 2, z - 2, x + 2, z + 2])), same = found.filter(item => item.sourceId === 'bridges/9');
  assert.equal(same.length, 1);
  assert.ok(Math.hypot(same[0].point[0] - x, same[0].point[1] - z) < .5);
  assert.ok(Math.abs(same[0].deckY - bridge.deckY - region.elevation.datumM) < .5);
});

test('조각의 경계에서 땅이 이어지고 건물은 한 번씩만 나온다', async () => {
  const { index, frame } = gwangju, loaded = new Map(), id = frame.at(0, 0), [col, row] = tileOf(id), east = tileName(col + 1, row), [mx, mz] = frame.middle(id), edge = mx + frame.half;
  assert.ok(index.tiles[east]);
  await whole(gwangju, loaded, world => {
    for (let z = mz - 470; z <= mz + 470; z += 47) {
      assert.ok(Math.abs(world.ground(edge - .001, z) - world.ground(edge + .001, z)) < .05, 'z ' + z);
      assert.ok(Math.abs(world.slope(edge - .001, z) - world.slope(edge + .001, z)) < .1, 'slope ' + z);
    }
  });
  const buildings = await whole(gwangju, loaded, world => world.buildings([edge - 60, mz - 470, edge + 60, mz + 470])), spots = buildings.map(item => item.id + ' ' + item.point.map(value => value.toFixed(1)).join());
  assert.ok(spots.length > 0);
  assert.equal(new Set(spots).size, spots.length);
});

test('조각의 경계에 걸친 그림은 나눠 그려도 이어진다', async () => {
  const { frame } = gwangju, loaded = new Map(), [mx, mz] = frame.middle(frame.at(0, 0)), metres = 1.2, left = Math.round((mx + frame.half) / metres) - 64, top = Math.round(mz / metres) - 64;
  const draw = area => whole(gwangju, loaded, world => drawTile(world, { metres, dusk: false, ...area }).pixels);
  const all = await draw({ left, top, width: 128, height: 128 }), part = await draw({ left: left + 64, top: top + 64, width: 64, height: 64 });
  const different = part.filter((pixel, at) => pixel !== all[(64 + (at >> 6)) * 128 + 64 + at % 64]).length;
  assert.ok(different < part.length * .002, different + ' pixels');
});

test('이웃에서 넘어온 것은 주인 조각을 받은 뒤에 한 번 그린다', () => {
  const index = { grid: { size: 960, west: 0, north: 960 }, tiles: { '0_0': { waterY: 3 }, '1_0': { waterY: 4 } }, regions: { here: [480, 480] } }, frame = tileFrame(index, 'here');
  const tile = (links, bridges) => ({ links, world: { bridges: () => bridges, ground: () => 7, cover: () => land.grass } });
  const loaded = new Map([['0_0', tile([{ box: [400, -10, 700, 10], owner: '1_0' }], [])]]), area = [400, -20, 470, 20];
  assert.throws(() => cityWorld(index, frame, loaded).bridges(area), error => error instanceof MissingTiles && error.ids.join() === '1_0');
  loaded.set('1_0', tile([], ['다리']));
  assert.deepEqual(cityWorld(index, frame, loaded).bridges(area), ['다리']);
  assert.deepEqual(cityWorld(index, frame, loaded).bridges([-100, -20, 0, 20]), []);
});

test('도시 밖은 자료 없음으로 칠하고 높이는 끊기지 않는다', () => {
  const index = { grid: { size: 960, west: 0, north: 960 }, tiles: { '0_0': { waterY: 3 } }, regions: { here: [480, 480] } }, frame = tileFrame(index, 'here');
  const world = cityWorld(index, frame, new Map([['0_0', { links: [], world: { ground: x => x, cover: () => land.grass, slope: () => 1, settled: () => 0, plan: () => [] } }]]));
  assert.equal(world.cover(0, 0), land.grass);
  assert.equal(world.cover(600, 0), land.none);
  assert.equal(world.ground(600, 0), 480);
  assert.equal(world.ground(9000, 0), 0);
  assert.deepEqual(world.plan([500, 0, 600, 10]), []);
});

test('서울 조각의 고가는 3D와 같은 기록의 자리에 선다', async () => {
  const file = name => readFile(new URL('./world-real/' + name, import.meta.url), 'utf8').then(JSON.parse), id = '5_0', seoul = await open('seoul', 'jongno');
  const [viaducts, bridges] = await Promise.all([file('viaducts/' + id + '.json'), file('bridges.json')]);
  const read = cityReader({ base: bases.seoul, index: seoul.index, frame: seoul.frame, seoul: true, fetcher: fileFetch, records: async () => ({ viaducts, bridges: bridges[id] }) });
  const { world, shift: [dx, dz] } = await read(id), [first] = sections(viaducts.strips[0]), decks = world.decks([dx - 2000, dz - 2000, dx + 2000, dz + 2000]);
  assert.ok(decks.some(({ a }) => a.l[0] === first.l[0] + dx && a.l[1] === first.l[1] + dz));
  assert.ok(decks.every(({ y }) => Number.isFinite(y)));
});

test('서울의 방지턱은 기록의 가운데, 방향, 길이와 폭대로 칠한다', async () => {
  const seoul = await open('seoul', 'jongno'), { data, world, shift: [dx, dz] } = await cityReader({ base: bases.seoul, index: seoul.index, frame: seoul.frame, seoul: true, fetcher: fileFetch })('5_0'), { humps } = data.street;
  assert.ok(humps.length > 0);
  assert.equal(world.plan([dx - 2000, dz - 2000, dx + 2000, dz + 2000]).filter(({ kind }) => kind === 'hump').length, humps.length);
  for (const { ring, center, axis, lengthM, widthM } of humps.filter(item => item.lengthM)) {
    const spans = [axis, [-axis[1], axis[0]]].map(([ux, uz]) => { const along = ring.map(([x, z]) => (x - center[0]) * ux + (z - center[1]) * uz); return [Math.min(...along), Math.max(...along)]; });
    for (const [[low, high], size] of [[spans[0], lengthM], [spans[1], widthM]]) assert.ok(Math.abs(low + size / 2) < .02 && Math.abs(high - size / 2) < .02);
  }
});

test('보이는 조각은 가운데부터 받고 상한을 넘지 않는다', () => {
  const { index, frame } = gwangju, view = { left: -400, top: -300, width: 800, height: 600, metres: 2.4, level: 0 }, ids = tilesInView(index, frame, view, 100);
  assert.equal(ids[0], frame.at(0, 0));
  assert.ok(ids.length > 3 && ids.every(id => index.tiles[id]));
  assert.deepEqual(tilesInView(index, frame, view, 3), ids.slice(0, 3));
});

test('오래 쓰지 않은 조각부터 놓고, 떠난 조각의 받기는 끊는다', async () => {
  const closed = [], signals = {}, tiles = cityTiles({ keep: 2, closed: id => closed.push(id), read: (id, signal) => {
    signals[id] = signal;
    return id.startsWith('slow') ? new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))) : Promise.resolve({ id });
  } });
  tiles.want(['a', 'b']);
  await settle();
  assert.deepEqual([...tiles.loaded.keys()], ['a', 'b']);
  tiles.want(['c']);
  await settle();
  assert.deepEqual([closed, [...tiles.loaded.keys()]], [['a'], ['b', 'c']]);
  tiles.touch(['b']);
  tiles.want(['d']);
  await settle();
  assert.deepEqual([closed, [...tiles.loaded.keys()]], [['a', 'c'], ['b', 'd']]);
  tiles.want(['slow']);
  tiles.want(['d']);
  await settle();
  assert.ok(signals.slow.aborted && !tiles.loaded.has('slow'));
});

test('받지 못한 조각은 쉬었다가 다시 받는다', async () => {
  let time = 0, calls = 0;
  const tiles = cityTiles({ keep: 2, now: () => time, read: async id => { if (++calls === 1) throw new Error('끊김'); return { id }; } });
  tiles.want(['a']);
  await settle();
  tiles.want(['a']);
  await settle();
  assert.deepEqual([calls, tiles.loaded.size], [1, 0]);
  time = 9000;
  tiles.want(['a']);
  await settle();
  assert.deepEqual([calls, tiles.loaded.size], [2, 1]);
});

test('그림은 조각을 받지 못하면 실패를 알리고 다시 부르면 온전히 그린다', async t => {
  t.mock.method(console, 'error', () => {});
  const { index, frame, read } = gwangju, sent = [], tile = { metres: .8, dusk: false, left: 0, top: 0, width: 64, height: 64 };
  let broken = true;
  const painter = cityPainter({ index, frame, keep: 12, read: async (id, signal) => { if (broken) throw new Error('끊김'); return read(id, signal); } }, message => sent.push(message));
  await painter.paint('first', tile);
  assert.deepEqual(sent, [{ key: 'first', missed: 'failed' }]);
  broken = false;
  await painter.paint('first', tile);
  assert.equal(sent.at(-1).key, 'first');
  assert.equal(sent.at(-1).pixels.length, 64 * 64);
  assert.ok(sent.some(({ opened, elevation }) => opened && elevation.heights.length === elevation.cols * elevation.rows));
});

test('화면을 떠난 그림은 기다리던 조각과 함께 그만둔다', async () => {
  const { index, frame } = gwangju, sent = [], signals = [];
  const painter = cityPainter({ index, frame, keep: 12, read: (_, signal) => new Promise((_, reject) => { signals.push(signal); signal.addEventListener('abort', () => reject(signal.reason)); }) }, message => sent.push(message));
  const work = painter.paint('gone', { metres: .8, dusk: false, left: 0, top: 0, width: 64, height: 64 });
  painter.leave('other');
  painter.leave('gone');
  await work;
  assert.deepEqual(sent, [{ key: 'gone', missed: 'left' }]);
  assert.ok(signals.length && signals.every(signal => signal.aborted));
});

test('도시의 카메라는 구역 밖으로 나가고 보는 땅의 자리를 그대로 알린다', () => {
  const canvas = { width: 300, height: 400 }, hill = (x, z) => 40 + x * .01 + z * .02, far = [-9000, -9000, 9000, 9000];
  let arrived = false;
  const camera = pixelCamera(canvas, far, hill, [-800, -800, 800, 800], [], (x, z) => arrived ? hill(x, z) : undefined), { metres } = camera.snapshot();
  camera.pan(-3000 / metres, -2000 / metres);
  const before = camera.snapshot();
  arrived = true;
  const { left, top, project } = camera.snapshot(), [x, z] = camera.looking(), [px, py] = project(x, z, hill(x, z));
  assert.deepEqual([left, top], [before.left, before.top]);
  assert.ok(x > 2900 && z > 1900);
  assert.ok(Math.abs(px - 150) < .01 && Math.abs(py - 200) < .01);
  camera.focus({ point: [x, z] });
  assert.ok(Math.hypot(camera.looking()[0] - x, camera.looking()[1] - z) < .01);
  assert.ok(Math.abs(camera.snapshot().level - hill(x, z)) < 1e-9);
});

test('목록을 받지 못하면 구역 하나로 열고, 받으면 도시 전체를 해발 높이로 연다', async t => {
  t.mock.method(console, 'error', () => {});
  const data = await loadMappedScene(root + 'data/gyeongan/', { fetcher: fileFetch }), city = { id: 'gwangju', path: '' };
  assert.equal(await openCity(city, data, { base: root, small: false, load: async () => { throw new Error('끊김'); } }), undefined);
  const opened = await openCity(city, data, { base: root, small: true, load: async () => gwangju.index }), guess = opened.ground(0, 0), id = gwangju.frame.at(0, 0);
  assert.equal(opened.known(0, 0), undefined);
  opened.opened(id, (await gwangju.read(id)).elevation);
  assert.ok(opened.has(id) && Math.abs(opened.known(0, 0) - guess) < 2);
  opened.closed(id);
  assert.ok(!opened.has(id));
});
