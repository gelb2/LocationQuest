// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { packFlight, startTiles } from '../tools/pack-flight.mjs';
import { splitPack } from './mapped/map-shelf.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightTiles, makeFlyover } from './world-real/flyover.js';

test('묶음에는 비행 조각의 파일이 지금 이름과 내용 그대로 모두 들어 있다', async t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-flight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [east, north] = epsg5186(126.986, 37.525), tiles = {}, meshes = {}, written = new Map();
  const write = (name, data) => { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), data); written.set(name, data); };
  for (let e = 0; e < 40; e++) for (let s = 0; s < 40; s++) {
    const id = e + '_' + s;
    tiles[id] = { layers: { surface: ['a'.repeat(64), 500, 'b'.repeat(12)], edge: ['c'.repeat(64), 3] } };
    write(`tiles/${id}/surface-${'b'.repeat(12)}.bin.gz`, 'surface ' + id);
    // 압축본이 원본보다 큰 층은 둘 다 쓴다.
    write(`tiles/${id}/edge-${'c'.repeat(12)}.json.gz`, 'edge gz ' + id); write(`tiles/${id}/edge-${'c'.repeat(12)}.json`, '{}\n');
    if (e % 2) { meshes[id] = 'd'.repeat(12); write(`buildings/meshes/${id}-${'d'.repeat(12)}.bin.gz`, 'mesh ' + id); }
  }
  const index = { schemaVersion: 1, grid: { size: 960, west: east - 20 * 960, north: north + 20 * 960 }, regions: { here: [east, north] }, tiles };
  write('tiles/index.json', JSON.stringify(index)); write('buildings/current.json', JSON.stringify({ tiles: {}, meshes }));
  const { flight: packs, starts } = await packFlight(root, 400), found = new Map(), list = JSON.parse(readFileSync(join(root, 'tiles/index.json')));
  assert.deepEqual(list.flight.packs, packs);
  assert.deepEqual(list.starts.packs, starts);
  assert.ok(packs.length > 1);
  for (const { file, bytes } of [...packs, ...starts]) {
    assert.match(file, /^(flight|starts)\/\d+-[0-9a-f]{12}\.bin$/);
    const body = readFileSync(join(root, file));
    assert.equal(body.length, bytes);
    await splitPack(new Response(body).body, { file: (name, data) => { found.set(name, Buffer.from(data).toString()); } });
  }
  const frame = tileFrame(index, 'here'), ids = flightTiles(makeFlyover(frame), frame).ordered.map(([id]) => id), packed = new Set([...packs, ...starts].flatMap(pack => pack.tiles));
  assert.equal(packed.size, [...packs, ...starts].flatMap(pack => pack.tiles).length, '두 묶음에 겹쳐 담지 않는다');
  // 기본 출발지가 앞이고, 12곳의 자리가 모두 들어 있다.
  const places = startTiles(index, frame);
  assert.equal(places.length, 12);
  for (const id of places.flat()) assert.ok(packed.has(id), id);
  assert.ok(places[0].filter(id => !ids.includes(id)).every(id => starts[0].tiles.includes(id)));
  for (const id of ids) assert.ok(packed.has(id), id);
  for (const id of packed) for (const [name, data] of written) if (name.includes(`/${id}/`) || name.includes(`/${id}-`)) assert.equal(found.get(name), data, name);
  assert.deepEqual(await packFlight(root, 400), { flight: packs, starts });
});
