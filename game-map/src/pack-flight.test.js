// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { packFlight, startTiles } from '../tools/pack-flight.mjs';
import { cityGraph } from './battle/navigation-graph.js';
import { splitPack } from './mapped/map-shelf.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightTiles, makeFlyover } from './world-real/flyover.js';
import { tileReach } from './world-real/tile-stream.js';

/** 묶음에 담는 차례: 구역, 목록·고도·장소, 압축본, 둘레의 목록. */
const order = name => { const [folder, id, file] = name.split('/'); return id + (folder === 'rings' ? 9 : ['manifest', 'elevation', 'places'].findIndex(kind => file.startsWith(kind))) + (file.endsWith('.gz') ? 0 : 1); };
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
  // 동네를 옮길 때는 구역의 목록·고도·장소와 둘레의 목록을 먼저 읽는다. 작은 층은 압축본이 원본보다 크다.
  for (const id of ['jongno', 'mapo']) {
    write(`data/${id}/manifest.json`, JSON.stringify({ id, layers: { elevation: { file: 'elevation-a.json', bytes: 900 }, places: { file: 'places-b.json', bytes: 3 }, structures: { file: 'structures-c.json', bytes: 9000 } } }));
    write(`data/${id}/elevation-a.json.gz`, '고도 ' + id); write(`data/${id}/places-b.json.gz`, '장소 압축 ' + id); write(`data/${id}/places-b.json`, '[]\n'); write(`data/${id}/structures-c.json.gz`, '건물 ' + id);
    // 둘레가 없는 구역도 있다.
    if (id === 'jongno') write(`rings/${id}/manifest.json`, JSON.stringify({ id, layers: {} }));
  }
  const index = { schemaVersion: 1, grid: { size: 960, west: east - 20 * 960, north: north + 20 * 960 }, regions: { here: [east, north] }, tiles };
  write('tiles/index.json', JSON.stringify(index)); write('buildings/current.json', JSON.stringify({ tiles: {}, meshes }));
  const { flight, starts, wide, lists } = await packFlight(root), all = [...flight.packs, ...starts.packs, ...wide.packs], found = new Map(), list = JSON.parse(readFileSync(join(root, 'tiles/index.json')));
  assert.deepEqual(list.flight, flight);
  assert.deepEqual(list.starts, starts);
  assert.deepEqual(list.wide, wide);
  assert.deepEqual(list.lists, lists);
  assert.equal(lists.packs.length, 1);
  const regions = new Map();
  await splitPack(new Response(readFileSync(join(root, lists.packs[0].file))).body, { file: (name, data) => { regions.set(name, Buffer.from(data).toString()); } });
  assert.deepEqual([...regions], [...written].filter(([name]) => /^(data|rings)\/.*(manifest|elevation|places)/.test(name)).sort(([a], [b]) => order(a) < order(b) ? -1 : 1), '구역마다 옮길 때 먼저 읽는 것만 지금 내용 그대로 담는다');
  for (const { file, bytes, tiles: ids } of all) {
    assert.equal(ids.length, 1, '조각마다 묶음 하나');
    assert.match(file, new RegExp(`^(flight|starts|wide)/${ids[0]}-[0-9a-f]{12}\\.bin$`));
    const body = readFileSync(join(root, file));
    assert.equal(body.length, bytes);
    await splitPack(new Response(body).body, { file: (name, data) => { found.set(name, Buffer.from(data).toString()); } });
  }
  const frame = tileFrame(index, 'here'), ids = flightTiles(makeFlyover(frame), frame), packed = new Set(all.flatMap(pack => pack.tiles));
  assert.equal(packed.size, all.length, '묶음끼리 겹쳐 담지 않는다');
  // 첫 시야의 조각이 맨 앞이다.
  const early = flight.packs.slice(0, flight.first).flatMap(pack => pack.tiles);
  for (const id of ids) assert.ok(early.includes(id), id);
  // 기본 출발지가 앞이고, 12곳의 자리가 모두 들어 있다.
  const places = startTiles(index), desktop = startTiles(index, undefined, tileReach(false, { battle: true }).open), onPhone = new Set([...flight.packs, ...starts.packs].flatMap(pack => pack.tiles));
  assert.equal(places.length, 12);
  for (const id of places.flat()) assert.ok(onPhone.has(id), id);
  // 데스크톱은 전투의 둘레가 넓다. 더 드는 조각은 데스크톱만 받는 묶음에 있다.
  assert.ok(wide.packs.length);
  assert.deepEqual(new Set(wide.packs.flatMap(pack => pack.tiles)), new Set(desktop.flat().filter(id => !onPhone.has(id))));
  assert.ok(wide.packs.slice(0, wide.first).flatMap(pack => pack.tiles).every(id => desktop[0].includes(id)));
  const flown = new Set(flight.packs.flatMap(pack => pack.tiles)), home = [...new Set(places[0])].filter(id => !flown.has(id));
  assert.deepEqual(starts.packs.slice(0, starts.first).flatMap(pack => pack.tiles), home);
  for (const id of ids) assert.ok(packed.has(id), id);
  for (const id of packed) for (const [name, data] of written) if (name.includes(`/${id}/`) || name.includes(`/${id}-`)) assert.equal(found.get(name), data, name);
  assert.deepEqual(await packFlight(root), { flight, starts, wide, lists });
  // 조각 하나가 바뀌면 그 묶음의 이름만 바뀐다.
  const changed = ids[0];
  write(`tiles/${changed}/surface-${'b'.repeat(12)}.bin.gz`, '더 길어진 지면 '.repeat(9));
  const next = await packFlight(root), names = new Set(all.map(({ file }) => file));
  assert.deepEqual([...next.flight.packs, ...next.starts.packs, ...next.wide.packs].filter(({ file }) => !names.has(file)).flatMap(pack => pack.tiles), [changed]);
});

test('기본 경로로 출발할 때 받는 앞길의 조각도 출발지마다 담는다', () => {
  const [east, north] = epsg5186(126.986, 37.525), tiles = Object.fromEntries(Array.from({ length: 1600 }, (_, i) => [i % 40 + '_' + Math.floor(i / 40), {}]));
  const index = { schemaVersion: 1, grid: { size: 960, west: east - 20 * 960, north: north + 20 * 960 }, regions: { here: [east, north] }, tiles };
  // 동서로 곧은 길 한 줄. 출발지는 모두 이 길 위의 가장 가까운 자리에 맞춰진다.
  const nodes = Float32Array.from({ length: 402 }, (_, i) => i % 2 ? 19200 : (i >> 1) * 192), links = Int32Array.from({ length: 600 }, (_, i) => i % 3 === 2 ? 0 : Math.floor(i / 3) + i % 3);
  const net = cityGraph({ nodes, links }), bare = startTiles(index), driven = startTiles(index, net);
  assert.equal(driven.length, 12);
  assert.ok(driven.some((ids, i) => ids.length > bare[i].length));
  const row = id => Number(id.split('_')[1]);
  assert.ok(driven.every((ids, i) => ids.filter(id => !bare[i].includes(id)).every(id => Math.abs(row(id) - 20) <= 1)));
});
