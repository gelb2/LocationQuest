// 정본: [계단·사면·터널 입구](../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
import { tunnelMouths, withTunnels } from './mapped/tunnel-mouths.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';

const tiles = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const added = JSON.parse(readFileSync(new URL('./world-real/tunnel-records.json', import.meta.url)));
const paving = JSON.parse(readFileSync(new URL('./world-real/tunnel-paving.json', import.meta.url)));
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const load = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));

test('터널 목록은 시설 기록이 없는 조각에만 더해지고 건물을 건드리지 않는다', () => {
  for (const id of Object.keys(added)) assert.ok(!read(id, 'street').data.records?.length, id);
  const data = load('-14_-2'), buildings = data.structures.buildings.length, surfaces = data.street.roadSurfaces.length;
  withTunnels(data, paving['-14_-2'], added['-14_-2']);
  assert.equal(data.structures.buildings.length, buildings);
  assert.ok(data.street.records.some(row => row.role === 'tunnel_area') && data.street.roadSurfaces.length > surfaces);
});

test('남산1·2·3호, 자하문, 사직, 구기 터널은 양쪽에 입구를 낸다', () => {
  // 입구 가운데(을지로 원점, m). 두 굴은 한 자리로 센다.
  const want = {
    남산1호: [[210, -3885], [900, -2520]], 남산2호: [[-79, -2731], [1005, -3906]], 남산3호: [[-695, -3965], [-244, -2752]],
    자하문: [[-2124, -7715], [-2390, -8122]], 사직: [[-2375, -5831], [-2280, -5937]], 구기: [[-3188, -9854], [-3790, -9998]],
  };
  const found = Object.keys(added).flatMap(id => {
    const data = load(id), [east, south] = id.split('_').map(Number);
    withTunnels(data, paving[id], added[id]);
    const x = index.grid.west + 960 * east + 480 - 199204.4, z = 546723.9 - (index.grid.north - 960 * south - 480);
    return tunnelMouths(data).flatMap(({ ends }) => ends).map(({ left, right }) => [(left[0][0] + right[0][0]) / 2 + x, (left[0][1] + right[0][1]) / 2 + z]);
  });
  for (const [name, doors] of Object.entries(want)) for (const [x, z] of doors) assert.ok(found.some(p => Math.hypot(p[0] - x, p[1] - z) < 25), `${name} ${x} ${z}`);
});

test('휘고 넓어지는 긴 굴은 목록의 기록에서만 끝의 폭으로 입구를 찾는다', () => {
  // 안쪽은 폭 40m, 끝 60m는 폭 10m인 굴.
  const ring = [[-300, 0], [100, 0], [100, 10], [40, 10], [40, 40], [-300, 40], [-300, 0]];
  const data = nearest => ({ street: { records: [{ id: 'h', role: 'tunnel_area', nearest, ring, point: [0, 5] }], fences: [], roadSurfaces: [{ id: 'r', role: 'road_surface', ring: [[100, 0], [140, 0], [140, 10], [100, 10]], holes: [] }] }, mobility: { roads: [] }, structures: { buildings: [] } });
  assert.equal(tunnelMouths(data(), 480)[0].ends.length, 0);
  assert.equal(tunnelMouths(data(true), 480)[0].ends.length, 1);
});
