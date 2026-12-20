// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { readBoxes } from './world-real/far-ground.js';

const root = new URL('../public/far/', import.meta.url), tiles = new URL('../public/tiles/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('ground.json', root)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const file = name => readFileSync(new URL(name, root));
const named = name => createHash('sha256').update(file(name)).digest('hex').slice(0, 12) === name.split('-')[1].split('.')[0];

test('the far ground holds the three files it names, each named by its hash and of its size', () => {
  assert.deepEqual(readdirSync(root).sort(), [meta.boxes.file, meta.picture.file, 'ground.json', meta.heights.file].sort());
  for (const name of [meta.heights.file, meta.picture.file, meta.boxes.file]) assert.ok(named(name), name);
  assert.equal(file(meta.heights.file).length, meta.heights.size ** 2 * 2);
  assert.equal(file(meta.boxes.file).length, meta.boxes.count * 9);
  assert.equal(meta.heights.size * meta.heights.pitch, meta.span);
});

test('the far ground covers every tile and its heights match the tiles where they lie', () => {
  const { west, north, span } = meta, { grid } = index;
  for (const id of Object.keys(index.tiles)) {
    const [east, south] = id.split('_').map(Number);
    assert.ok(grid.west + grid.size * east > west + 3000 && grid.west + grid.size * (east + 1) < west + span - 3000, id);
    assert.ok(grid.north - grid.size * south < north - 3000 && grid.north - grid.size * (south + 1) > north - span + 3000, id);
  }
  // The node nearest the middle of a tile with a height grid of its own carries that height to a decimetre.
  const bytes = file(meta.heights.file), heights = new Uint16Array(bytes.buffer, bytes.byteOffset, meta.heights.size ** 2), { pitch, size } = meta.heights;
  for (const id of ['12_14', '13_17', '4_7']) {
    const [east, south] = id.split('_').map(Number), mx = grid.west + grid.size * east + grid.size / 2, my = grid.north - grid.size * south - grid.size / 2;
    const column = Math.round((mx - west) / pitch - .5), row = Math.round((north - my) / pitch - .5);
    const elevation = JSON.parse(readFileSync(new URL(`${id}/elevation-${index.tiles[id].layers.elevation[0].slice(0, 12)}.json`, tiles))).data;
    const x = west + pitch * (column + .5) - mx, z = my - (north - pitch * (row + .5));
    const u = (x - elevation.origin[0]) / elevation.pitch, v = (z - elevation.origin[1]) / elevation.pitch;
    const near = elevation.heights[Math.round(v) * elevation.cols + Math.round(u)];
    assert.ok(Math.abs(heights[row * size + column] / 10 - near) < 3, `${id} ${heights[row * size + column] / 10} ${near}`);
  }
});

test('every building of a tile has a box of its size at its place', () => {
  const boxes = readBoxes(file(meta.boxes.file), meta.boxes.count), step = meta.span / 65535, { grid } = index, id = '12_14';
  const [east, south] = id.split('_').map(Number), mx = grid.west + grid.size * east + grid.size / 2, my = grid.north - grid.size * south - grid.size / 2;
  const buildings = JSON.parse(readFileSync(new URL(`${id}/structures-${index.tiles[id].layers.structures[0].slice(0, 12)}.json`, tiles))).data.buildings;
  const places = Array.from({ length: boxes.count }, (_, i) => [meta.west + boxes.x[i] * step, meta.north - boxes.z[i] * step, i]);
  for (const building of buildings) {
    const [px, pz] = building.point, e = mx + px, n = my - pz;
    const found = places.filter(([x, y]) => Math.hypot(x - e, y - n) < 40).map(([, , i]) => i);
    assert.ok(found.some(i => Math.abs(boxes.height[i] / 2 - Math.min(127.5, building.heightM)) <= .25), building.id);
  }
});

test('Seoul district packs preserve every height and the visible buildings including their colours', async () => {
  const { nearby, heightPlanes } = await import('../tools/pack-seoul-distance.mjs');
  const { restoreHeights, insideGroup } = await import('./world-real/far-ground.js');
  const read = path => readFileSync(new URL('../public/cities/seoul/' + path, import.meta.url));
  const city = JSON.parse(read('far/ground.json'));
  const heights = read('far/' + city.heights.file);
  assert.deepEqual(Buffer.from(restoreHeights(heightPlanes(heights)).buffer), heights);
  const bytes = read('far/' + city.boxes.file), full = readBoxes(new Uint8Array(bytes), city.boxes.count);
  const { regions } = JSON.parse(read('tiles/index.json'));
  const { west, north, span } = city.boxes, step = span / 65535;
  for (const center of [regions.namsan, regions.jongno]) {
    const radius = 3400, packed = nearby(bytes, city, center, radius);
    const local = readBoxes(new Uint8Array(packed), packed.length / 9, true);
    let j = 0;
    for (let i = 0; i < full.count; i++) {
      if (Math.hypot(west + step * full.x[i] - center[0], north - step * full.z[i] - center[1]) > radius) continue;
      for (const key of ['x', 'z', 'width', 'depth', 'turn', 'height']) assert.equal(local[key][j], full[key][i]);
      assert.equal(local.roof[j] >> 1, i % 5);
      assert.equal(local.roof[j] & 1, full.roof[i]);
      j++;
    }
    assert.equal(j, local.count);
    assert.ok(insideGroup({ center, radius }, center, { x: 0, z: 500 }, 300));
    assert.ok(!insideGroup({ center, radius }, center, { x: 0, z: 501 }, 300));
  }
});

test('서울 두 구역의 모든 촬영 지점에서 먼 건물 조각을 고르고 민씨 가옥 주변의 원본을 대조한다', async () => {
  const { boxGrid } = await import('../tools/pack-seoul-distance.mjs');
  const { districtAt, readDistrict } = await import('./world-real/far-ground.js');
  const { epsg5186 } = await import('./mapped/tile-index.js');
  const read = file => readFileSync(new URL('../public/cities/seoul/far/' + file, import.meta.url));
  const city = JSON.parse(read('ground.json')), bytes = read(city.boxes.file), blocks = [];
  const grid = boxGrid(bytes, city, (_, block) => blocks.push(block) - 1);
  const origin = epsg5186(126.99444, 37.559305);
  for (const area of ['namsan', 'jongno']) {
    const { places } = JSON.parse(readFileSync(new URL('../../db/places/seoul/' + area + '.json', import.meta.url)));
    for (const { name, longitude, latitude } of places) {
      const [x, y] = epsg5186(longitude, latitude);
      const group = districtAt(grid, origin, { x: x - origin[0], z: origin[1] - y });
      assert.ok(group?.count > 0 && group.count < city.boxes.count, name);
    }
  }
  assert.equal(districtAt(grid, origin, { x: 10000, z: 0 }), undefined);
  const group = districtAt(grid, origin, { x: 0, z: 0 });
  const merged = await readDistrict(group, async file => blocks[file]);
  await assert.rejects(readDistrict(group, async file => blocks[file].subarray(1)), /크기/);
  const { west, north, span } = city.boxes, unit = span / 65535;
  function circle(boxes) {
    const rows = [];
    for (let i = 0; i < boxes.count; i++) {
      const x = boxes.x[i], z = boxes.z[i];
      if (Math.hypot(west + unit * x - origin[0], north - unit * z - origin[1]) > group.radius) continue;
      const roof = boxes.local ? boxes.roof[i] : i % 5 * 2 + boxes.roof[i];
      rows.push([x, z, boxes.width[i], boxes.depth[i], boxes.turn[i], boxes.height[i], roof].join(','));
    }
    return rows.sort();
  }
  assert.deepEqual(circle(readBoxes(merged, group.count, true)), circle(readBoxes(new Uint8Array(bytes), city.boxes.count)));
});

test('잠실·신천·방이와 남산 남쪽 조각의 건물은 서울 전체 원거리 자료에도 들어 있다', () => {
  const base = new URL('../public/cities/seoul/', import.meta.url), read = file => readFileSync(new URL(file, base));
  const { grid, tiles } = JSON.parse(read('tiles/index.json'));
  const { boxes: { file, count, west, north, span } } = JSON.parse(read('far/ground.json'));
  const { x, z } = readBoxes(read('far/' + file), count), step = span / 65535, totals = new Map();
  const ids = ['-2_5', '-3_5', '-4_5', '0_5', '-12_2', '-12_3'];
  for (let i = 0; i < count; i++) {
    const col = Math.floor((west + step * x[i] - grid.west) / grid.size);
    const row = Math.floor((grid.north - north + step * z[i]) / grid.size);
    const id = col + '_' + row;
    if (ids.includes(id)) totals.set(id, (totals.get(id) ?? 0) + 1);
  }
  for (const id of ids) {
    const [hash] = tiles[id].layers.structures;
    const path = 'tiles/' + id + '/structures-' + hash.slice(0, 12) + '.json';
    let data;
    try { data = JSON.parse(read(path)).data; }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      data = JSON.parse(gunzipSync(read(path + '.gz'))).data;
    }
    const own = data.buildings.filter(({ point }) => point.every(value => value >= -grid.size / 2 && value < grid.size / 2));
    // Quantisation and a rotated rectangle may put a centre just across a tile line.
    assert.ok(own.length > 300 && totals.get(id) >= own.length * .95, id);
  }
});
