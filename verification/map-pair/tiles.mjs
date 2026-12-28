// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
// node verification/map-pair/tiles.mjs
// 지도를 따로 열지 않고 조각마다 공통 원본과 2D가 가장 가까운 배율에서 그릴 것을 대조한다.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { fileFetch } from '../../game-map/src/file-fetch.js';
import { joinCities } from '../../game-map/src/mapped/city-join.js';
import { loadTileIndex } from '../../game-map/src/mapped/load-tiles.js';
import { tileFrame, tileName, tileOf } from '../../game-map/src/mapped/tile-index.js';
import { joinedReader } from '../../game-map/src/pixel-real/city-tiles.js';
import { steps } from '../../game-map/src/pixel-real/projection.js';

const root = new URL('../../game-map/public/', import.meta.url);
async function city(id, folder) {
  const base = new URL(folder, root).href;
  return { id, base, index: await loadTileIndex(base, { fetcher: fileFetch }) };
}

/** 모서리만 닿은 조각으로는 경계를 넘어가는 길이 이어지지 않는다. */
export function touching(tiles) {
  const names = Object.keys(tiles);
  assert.ok(names.length, '지도에 땅 조각이 없습니다.');
  const seen = new Set([names[0]]);
  for (const id of seen) {
    const [x, z] = tileOf(id);
    for (const next of [tileName(x + 1, z), tileName(x - 1, z), tileName(x, z + 1), tileName(x, z - 1)]) {
      if (tiles[next]) seen.add(next);
    }
  }
  assert.equal(seen.size, names.length, '이동할 길이 끊긴 조각 ' + names.filter(id => !seen.has(id)).slice(0, 10).join(', '));
  return seen;
}

function compareRows(what, source, painted, [dx, dz]) {
  assert.equal(painted.length, source.length, what + ' 수');
  function point([x, z], [px, pz], i) {
    if (!(Math.abs(x + dx - px) < 1e-4 && Math.abs(z + dz - pz) < 1e-4)) assert.fail(what + ' 위치 ' + i);
  }
  function outline(from, to, i) {
    assert.equal(to.length, from.length, what + ' 윤곽 ' + i);
    for (let j = 0; j < from.length; j++) point(from[j], to[j], i);
  }
  for (let i = 0; i < source.length; i++) {
    const a = source[i], b = painted[i];
    if (a.point && b.point) point(a.point, b.point, i);
    if (a.ring) {
      outline(a.ring, b.ring, i);
      assert.equal(b.holes?.length ?? 0, a.holes?.length ?? 0, what + ' 안쪽 경계 ' + i);
      for (let j = 0; j < (a.holes?.length ?? 0); j++) outline(a.holes[j], b.holes[j], i);
    }
    if (a.id !== undefined && b.id !== undefined) assert.equal(b.id, a.id, what + ' 번호');
    if (a.heightM !== undefined) assert.equal(b.heightM, a.heightM, what + ' 높이 ' + a.id);
  }
  return source.length;
}

export function compareTile({ data, shift, world, elevation }) {
  const [x, z] = shift, area = [x - 1500, z - 1500, x + 1500, z + 1500];
  const { structures, street, vegetation, surface, mobility } = data;
  assert.equal(elevation.heights.length, elevation.cols * elevation.rows);
  assert.ok(elevation.heights.every(Number.isFinite), '높이 없는 지면');
  const plan = Map.groupBy(world.plan(area), entry => entry.kind);
  const cover = (kind, rows) => compareRows(kind, rows, plan.get(kind) ?? [], shift);
  const path = row => row.role === 'sidewalk';
  return {
    buildings: compareRows('건물', structures.buildings, world.buildingsAt(area, steps.at(-1)), shift),
    roads: cover('road', street.roadSurfaces.filter(row => !path(row))),
    walks: cover('walk', street.roadSurfaces.filter(path)),
    stripes: cover('stripe', street.crosswalks),
    water: cover('water', surface.water),
    bridges: cover('deck', mobility.bridges),
    trees: compareRows('나무', vegetation.trees, world.trees(area), shift),
    posts: compareRows('거리 시설', [...street.lamps, ...street.signals, ...street.stops], world.posts(area), shift),
  };
}

export async function inspectCities() {
  const cities = await Promise.all([city('seoul', 'cities/seoul/'), city('gwangju', './')]);
  const { index, ownerOf, holdersOf } = joinCities(cities), frame = tileFrame(index, 'gyeongan'), other = tileFrame(index, 'namsan');
  const read = joinedReader({ cities, frame, ownerOf, holdersOf }, () => ({ fetcher: fileFetch }));
  const count = { sources: 0, tiles: 0 };
  for (const id of touching(index.tiles)) {
    try {
      const tile = await read(id);
      assert.equal(tile.id, id);
      assert.equal(frame.at(...tile.shift), id);
      assert.equal(other.at(...other.middle(id)), id);
      for (const [name, n] of Object.entries(compareTile(tile))) count[name] = (count[name] ?? 0) + n;
      count.sources += holdersOf(id).length;
      count.tiles++;
    } catch (error) { throw new Error(id + ' 조각에서 ' + error.message, { cause: error }); }
  }
  assert.equal(count.sources, cities.reduce((sum, one) => sum + Object.keys(one.index.tiles).length, 0));
  return count;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(await inspectCities());
