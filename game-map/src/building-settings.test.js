// 정본: 설계서 6.1·6.3·6.5
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { applyBuildingSettings, emptySettings, entranceIndex, hasCanopy, nameSigns, loadBuildingSettings, outlineRing, roofKind } from './mapped/building-settings.js';
import { makeBuildingUse } from './world-real/building-use.js';
import { storeys } from './mapped/facade-grid.js';

const house = () => ({ sourceId: 'gis_buildings/11140000000001', id: 'gis_buildings/11140000000001:0', point: [10, 20], ring: [[0, 0], [20, 0], [20, 40], [0, 40], [0, 0]], holes: [], floors: 3, heightM: 9, roof: 'pitched' });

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

test('발행 주소가 없으면 지도 자료와 함께 실린 설정을 읽고, 둘 다 없으면 빈 설정이다', async () => {
  const body = JSON.stringify({ v: 1, tile: '-13_0', buildings: { 'gis_buildings/1': { v: 1, facts: { floors: 2 } } } });
  const fetcher = files({
    '/game-map/cities/seoul/buildings/current.json': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 0, tiles: { '-13_0': 'abc' } })),
    '/game-map/cities/seoul/buildings/tiles/-13_0-abc.json.gz': gzipSync(body),
  });
  const loaded = await loadBuildingSettings('seoul', { base: '/game-map/cities/seoul/', fetcher });
  assert.equal(loaded.revision, 0);
  assert.deepEqual(await loaded.tileSettings('-13_0'), { 'gis_buildings/1': { v: 1, facts: { floors: 2 } } });
  assert.deepEqual(await loaded.tileSettings('-1_1'), {});
  const none = await loadBuildingSettings('seoul', { base: '/game-map/cities/seoul/', fetcher: files({}) });
  assert.deepEqual(await none.tileSettings('-13_0'), {});
  assert.deepEqual(await emptySettings().tileSettings('x'), {});
});

test('발행 주소가 있으면 그것을 읽는다', async () => {
  const fetcher = files({
    '/api/map/buildings/seoul/current': Buffer.from(JSON.stringify({ v: 1, city: 'seoul', revision: 7, tiles: { '-13_0': 'h1' } })),
    '/api/map/buildings/seoul/tiles/-13_0-h1': Buffer.from(JSON.stringify({ v: 1, tile: '-13_0', buildings: { k: { v: 1 } } })),
  });
  const loaded = await loadBuildingSettings('seoul', { base: '/x/', fetcher });
  assert.equal(loaded.revision, 7);
  assert.deepEqual(await loaded.tileSettings('-13_0'), { k: { v: 1 } });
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

test('남산 교정 대신 싣는 설정 파일이 형식 1.6의 범위 안에 든다', () => {
  const folder = new URL('../public/cities/seoul/buildings/', import.meta.url), current = JSON.parse(readFileSync(new URL('current.json', folder)));
  assert.ok(Object.keys(current.tiles).length > 0);
  for (const [id, hash] of Object.entries(current.tiles)) {
    const file = JSON.parse(gunzipSync(readFileSync(new URL(`tiles/${id}-${hash}.json.gz`, folder))));
    assert.equal(file.tile, id);
    for (const [key, settings] of Object.entries(file.buildings)) {
      assert.match(key, /^(gis_buildings\/\d{14}|osm\/(way|relation)\/\d+)$/);
      const { facts = {} } = settings;
      assert.ok(facts.floors === undefined || (facts.floors >= 1 && facts.floors <= 130));
      assert.ok(facts.heightM === undefined || (facts.heightM >= 2.2 && facts.heightM <= 560), key + ' ' + facts.heightM);
      assert.ok(!facts.outline || (facts.outline.length >= 4 && facts.outline.length <= 400 && JSON.stringify(facts.outline.at(0)) === JSON.stringify(facts.outline.at(-1))));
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
