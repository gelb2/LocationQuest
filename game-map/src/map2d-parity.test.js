// 정본: [2D와 3D 동시 개발](../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildings, results, streets } from '../../verification/map2d/compare.mjs';

import { fileFetch } from './file-fetch.js';
import { loadBuildingSettings } from './mapped/building-settings.js';
import { joinCities } from './mapped/city-join.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { joinedReader } from './pixel-real/city-tiles.js';
import { landmarks } from './pixel-real/landmarks.js';
import { pixelProjection, rise } from './pixel-real/projection.js';
import { roofShape, slopes } from './pixel-real/roof.js';
import { ROOF_SHAPES } from './world-real/factory/roof-shapes.js';

const ring = [[0, 0], [8, 1], [7, 8], [0, 0]], hole = [[4, 2], [6, 2], [6, 3], [4, 2]];
const house = { id: 'a', point: [4, 3], ring, holes: [hole], heightM: 8, baseY: 22, roof: 'pitched' };

test('2D 건물의 중심이 같아도 안뜰·회전·용마루·바닥·중복·누락은 각각 잡는다', () => {
  const out = results();
  const check = rows => buildings([house], rows, [0, 0], out, '4_7', 'draw');
  check([{ ...house, point: [4.0001, 3] }]);
  assert.deepEqual(out.errors, {});
  for (const change of [{ holes: [] }, { ring: ring.map(([x, z]) => [z, -x]) }, { followRidge: true }, { baseY: 21 }, { point: [4.002, 3] }]) check([{ ...house, ...change }]);
  check([house, house]);
  check([]);
  assert.deepEqual(out.errors, { 'draw.outline': 2, 'draw.followRidge': 1, 'draw.baseY': 1, 'draw.point': 1, 'draw.extra': 1, 'draw.missing': 1 });
});

test('도로 수가 같아도 끝점·폭·통행 종류와 실제로 그릴 면이 달라지면 실패한다', () => {
  const road = { id: 'way', source: 'osm', role: 'footway', widthM: 3, centerlines: [[[0, 0], [7, 8]]], ring, holes: [] };
  const data = { mobility: { roads: [road], bridges: [], bikePaths: [] }, street: { roadSurfaces: [], humps: [], crosswalks: [] } };
  const world = { plan: () => [{ kind: 'trail', ring }], middles: () => [], decks: () => [] };
  const out = results(), flat = { data: structuredClone(data), world, shift: [0, 0] };
  streets(data, flat, out, '4_7');
  assert.deepEqual(out.errors, {});
  for (const change of [{ widthM: 4 }, { centerlines: [[[0, 0], [7, 9]]] }, { role: 'cycleway' }]) {
    flat.data.mobility.roads = [{ ...road, ...change }];
    streets(data, flat, out, '4_7');
  }
  flat.data = data;
  world.plan = () => [];
  streets(data, flat, out, '4_7');
  assert.deepEqual(out.errors, { roads: 3, 'draw.trail': 1 });
});

test('4_7의 길 위 시설과 남산 일대의 용마루 교정은 그림 좌표에도 남는다', async () => {
  const root = new URL('../public/', import.meta.url).href, cities = [];
  for (const [id, base] of [['seoul', root + 'cities/seoul/'], ['gwangju', root]]) {
    cities.push({ id, base, index: await loadTileIndex(base, { fetcher: fileFetch }) });
  }
  const joined = joinCities(cities), frame = tileFrame(joined.index, 'namsan');
  const settings = await loadBuildingSettings({ base: cities[0].base, fetcher: fileFetch });
  const read = joinedReader({ ...joined, cities, frame }, () => ({
    fetcher: fileFetch, settings: id => settings.tileSettings(id), landmarks: { ...landmarks, *stand() {} },
  }));
  const { data, world, shift: [x, z] } = await read('4_7'), area = [x - 960, z - 960, x + 960, z + 960];
  const houses = world.buildingsAt(area, .3);
  assert.ok(!houses.some(b => b.id === 'osm/way/1106012373:0'));
  const cover = data.structures.covers.find(b => b.id === 'gis_buildings/41450000293121:0');
  const roof = houses.find(b => b.id === cover.id);
  assert.ok(cover.posts.length);
  assert.equal(roof.baseY, cover.baseY);
  assert.deepEqual(roof.posts, cover.posts.map(([a, y, b]) => [a + x, y, b + z]));
  const summit = await read('-13_0');
  assert.ok(summit.data.structures.buildings.find(b => b.id === 'gis_buildings/11140000037350:0')?.followRidge);
});

test('설정 지붕의 경사와 높이를 실제 그림에 옮기고 실측한 꼭대기는 다시 올리지 않는다', () => {
  const base = { id: 'roof', point: [15, 27], baseY: 2, heightM: 6, ring: [[10, 24], [20, 24], [20, 30], [10, 30], [10, 24]], holes: [] };
  const seen = [], sheet = { width: 100, height: 100, project: pixelProjection(.3), shadedAt: () => false, plan: (x, z) => [x, z], put: (x, y, h) => seen.push(h) };
  for (const shape of ROOF_SHAPES) {
    const item = { ...base, settings: { roof: { shape, riseM: 2 } } }, roof = roofShape(item);
    if (shape === 'flat') { assert.equal(roof, undefined); continue; }
    seen.length = 0;
    slopes(sheet, item, roof, { wall: 1 });
    assert.ok(seen.length > 300, shape);
    assert.ok(Math.max(...seen) > 8 && Math.max(...seen) <= 10 + 1e-6, shape);
  }
  const ridge = roofShape({ ...base, followRidge: true, roof: 'pitched', vworldTop: true });
  assert.equal(ridge.wall + ridge.rise, base.heightM);
  assert.ok(ridge.rise * rise > .3);
});

test('곤지암 바위와 경강선 두 역에서 도트 그림은 3D 모형을 쓰고 기존 표시는 겹치지 않는다', async () => {
  const base = new URL('../public/', import.meta.url).href, index = await loadTileIndex(base, { fetcher: fileFetch });
  const city = { id: 'gwangju', index, base }, frame = tileFrame(index, 'gyeongan'), [east, north] = index.regions.gyeongan;
  const read = joinedReader({ ...joinCities([city]), cities: [city], frame }, () => ({ fetcher: fileFetch, landmarks }));
  for (const [lon, lat, name] of [[127.338704, 37.349729, '곤지암 바위'], [127.346458, 37.350256, '곤지암역'], [127.300247, 37.373253, '초월역']]) {
    const [e, n] = epsg5186(lon, lat), x = e - east, z = north - n, { world } = await read(frame.at(x, z));
    assert.ok(world.spots([x - 3, z - 3, x + 3, z + 3]).some(place => place.name === name && place.solid), name);
    const y = z - world.ground(x, z) * rise;
    assert.ok(world.solids([x - 20, y - 20, x + 20, y + 20]).some(page => page.spots.length), name);
  }
});
