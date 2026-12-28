// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 2D 정류장(위치·지붕 유무·방향), 가로등·신호등(도로 방향·상판 높이·저녁 불빛 중심), 차도·보도 구분이 3D 원본과 맞는지 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { stopSites } from './mapped/stop-sites.js';
import { tileFrame } from './mapped/tile-index.js';
import { cityReader } from './pixel-real/city-tiles.js';
import { drawPost, roadDir } from './pixel-real/furniture.js';
import { rise } from './pixel-real/projection.js';
import { drawTile } from './pixel-real/tile.js';
import { land, pixelWorld } from './pixel-real/world.js';

const root = new URL('../public/', import.meta.url).href, bases = { gwangju: root, seoul: root + 'cities/seoul/' };

/** 도로·건물·정류장·가로등만 넣은 소형 2D 장면 픽스처. */
function smallScene({ roads = [], roadSurfaces = [], buildings = [], stops = [], lamps = [], signals = [], fences = [], originWgs84 } = {}) {
  return {
    manifest: { id: 'fixture', bounds: [-40, -40, 40, 40], ...(originWgs84 ? { originWgs84 } : {}) },
    elevation: { origin: [-40, -40], pitch: 40, cols: 3, rows: 3, heights: Array(9).fill(10), waterY: 0, cover: { origin: [-40, -40], pitch: 40, cols: 3, rows: 3, cells: new Uint8Array(9).fill(4) } },
    mobility: { roads, bikePaths: [], bridges: [] },
    structures: { buildings },
    surface: { riverZone: [], green: [], water: [] },
    vegetation: { trees: [] },
    street: { fences, parkingLots: [], roadSurfaces, humps: [], crosswalks: [], lamps, signals, stops },
  };
}

/** `drawTile` 에 넘길 최소 장면. */
function flatWorld({ posts = [], decks = [] } = {}) {
  const empty = () => [];
  return {
    ground: () => 0,
    slope: () => 0,
    settled: () => 1,
    cover: () => land.yard,
    plan: empty,
    solids: empty,
    buildings: empty,
    buildingsAt: empty,
    bridges: empty,
    decks: () => decks,
    middles: empty,
    rails: empty,
    fences: empty,
    trees: empty,
    cars: empty,
    bays: empty,
    spots: empty,
    posts: () => posts,
  };
}

/** `drawPost` 의 픽셀 출력을 좌표별로 기록하는 최소 시트. */
function probeSheet({ metres = .4, dusk = false, ground = () => 0 } = {}) {
  const lift = rise / metres, hits = [], darks = [];
  return {
    metres, width: 120, height: 120, lift, dusk, ground,
    shaded: () => false,
    project: (x, z, y) => [60 + x / metres, 60 + z / metres - y * lift],
    put(x, y, at, ink, tone, lamplit = 0) { hits.push({ x, y, at, ink, tone, lamplit }); },
    darken(x, y, at, amount) { darks.push({ x, y, at, amount }); },
    hits, darks,
  };
}

test('서울과 경기 광주 조각의 2D 정류장은 3D stopSiteSteps 의 자리·방향·지붕 유무와 같다', async () => {
  for (const [city, region, pick] of [
    ['seoul', 'namsan', () => '-13_-1'],
    ['gwangju', 'gyeongan', frame => frame.at(0, 0)],
  ]) {
    const index = await loadTileIndex(bases[city], { fetcher: fileFetch }), frame = tileFrame(index, region);
    const read = cityReader({ base: bases[city], index, frame, seoul: city === 'seoul', fetcher: fileFetch });
    const { data, world, shift: [dx, dz] } = await read(pick(frame));
    const expected = stopSites(data, city === 'seoul');
    assert.ok(expected.length > 0, city + ' 조각에 정류장이 있다');
    const actual = world.posts([dx - 600, dz - 600, dx + 600, dz + 600]).filter(({ kind }) => kind === 'stop');
    assert.equal(actual.length, expected.length);
    for (let i = 0; i < expected.length; i++) {
      assert.ok(Math.hypot(actual[i].point[0] - (expected[i].point[0] + dx), actual[i].point[1] - (expected[i].point[1] + dz)) < 1e-6);
      assert.deepEqual(actual[i].toRoad, expected[i].toRoad);
      assert.equal(actual[i].roofed, expected[i].roofed);
      assert.equal(actual[i].seed, expected[i].seed);
    }
  }
});

test('소형 픽스처에서도 정류장·차도·보도·자전거길이 깨지지 않고 공용 roadIsFootpath 기준으로 갈린다', () => {
  const rect = (x, z) => [[x, z], [x + 4, z], [x + 4, z + 4], [x, z + 4], [x, z]];
  const roles = ['residential', 'footway', 'path', 'steps', 'pedestrian', 'track', 'west_sidewalk', 'east_sidewalk', 'terminal_paving', 'cycleway'];
  const scene = smallScene({
    roads: roles.map((role, i) => ({ id: 'r' + i, role, source: 'osm', recorded: false, ring: rect(i * 5 - 25, 0), holes: [] })),
    stops: [{ point: [0, 10] }],
  });
  const world = pixelWorld(scene);
  const layers = world.plan([-40, -40, 40, 40]);
  assert.equal(layers.filter(({ kind }) => kind === 'lane').length, 1);
  assert.equal(layers.filter(({ kind }) => kind === 'trail').length, 8);
  assert.equal(layers.filter(({ kind }) => kind === 'bike').length, 1);
  const stops = world.posts([-40, -40, 40, 40]).filter(({ kind }) => kind === 'stop');
  assert.equal(stops.length, 1);
  assert.deepEqual(stops[0].toRoad, [0, 1]);
});

test('정류장은 roofed 일 때만 지붕·유리·좌석·도로 방향 간판을 그리고, 없는 곳은 표지판만 그린다', () => {
  const frame = { left: -32, top: -32, width: 64, height: 64, metres: .3, dusk: false };
  const roofedSouth = drawTile(flatWorld({ posts: [{ kind: 'stop', id: 's1', point: [0, 0], toRoad: [0, 1], roofed: true, seed: 0 }] }), frame);
  const roofedNorth = drawTile(flatWorld({ posts: [{ kind: 'stop', id: 's1', point: [0, 0], toRoad: [0, -1], roofed: true, seed: 0 }] }), frame);
  const roofedEast = drawTile(flatWorld({ posts: [{ kind: 'stop', id: 's1', point: [0, 0], toRoad: [1, 0], roofed: true, seed: 0 }] }), frame);
  const bare = drawTile(flatWorld({ posts: [{ kind: 'stop', id: 's2', point: [0, 0], toRoad: [0, 1], roofed: false, seed: 0 }] }), frame);
  const duskRoofed = drawTile(flatWorld({ posts: [{ kind: 'stop', id: 's1', point: [0, 0], toRoad: [0, 1], roofed: true, seed: 0 }] }), { ...frame, dusk: true });

  const count = tile => tile.cover.filter(Boolean).length;
  assert.ok(count(roofedSouth) > count(bare) * 3, '지붕 있는 정류장이 표지판만 있는 정류장보다 크다');
  assert.ok(count(bare) > 0, '표지판만 있는 정류장도 가림 높이를 남긴다');
  assert.notDeepEqual(roofedSouth.pixels, roofedNorth.pixels, '도로 방향에 따라 지붕·간판 배치가 바뀐다');
  assert.notDeepEqual(roofedSouth.pixels, roofedEast.pixels);
  assert.notDeepEqual(roofedSouth.pixels, duskRoofed.pixels, '낮과 저녁 표현이 구분된다');
});

test('가로등과 신호등은 toRoad x,z 방향으로 팔을 뻗고, y 가 있으면 상판 위에서 시작한다', () => {
  assert.deepEqual(roadDir(undefined), [0, 1]);
  assert.deepEqual(roadDir([0, 0]), [0, 1]);

  const east = probeSheet({ metres: .4 }), south = probeSheet({ metres: .4 }), north = probeSheet({ metres: .4 }), deck = probeSheet({ metres: .4 });
  drawPost(east, { kind: 'lamp', id: 'l1', point: [0, 0], toRoad: [1, 0], heightM: 7 });
  drawPost(south, { kind: 'lamp', id: 'l2', point: [0, 0], toRoad: [0, 1], heightM: 7 });
  drawPost(north, { kind: 'lamp', id: 'l3', point: [0, 0], toRoad: [0, -1], heightM: 7 });
  drawPost(deck, { kind: 'lamp', id: 'l4', point: [0, 0], toRoad: [1, 0], heightM: 7, y: 10 });

  const bulbOf = sheet => sheet.hits.reduce((best, hit) => hit.at > best.at ? hit : best);
  assert.ok(bulbOf(east).x > 60, '동쪽 가로등 전구는 기둥 오른쪽에 선다');
  assert.ok(bulbOf(south).y > bulbOf(north).y, '남쪽 가로등 전구가 북쪽보다 아래에 선다');
  assert.ok(bulbOf(east).y - bulbOf(deck).y >= Math.round(10 * rise / .4) - 1, '상판 높이 y 만큼 위로 올라간다');

  const sigNorth = probeSheet({ metres: .4 }), sigDeck = probeSheet({ metres: .4 });
  drawPost(sigNorth, { kind: 'signal', id: 'g1', point: [0, 0], toRoad: [0, -1] });
  drawPost(sigDeck, { kind: 'signal', id: 'g1', point: [0, 0], toRoad: [0, -1], y: 8 });
  assert.ok(Math.min(...sigNorth.hits.map(h => h.y)) < 60 - Math.round(6.2 * rise / .4) - 4, '신호등 팔이 북쪽(-z)으로 뻗는다');
  assert.ok(Math.max(...sigNorth.hits.map(h => h.y)) - Math.max(...sigDeck.hits.map(h => h.y)) >= Math.round(8 * rise / .4) - 1);

  // 미정의 toRoad 에서도 낮·저녁 모두 예외 없이 그린다.
  const noDir = flatWorld({ posts: [{ kind: 'lamp', id: 'l0', point: [0, 0] }, { kind: 'signal', id: 'g0', point: [5, 0] }] });
  assert.doesNotThrow(() => drawTile(noDir, { left: -24, top: -24, width: 48, height: 48, metres: .5, dusk: false }));
  assert.doesNotThrow(() => drawTile(noDir, { left: -24, top: -24, width: 48, height: 48, metres: .5, dusk: true }));
});

test('저녁 가로등 불빛 중심은 toRoad 실제 방향을 따른다', () => {
  const frame = { left: -24, top: -24, width: 48, height: 48, metres: .5, dusk: true };
  const south = drawTile(flatWorld({ posts: [{ kind: 'lamp', id: 'ls', point: [0, 0], toRoad: [0, 1], heightM: 7 }] }), frame);
  const north = drawTile(flatWorld({ posts: [{ kind: 'lamp', id: 'ln', point: [0, 0], toRoad: [0, -1], heightM: 7 }] }), frame);
  const luma = pixel => (pixel & 255) * .3 + ((pixel >> 8) & 255) * .59 + ((pixel >> 16) & 255) * .11;
  const band = (tile, y0, y1) => {
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = 18; x < 30; x++) sum += luma(tile.pixels[y * 48 + x]);
    return sum;
  };
  assert.ok(band(south, 28, 42) > band(north, 28, 42), '남쪽 가로등은 남쪽 바닥이 더 밝다');
  assert.ok(band(north, 6, 20) > band(south, 6, 20), '북쪽 가로등은 북쪽 바닥이 더 밝다');
});
