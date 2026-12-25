// 정본: [계단·사면·터널 입구](../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
import { evenly, tunnelMouths, withTunnels } from './mapped/tunnel-mouths.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { decodeRoads } from './battle/navigation-data.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { withViaducts } from './mapped/viaducts.js';
import { groundSampler } from './mapped/spatial.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const root = new URL('../public/cities/seoul/', import.meta.url), tiles = new URL('tiles/', root), index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const added = json('./world-real/tunnel-records.json'), paving = json('./world-real/tunnel-paving.json'), kept = json('./tunnel-mouths-kept.json');
const bytes = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
const load = id => {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(bytes(id, name))]))), made = new URL(`./world-real/viaducts/${id}.json`, import.meta.url);
  return existsSync(made) ? withViaducts(data, JSON.parse(readFileSync(made))) ?? data : data;
};

// 서울의 모든 입구. x, z는 을지로 원점(m).
let made;
const doors = () => made ??= Object.keys(index.tiles).filter(id => added[id] || bytes(id, 'street').includes('tunnel_area')).flatMap(id => {
  const data = load(id), [east, south] = id.split('_').map(Number), city = [(east + .5) * 960, (south + .5) * 960];
  withTunnels(data, paving[id], added[id]);
  const ox = index.grid.west + city[0] - 199204.4, oz = 546723.9 - index.grid.north + city[1], { terrainAt, roadAt } = tileGrounds(data);
  return tunnelMouths(data).flatMap(({ row, ends }) => ends.map(({ left, right, deep, road }) => ({
    id, data, city, left, right, deep, road, terrainAt, roadAt, listed: Boolean(added[id]), name: row.attrs?.NAME ?? '',
    x: (left[0][0] + right[0][0]) / 2 + ox, z: (left[0][1] + right[0][1]) / 2 + oz,
  })));
});
const near = (id, x, z, far) => doors().some(door => door.id === id && Math.hypot(door.x - x, door.z - z) < far);
/** 벽을 1m 간격으로 읽는다. */
const along = (path, far) => { const points = evenly(path, 1000), step = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0) / 1000; return points[Math.min(1000, Math.round(far / step))]; };

test('터널 목록은 시설 기록이 없는 조각에만 더해지고 건물을 건드리지 않는다', () => {
  for (const id of Object.keys(added)) assert.ok(!JSON.parse(bytes(id, 'street')).data.records?.length, id);
  const data = load('-14_-2'), buildings = data.structures.buildings.length, surfaces = data.street.roadSurfaces.length;
  withTunnels(data, paving['-14_-2'], added['-14_-2']);
  assert.equal(data.structures.buildings.length, buildings);
  assert.ok(data.street.records.some(row => row.role === 'tunnel_area') && data.street.roadSurfaces.length > surfaces);
});

test('남산1·2·3호, 자하문, 사직, 구기 터널과 빠졌던 끝에 입구를 낸다', () => {
  const want = [
    ['-12_0', 210, -3885], ['-11_1', 873, -2545], ['-12_1', -79, -2731], ['-11_0', 1005, -3906], ['-13_0', -695, -3965], ['-12_1', -244, -2752],
    ['-14_-4', -2124, -7715], ['-14_-4', -2390, -8122], ['-14_-2', -2375, -5831], ['-14_-2', -2280, -5937], ['-15_-6', -3188, -9854], ['-16_-6', -3790, -9998],
    // 상도, 구룡, 서초, 세곡, 오패산
    ['-15_5', -3336, 1015], ['-6_9', 6169, 5119], ['-10_11', 2331, 6342], ['-3_11', 9077, 6463], ['-3_11', 9102, 6437], ['-9_-9', 3308, -12695],
  ];
  for (const [id, x, z] of want) assert.ok(near(id, x, z, 25), `${id} ${x} ${z}`);
});

test('벽이 접히지 않았던 입구는 자리가 그대로다', () => {
  for (const [id, x, z] of kept) assert.ok(near(id, x, z, .2), `${id} ${x} ${z}`);
});

test('입구 안의 땅은 길 높이보다 0.6m 넘게 솟지 않는다', () => {
  for (const { id, left, right, deep, road, terrainAt, x, z } of doors()) {
    const floor = road;
    for (let far = .5; far <= deep - 1.5; far++) for (const t of [.2, .35, .5, .65, .8]) {
      const a = along(left, far), b = along(right, far);
      assert.ok(terrainAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) - floor < .6, `${id} ${x.toFixed(0)} ${z.toFixed(0)} ${far}m`);
    }
  }
});

test('입구 앞길은 굴 바닥까지 경사로 이어지고, 길 높이는 바닥에 놓인다', () => {
  const steep = [], floating = [];
  for (const { id, left, right, deep, terrainAt, roadAt, data, x, z } of doors()) {
    const plain = groundSampler(data.elevation), [a, b] = [left[0], right[0]], [p, q] = [along(left, 8), along(right, 8)], way = [(p[0] + q[0] - a[0] - b[0]) / 2, (p[1] + q[1] - a[1] - b[1]) / 2], long = Math.hypot(...way);
    const at = far => [(a[0] + b[0]) / 2 + way[0] / long * far, (a[1] + b[1]) / 2 + way[1] / long * far], where = `${id} ${x.toFixed(0)} ${z.toFixed(0)}`;
    let most = 0, land = 0;
    for (let far = -44; far < 8; far += 2) {
      most = Math.max(most, Math.abs(terrainAt(...at(far + 2)) - terrainAt(...at(far))) / 2);
      if (far < -2) land = Math.max(land, Math.abs(plain(...at(far + 2)) - plain(...at(far))) / 2);
    }
    if (most > Math.max(.2, land + .1)) steep.push(`${where} ${(most * 100).toFixed(0)}%`);
    for (let far = -20; far <= deep - 2; far += 2) if (roadAt(...at(far)) - terrainAt(...at(far)) > .3) { floating.push(where); break; }
  }
  assert.deepEqual(floating, []);
  // 굴이 짧아 앞뒤 경사가 겹치는 곳과 원래 땅이 가파른 곳이 남는다.
  assert.ok(steep.length <= 8, `${steep.length}: ${steep.join(' | ')}`);
});

test('목록의 터널은 도로망의 선이 옆벽을 지나지 않고 입구에 물이 없어 전차가 막히지 않는다', () => {
  const net = decodeRoads(gunzipSync(readFileSync(new URL('navigation/roads.bin.gz', root))));
  const crosses = (a, b, c, d) => { const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; };
  for (const { id, data, city, left, right, deep, x, z } of doors().filter(door => door.listed)) {
    const walls = [left, right].flatMap(path => Array.from({ length: Math.ceil(deep) }, (_, i) => [along(path, i), along(path, Math.min(deep, i + 1))]));
    for (let at = 0; at < net.links.length; at += 3) {
      const [p, q] = [net.links[at], net.links[at + 1]].map(node => [net.nodes[node * 2] - city[0], net.nodes[node * 2 + 1] - city[1]]);
      if (Math.abs(p[0] - left[0][0]) > 300 || Math.abs(p[1] - left[0][1]) > 300) continue;
      assert.ok(!walls.some(([a, b]) => crosses(p, q, a, b)), `${id} ${x.toFixed(0)} ${z.toFixed(0)}`);
    }
    for (let far = 0; far <= deep; far += 2) {
      const a = along(left, far), b = along(right, far), middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      assert.ok(!data.surface.water.some(item => containsPoint({ ring: item.ring, holes: item.holes ?? [] }, middle)), `${id} 물`);
    }
  }
});

test('휘고 넓어지는 긴 굴은 끝의 폭으로 입구를 찾는다', () => {
  // 안쪽은 폭 40m, 끝 60m는 폭 10m인 굴.
  const ring = [[-300, 0], [100, 0], [100, 10], [40, 10], [40, 40], [-300, 40], [-300, 0]];
  const data = { street: { records: [{ id: 'h', role: 'tunnel_area', ring, point: [0, 5] }], fences: [], roadSurfaces: [{ id: 'r', role: 'road_surface', ring: [[100, 0], [140, 0], [140, 10], [100, 10]], holes: [] }] }, mobility: { roads: [] }, structures: { buildings: [] } };
  assert.equal(tunnelMouths(data, 480)[0].ends.length, 1);
});

test('토막으로 적힌 굴의 가운데에는 입구를 내지 않는다', () => {
  const inner = json('./world-real/tunnel-inner.json'), rows = Object.values(inner).flat().length;
  assert.equal(rows, 20);
  // 구리터널(망우산 속)의 토막 끝에는 입구가 없고, 북쪽 갱구에는 있다.
  const at = id => doors().filter(door => door.id === id && door.name === '구리터널');
  assert.equal(at('-1_-5').length, 0);
  assert.ok(at('-1_-6').length >= 2);
});

test('조각 경계에 걸린 삼청터널 남쪽 끝에도 입구를 낸다', () => {
  assert.equal(doors().filter(door => door.id === '-13_-4' && door.name === '삼청터널').length, 1);
});
