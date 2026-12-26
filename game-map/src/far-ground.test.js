// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { unpackBoxes } from './world-real/far-box-file.js';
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

const seoul = new URL('../public/cities/seoul/', import.meta.url), seoulFar = name => readFileSync(new URL('far/' + name, seoul));

/** 빌드가 압축한 서울의 먼 땅. 받은 파일의 이름을 `asked` 에 적는다. */
async function packedSeoul(run) {
  const { packSeoulDistance } = await import('../tools/pack-seoul-distance.mjs');
  const out = mkdtempSync(join(tmpdir(), 'lq-far-')), asked = [], picture = globalThis.createImageBitmap;
  try {
    cpSync(new URL('far', seoul), join(out, 'far'), { recursive: true });
    mkdirSync(join(out, 'tiles'));
    cpSync(new URL('tiles/index.json', seoul), join(out, 'tiles/index.json'));
    await packSeoulDistance(out);
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
    const fetcher = async url => { asked.push(url.slice(1)); return new Response(readFileSync(join(out, url))); };
    await run({ out, asked, fetcher });
  } finally {
    globalThis.createImageBitmap = picture;
    rmSync(out, { recursive: true, force: true });
  }
}

test('서울의 먼 땅은 어디를 보고 열어도 서울 전체의 고도, 그림, 상자만 받고 2D 지도가 받아 두는 파일과 같다', async () => {
  const { farFiles, loadFarGround } = await import('./world-real/far-ground.js');
  const { regions } = JSON.parse(readFileSync(new URL('tiles/index.json', seoul)));
  await packedSeoul(async ({ out, asked, fetcher }) => {
    const lists = [];
    for (const aim of [undefined, { x: 0, z: 0 }, { x: 9000, z: -7000 }]) {
      asked.length = 0;
      const far = await loadFarGround('/', regions.namsan, { aim, fetcher });
      lists.push([...asked].sort());
      far.dispose();
    }
    const { boxes, picture, heights } = JSON.parse(readFileSync(join(out, 'far/ground.json')));
    for (const list of lists) assert.deepEqual(list, ['far/ground.json', `far/${boxes.file}.gz`, `far/${heights.packed}.gz`, `far/${picture.file}`].sort());
    const files = await farFiles('/', { fetcher });
    for (const name of lists[0].filter(name => name !== 'far/ground.json')) assert.ok(files.includes('/' + name), name);
    // 구역마다 나눈 파일을 남기지 않는다.
    assert.deepEqual(readdirSync(join(out, 'far')).filter(name => /^(nearby|block|district|namsan|tower)-/.test(name)), []);
  });
});

test('압축한 고도는 원래 값으로 돌아온다', async () => {
  const { heightPlanes } = await import('../tools/pack-seoul-distance.mjs'), { restoreHeights } = await import('./world-real/far-ground.js');
  const heights = seoulFar(JSON.parse(seoulFar('ground.json')).heights.file);
  assert.deepEqual(Buffer.from(restoreHeights(heightPlanes(heights)).buffer), heights);
});

test('잠실·신천·방이와 남산 남쪽 조각의 건물은 서울 전체 원거리 자료에도 들어 있다', () => {
  const base = new URL('../public/cities/seoul/', import.meta.url), read = file => readFileSync(new URL(file, base));
  const { grid, tiles } = JSON.parse(read('tiles/index.json'));
  const { boxes } = JSON.parse(read('far/ground.json')), { file, count, west, north, span } = boxes;
  const { x, z } = unpackBoxes(read('far/' + file), boxes), step = span / 65535, totals = new Map();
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
