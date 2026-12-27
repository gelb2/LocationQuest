// 정본: 설계서 6.1·6.3·6.5
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { applyBuildingSettings, buildingSettingsSteps, dedupeRing, partsHash, emptySettings, entranceIndex, hasCanopy, nameSigns, loadBuildingSettings, outlineRing, pointLike, publishedSettings, roofKind, withEdits } from './mapped/building-settings.js';
import { makeBuildingUse } from './world-real/building-use.js';
import { storeys } from './mapped/facade-grid.js';
import { isBuildingKey } from '../../src/shared/buildings/contract.mjs';

const house = () => ({ sourceId: 'gis_buildings/11140000000001', id: 'gis_buildings/11140000000001:0', point: [10, 20], ring: [[0, 0], [20, 0], [20, 40], [0, 40], [0, 0]], holes: [], floors: 3, heightM: 9, roof: 'pitched' });

test('경계 밖 건물에 설정이 없어도 조각 설정 목록은 한 번만 센다', () => {
  const main = house();
  let scans = 0;
  const entries = new Proxy({ [main.sourceId]: { facts: { floors: 7 } } }, {
    ownKeys(object) { scans++; return Reflect.ownKeys(object); },
  });
  const buildings = Array.from({ length: 512 }, (_, i) => {
    const item = house();
    item.sourceId = 'edge/' + i;
    item.ring.splice(1, 0, [0.01, 0]);
    return item;
  });
  const data = { structures: { buildings: [main] }, edge: { buildings } };
  assert.equal(applyBuildingSettings(data, entries), 1);
  assert.equal(main.floors, 7);
  assert.equal(buildings.length, 512);
  assert.ok(buildings.every(item => item.ring.length === 5 && !item.settings));
  assert.equal(scans, 1);
});

test('주행 중에는 건물 설정을 나눠 적용하고 제작기와 같은 결과를 돌려준다', () => {
  const data = { structures: { buildings: Array.from({ length: 400 }, house) }, edge: { buildings: [house()] } };
  data.structures.buildings[50].ring = [[0, 0]];
  data.structures.buildings[100].sourceId = 'keep';
  data.edge.buildings[0].sourceId = 'edge';
  const entries = { [house().sourceId]: { facts: { floors: 12 }, o: 1 }, keep: { keep: true } };
  const sync = structuredClone(data), count = applyBuildingSettings(sync, entries);
  const task = buildingSettingsSteps(data, entries);
  assert.equal(task.next().done, false);
  assert.equal(data.structures.buildings[0].floors, 12);
  assert.equal(data.structures.buildings.at(-1).floors, 3);
  let part;
  do { part = task.next(); } while (!part.done);
  assert.equal(part.value, count);
  assert.equal(data.structures.buildings.length, 399);
  assert.deepEqual(data, sync);
});

test('설정의 층수·높이·윤곽·지붕이 건물 값에 걸리고 나머지는 item.settings에 둔다', () => {
  const item = house(), edge = house();
  const data = { structures: { buildings: [item] }, edge: { buildings: [edge] } };
  const entries = { [item.sourceId]: { v: 1, o: 1, facts: { floors: 5, heightM: 27.16, roofRiseM: 1.5, outline: [[-1000, -2000], [1000, -2000], [1000, 2000], [-1000, 2000], [-1000, -2000]] }, roof: { shape: 'flat' }, facade: { preset: 'school-cream' }, civic: 'none' } };
  assert.equal(applyBuildingSettings(data, entries), 2);
  for (const each of [item, edge]) {
    assert.deepEqual([each.floors, each.heightM, each.roof, each.vworldTop, each.overridden], [5, 27.16, 'flat', true, true]);
    assert.deepEqual(each.ring[0], [0, 0]);
    assert.equal(each.settings.facade.preset, 'school-cream');
    assert.equal(each.settings.civic, 'none');
    assert.equal(each.settings.o, undefined);
  }
  assert.deepEqual(storeys(item), { count: 5, height: 27.16 / 5 });
});

test('설정이 없으면 건물을 그대로 둔다', () => {
  const item = house(), copy = structuredClone(item);
  assert.equal(applyBuildingSettings({ structures: { buildings: [item] } }, undefined), 0);
  assert.equal(applyBuildingSettings({ structures: { buildings: [item] } }, {}), 0);
  assert.deepEqual(item, copy);
});

test('지붕 모양은 건물 값의 flat, pitched, hanok으로 옮긴다', () => {
  assert.deepEqual(['flat', 'dome', 'vault', 'sawtooth'].map(shape => roofKind(shape, 'pitched')), ['flat', 'flat', 'flat', 'flat']);
  assert.deepEqual(['gable', 'hip', 'shed', 'mansard', 'pyramid'].map(shape => roofKind(shape, 'flat')), Array(5).fill('pitched'));
  assert.equal(roofKind('hanok', 'flat'), 'hanok');
  assert.equal(roofKind(undefined, 'flat'), 'flat');
  assert.deepEqual(outlineRing({ point: [1, 2] }, [[100, 200]]), [[2, 4]]);
});

function files(map) {
  return async url => {
    const found = map[url];
    return found === undefined ? { ok: false } : { ok: true, arrayBuffer: async () => found };
  };
}

test('지도 자료와 함께 실린 설정을 읽고, 없으면 빈 설정이다', async () => {
  const body = JSON.stringify({ v: 1, tile: '-13_0', buildings: { 'gis_buildings/1': { v: 1, facts: { floors: 2 } } } });
  const fetcher = files({
    '/game-map/cities/seoul/buildings/current.json': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 0, tiles: { '-13_0': 'abc' } })),
    '/game-map/cities/seoul/buildings/tiles/-13_0-abc.json.gz': gzipSync(body),
  });
  const loaded = await loadBuildingSettings({ base: '/game-map/cities/seoul/', fetcher });
  assert.equal(loaded.revision, 0);
  assert.deepEqual(await loaded.tileSettings('-13_0'), { 'gis_buildings/1': { v: 1, facts: { floors: 2 } } });
  assert.deepEqual(await loaded.tileSettings('-1_1'), {});
  const none = await loadBuildingSettings({ base: '/game-map/cities/seoul/', fetcher: files({}) });
  assert.deepEqual(await none.tileSettings('-13_0'), {});
  assert.deepEqual(await emptySettings().tileSettings('x'), {});
});

test('설정은 지도 자료 옆의 파일을 바로 읽는다: 없는 주소를 부르지 않는다', async () => {
  const asked = [], found = files({
    '/x/buildings/current.json': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 7, tiles: { '-13_0': 'h1' } })),
    '/x/buildings/tiles/-13_0-h1.json.gz': gzipSync(JSON.stringify({ v: 1, tile: '-13_0', buildings: { k: { v: 1 } } })),
  });
  const loaded = await loadBuildingSettings({ base: '/x/', fetcher: url => { asked.push(url); return found(url); } });
  assert.equal(loaded.revision, 7);
  assert.deepEqual(await loaded.tileSettings('-13_0'), { k: { v: 1 } });
  assert.deepEqual(asked, ['/x/buildings/current.json', '/x/buildings/tiles/-13_0-h1.json.gz']);
});

const KEY = 'gis_buildings/11140000000001', OTHER = 'gis_buildings/11140000000002';
function deployed(more = {}) {
  const json = value => Buffer.from(JSON.stringify(value));
  const found = {
    '/x/buildings/current.json': json({ v: 1, city: 'seoul', revision: 86, tiles: { '1_1': 'h1', '2_2': 'h2' } }),
    '/x/buildings/tiles/1_1-h1.json.gz': gzipSync(JSON.stringify({ v: 1, tile: '1_1', buildings: {
      [KEY]: { v: 1, facade: { preset: 'brick-red', tone: 3 } }, [OTHER]: { v: 1, keep: 1 } } })),
    '/x/buildings/tiles/2_2-h2.json.gz': gzipSync(JSON.stringify({ v: 1, tile: '2_2', buildings: { k: { v: 1 } } })),
    ...Object.fromEntries(Object.entries(more).map(([url, value]) => [url, json(value)])),
  };
  const asked = [], answer = files(found);
  return { asked, load: ({ late, ...options } = {}) => loadBuildingSettings({ base: '/x/', published: '/p/', fetcher: (url, init) => { asked.push(url); return (late?.[url] ?? answer)(url, init); }, ...options }) };
}
const oneEdit = { '/p/edits': { v: 1, city: 'seoul', revision: 3, edits: { '1_1': 'e1' } } };

test('관리자가 올린 건물만 배포 파일 위에 겹치고, 고친 조각 목록은 한 번만 묻는다', async () => {
  const { asked, load } = deployed({ ...oneEdit,
    '/p/edits/1_1-e1': { v: 1, tile: '1_1', buildings: { [KEY]: { v: 1, facade: { tone: 9 } }, [OTHER]: { v: 1, facts: { floors: 4 } } } } });
  const settings = await load();
  assert.deepEqual(await settings.tileSettings('1_1'), {
    [KEY]: { v: 1, facade: { preset: 'brick-red', tone: 9 }, o: 1 }, [OTHER]: { v: 1, facts: { floors: 4 }, o: 1 } });
  assert.deepEqual(await settings.tileSettings('2_2'), { k: { v: 1 } });
  assert.deepEqual(await settings.tileSettings('9_9'), {});
  assert.deepEqual(asked.filter(url => url.startsWith('/p/')), ['/p/edits', '/p/edits/1_1-e1']);
});

test('발행본을 못 받거나 형식이 다르면 배포 파일로 연다', async () => {
  const plain = { v: 1, facade: { preset: 'brick-red', tone: 3 } };
  for (const more of [{}, { '/p/edits': { places: [] } }, { '/p/edits': null }, oneEdit, { ...oneEdit, '/p/edits/1_1-e1': { v: 2 } },
    { ...oneEdit, '/p/edits/1_1-e1': { v: 1, tile: '1_1', buildings: { [KEY]: { v: 1, facade: { tone: 99 } } } } }]) {
    assert.deepEqual((await (await deployed(more).load()).tileSettings('1_1'))[KEY], plain);
  }
});

test('발행본이 답하지 않아도 3초 뒤 배포 파일로 연다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const silent = await loadBuildingSettings({ base: '/x/', published: '/p/', fetcher: url => url.startsWith('/p/') ? new Promise(() => {}) : files({
    '/x/buildings/current.json': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 86, tiles: {} })) })(url) });
  let got;
  silent.tileSettings('1_1').then(value => { got = value; });
  for (let i = 0; i < 29; i++) { t.mock.timers.tick(100); await new Promise(setImmediate); }
  assert.equal(got, undefined);
  for (let i = 0; i < 3; i++) { t.mock.timers.tick(100); await new Promise(setImmediate); }
  assert.deepEqual(got, {});
});

test('서울 배포 목록이 3초를 넘겨 와도 기다려서 관리자가 올린 건물을 겹친다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { asked, load } = deployed({ ...oneEdit, '/p/edits/1_1-e1': { v: 1, tile: '1_1', buildings: { [KEY]: { v: 1, facade: { tone: 9 } } } } });
  const current = async () => { await new Promise(resolve => setTimeout(resolve, 12000)); return Response.json({ v: 1, city: 'seoul', revision: 86, tiles: { '1_1': 'h1' } }); };
  const settings = load({ requiredTiles: { '1_1': {} }, late: { '/x/buildings/current.json': current } });
  for (let i = 0; i < 125; i++) { t.mock.timers.tick(100); await new Promise(setImmediate); }
  assert.equal((await (await settings).tileSettings('1_1'))[KEY].facade.tone, 9);
  assert.equal(asked.filter(url => url === '/x/buildings/current.json').length, 1);
});

test('배포한 뒤에 올린 부품 모형은 발행본에서 받는다', async () => {
  const model = { '/p/models/0123456789ab': { v: 1, name: '새 모형', ops: [] } };
  assert.equal((await (await deployed({ ...oneEdit, ...model }).load()).model('0123456789ab')).name, '새 모형');
  const none = deployed(model);
  await assert.rejects((await none.load()).model('0123456789ab'));
  assert.ok(!none.asked.includes('/p/models/0123456789ab'));
});

test('편집기의 초안은 이미 올린 값이 아니라 배포 파일의 값 위에 얹힌다', () => {
  const entries = { [KEY]: { v: 1, facade: { preset: 'brick-red', tone: 3 } } };
  const live = withEdits(entries, { [KEY]: { v: 1, facade: { tone: 9 } } });
  assert.deepEqual(withEdits(live, { [KEY]: { v: 1, roof: { shape: 'flat' } } })[KEY], { v: 1, facade: { preset: 'brick-red', tone: 3 }, roof: { shape: 'flat' }, o: 1 });
  assert.equal(withEdits(live, { [KEY]: { v: 1 } })[KEY], entries[KEY]);
  assert.equal(withEdits(live, undefined), live);
});

test('서울 지도는 관리자가 올린 건물 설정을 받는다', () => {
  assert.equal(publishedSettings, '/api/map/buildings/seoul/');
  assert.match(readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8'), /loadBuildingSettings\(\{[^}]*published: publishedSettings/);
});

test('keep가 붙은 건물은 윤곽도 값도 그대로다', () => {
  const item = { ...house(), ring: [[0, 0], [20, 0], [20, .05], [20, 40], [0, 40], [0, 0]] }, copy = structuredClone(item);
  assert.equal(applyBuildingSettings({ structures: { buildings: [item] } }, { [item.sourceId]: { v: 1, keep: 1 } }), 1);
  assert.deepEqual(item, copy);
});

test('다른 건물의 모형에 들어간 건물은 조각과 이웃 조각의 목록에서 모두 빠지고, 대표 건물이 합친 윤곽을 갖는다', () => {
  const main = house(), side = { ...house(), sourceId: 'gis_buildings/11140000000002' }, plain = { ...house(), sourceId: 'gis_buildings/11140000000003' };
  const outline = [[-1000, -2000], [4000, -2000], [4000, 2000], [-1000, 2000], [-1000, -2000]], entries = { [main.sourceId]: { v: 1, facts: { outline } }, [side.sourceId]: { v: 1, part: main.sourceId } };
  const data = { structures: { buildings: [side, main, plain] }, edge: { buildings: [structuredClone(side), structuredClone(plain)] } };
  applyBuildingSettings(data, entries);
  assert.deepEqual(data.structures.buildings.map(item => item.sourceId), [main.sourceId, plain.sourceId]);
  assert.deepEqual(data.edge.buildings.map(item => item.sourceId), [plain.sourceId]);
  assert.deepEqual(main.ring, [[0, 0], [50, 0], [50, 40], [0, 40], [0, 0]]);
});

test('실제 사용 기록: 모듈을 못 불러오면 모든 건물이 일반 건물이고 fallback이 module이다', () => {
  const use = makeBuildingUse('-13_0'), items = [house(), { ...house(), sourceId: 'gis_buildings/2', overridden: true, settings: { v: 1 } }];
  use.fallbackAll(items, 'module');
  for (const item of items) use.drawn(item);
  use.model('gis_buildings/3', 'code:namsan/타워');
  assert.deepEqual(use.list().map(row => [row.kind, row.fallback]), [['auto', 'module'], ['settings', 'module'], ['model', null]]);
  assert.equal(use.list()[1].settings.length, 12);
  assert.throws(() => use.fallback('x', '모름'));
});

test('지도 자료 옆에 싣는 설정 파일이 있으면 형식 1.6의 범위 안에 든다', t => {
  const folder = new URL('../public/cities/seoul/buildings/', import.meta.url);
  if (!existsSync(new URL('current.json', folder))) return t.skip('싣는 설정 파일이 없다');
  const current = JSON.parse(readFileSync(new URL('current.json', folder)));
  assert.ok(Object.keys(current.tiles).length > 0);
  for (const [id, hash] of Object.entries(current.tiles)) {
    const file = JSON.parse(gunzipSync(readFileSync(new URL(`tiles/${id}-${hash}.json.gz`, folder))));
    assert.equal(file.tile, id);
    for (const [key, settings] of Object.entries(file.buildings)) {
      assert.ok(isBuildingKey(key), key);
      const { facts = {} } = settings;
      assert.ok(facts.floors === undefined || (facts.floors >= 1 && facts.floors <= 130));
      assert.ok(facts.heightM === undefined || (facts.heightM >= 2.2 && facts.heightM <= 560), key + ' ' + facts.heightM);
      assert.ok(!facts.outline || (facts.outline.length >= 4 && facts.outline.length <= 400));
    }
  }
});

test('입구 벽 번호 k는 지도의 k+1이고 차양은 entrance.canopy가 켠다', () => {
  const settings = { v: 1, entrance: { type: 'canopy', wall: 3, at: .5, canopy: true, more: [{ type: 'glass', wall: 0 }] }, signs: [{ text: '종로타워' }] };
  assert.equal(entranceIndex(settings), 4);
  assert.equal(entranceIndex(settings, 1), 1);
  assert.equal(entranceIndex({ v: 1 }), undefined);
  assert.equal(hasCanopy(settings), true);
  assert.equal(hasCanopy({ entrance: { type: 'glass' } }), false);
  assert.deepEqual(nameSigns(settings).map(sign => sign.text), ['종로타워']);
  assert.deepEqual(nameSigns({}), []);
});

test('10cm 안의 이웃한 점은 하나로 하고 닫힌 윤곽을 유지한다', () => {
  assert.deepEqual(dedupeRing([[0, 0], [10, 0], [10.05, 0.02], [10, 10], [0, 10], [0.03, 0.01], [0, 0]]), [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]);
  const same = [[0, 0], [5, 0], [5, 5], [0, 0]];
  assert.deepEqual(dedupeRing(same), same);
  assert.deepEqual(dedupeRing([same[0], [.1, 0], ...same.slice(1)]), same);
  const diagonal = [same[0], [.08, .08], ...same.slice(1)];
  assert.deepEqual(dedupeRing(diagonal), diagonal);
  assert.deepEqual(dedupeRing([[0, 0], [0.01, 0], [0, 0]]), [[0, 0], [0.01, 0], [0, 0]]);
});

test('두 축 모두 50cm 미만일 때만 점처럼 작은 건물로 분류한다', () => {
  const ring = (x, z) => [[0, 0], [x, 0], [0, z], [0, 0]];
  assert.equal(pointLike(ring(-.49, .49)), true);
  assert.equal(pointLike(ring(-.5, .49)), false);
  assert.equal(pointLike(ring(-.49, .5)), false);
});

test('작업자가 낸 벽의 배열은 되살린 geometry의 속성과 하나도 빠짐없이 같다', async t => {
  const shape = process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/shape/-13_0.json.gz';
  if (!existsSync(shape)) return t.skip('shape 설정이 없다');
  const { tileShapes } = await import('./world-real/tile-shapes.js');
  const { shellGeometry } = await import('./world-real/shell-geometry.js');
  const { tileLayers, tileScene } = await import('./mapped/load-tiles.js');
  const base = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', base)));
  const id = '-13_0', layers = Object.fromEntries(tileLayers.map(name => [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json.gz`, base))))]));
  const data = tileScene(index, id, layers);
  applyBuildingSettings(data, JSON.parse(gunzipSync(readFileSync(shape))).buildings);
  const { shells } = tileShapes(data, new Set());
  assert.ok(shells.length > 0);
  assert.ok(shells.some(shell => shell.arrays.skin && shell.arrays.tint && shell.arrays.trim), '마감 배열이 있는 벽이 하나도 없다');
  for (const shell of shells) {
    const sent = Object.entries(shell.arrays).filter(([, array]) => array).map(([name]) => name).sort();
    const restored = Object.keys(shellGeometry(shell.arrays, shell.box).attributes).sort();
    assert.deepEqual(restored, sent, shell.key);
  }
});

test('부품 모형 id는 parts:<해시 12자>일 때만 해시를 낸다', async () => {
  assert.equal(partsHash({ model: { id: 'parts:0123456789ab' } }), '0123456789ab');
  assert.equal(partsHash({ model: { id: 'code:jongno/종로타워' } }), null);
  assert.equal(partsHash({ model: { id: 'parts:xyz' } }), null);
  assert.equal(partsHash({ model: null }), null);
  const body = JSON.stringify({ v: 1, name: '시험', ops: [] });
  const fetcher = files({ '/x/buildings/current.json': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 1, tiles: {} })), '/x/buildings/models/0123456789ab.json.gz': Buffer.from(body) });
  const loaded = await loadBuildingSettings({ base: '/x/', fetcher });
  assert.equal((await loaded.model('0123456789ab')).name, '시험');
  await assert.rejects(loaded.model('ffffffffffff'));
});

test('부품 모형이 건물 윤곽 위에 지오메트리를 만든다', async () => {
  const { partsModel } = await import('./world-real/factory/index.js');
  const made = partsModel({ v: 1, ops: [{ op: 'wall', ring: { outline: 0 }, y0: 0, y1: 9, finish: 'stucco', color: '#d9d4c8' }, { op: 'bevel', size: [1, 1, 1], at: [0, 10, 0], color: '#888888' }] }, { outlines: [[[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]]], year: 1990, use: '업무시설' });
  assert.ok(made.triangles > 0 && made.wall);
});

test('모형만 있는 발행 목록은 새 마감 목록을 읽지 않는다', async () => {
  const list = finishes => Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 1, ...(finishes === undefined ? {} : { finishes }), tiles: { '-6_-5': 'abc' } }));
  assert.equal((await loadBuildingSettings({ base: '/x/', fetcher: files({ '/x/buildings/current.json': list(false) }) })).has, false);
  assert.equal((await loadBuildingSettings({ base: '/x/', fetcher: files({ '/x/buildings/current.json': list() }) })).has, true);
});

test('평화의전당 설정 파일의 모형이 건물 윤곽 위에 그려진다', async t => {
  const folder = new URL('../public/cities/seoul/buildings/', import.meta.url);
  if (!existsSync(new URL('current.json', folder))) return t.skip('싣는 설정 파일이 없다');
  const current = JSON.parse(readFileSync(new URL('current.json', folder))), key = 'gis_buildings/11230000232350';
  const tile = JSON.parse(gunzipSync(readFileSync(new URL(`tiles/-6_-5-${current.tiles['-6_-5']}.json.gz`, folder))));
  const hash = tile.buildings[key].model.id.slice(6), model = JSON.parse(gunzipSync(readFileSync(new URL(`models/${hash}.json.gz`, folder))));
  const area = process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/run/tiles/cheongnyangni/public/tiles/';
  if (!existsSync(area + 'index.json')) return t.skip('청량리 조각이 없다');
  const { tileLayers, tileScene } = await import('./mapped/load-tiles.js'), { partsModel } = await import('./world-real/factory/index.js');
  const index = JSON.parse(readFileSync(area + 'index.json')), id = '-6_-5';
  const layers = Object.fromEntries(tileLayers.map(name => [name, JSON.parse(gunzipSync(readFileSync(`${area}${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json.gz`)))]));
  const item = tileScene(index, id, layers).structures.buildings.find(b => b.sourceId === key);
  assert.ok(item, '건물이 조각에 있다');
  const made = partsModel(model, { outlines: [item.ring], year: item.year, use: item.use });
  assert.ok(made.triangles > 10000 && made.parts && made.wall);
});
