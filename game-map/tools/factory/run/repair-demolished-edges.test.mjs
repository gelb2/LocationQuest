// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { encodeCoordinates } from '../../pack-tile-coordinates.mjs';
import { correctTiles, demolishedDrops } from './corrections.mjs';
import { checkedLayer, digest } from './publication.mjs';
import { repairDemolishedEdges } from './repair-demolished-edges.mjs';

const read = path => JSON.parse(readFileSync(path));
const grid = { west: 0, north: 0, size: 960 };
const ring = [[1.25, 2.5], [6.0, 2.5], [6.0, 8.1], [1.25, 2.5]];
const item = (id, sourceId = id.split(':')[0]) => ({ id, sourceId, ring });

function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), 'lq-demolished-edges-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function layer(folder, tile, name, buildings) {
  const raw = Buffer.from(JSON.stringify({ schemaVersion: 1, tile, layer: name, data: { buildings, trees: [] } }));
  const hash = digest(raw), binary = encodeCoordinates(raw), packed = digest(binary).slice(0, 12);
  const dir = join(folder, tile);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name + '-' + hash.slice(0, 12) + '.json.gz'), gzipSync(raw));
  writeFileSync(join(dir, name + '-' + packed + '.bin.gz'), gzipSync(binary));
  return [hash, raw.length, packed];
}

test('확정 철거는 제 조각과 이웃 가장자리에서 빠지고 겹친 도형의 존치는 이어진다', t => {
  const folder = temporary(t), indexFile = join(folder, 'index.json');
  const dropped = item('empty:0'), otherPart = item('empty:1'), overlap = item('keep:0');
  const first = '0_0', next = '1_0';
  const tiles = {
    [first]: { layers: { structures: layer(folder, first, 'structures', [dropped, otherPart, overlap]), edge: layer(folder, first, 'edge', [dropped, overlap]) } },
    [next]: { layers: { structures: layer(folder, next, 'structures', [overlap]), edge: layer(folder, next, 'edge', [dropped, overlap]) } },
  };
  writeFileSync(indexFile, JSON.stringify({ grid, tiles }));
  const drops = demolishedDrops({ tiles: { [first]: [{ id: dropped.id, why: '빈 땅' }] } });
  drops.push({ id: overlap.id, tile: first, stay: next });
  const run = () => correctTiles(folder, [first, next], { buildings: [], demolished: [], overlaps: { drops, take: [] } });
  assert.deepEqual(run().바꾼층, [first + '/structures', first + '/edge', next + '/edge']);
  const after = read(indexFile).tiles;
  const items = (tile, name) => checkedLayer(folder, tile, name, after[tile].layers[name]).value.data.buildings;
  assert.deepEqual(items(first, 'structures'), [otherPart]);
  assert.deepEqual(items(first, 'edge'), [overlap]);
  assert.deepEqual(items(next, 'structures'), [overlap]);
  assert.deepEqual(items(next, 'edge'), []);
  assert.deepEqual(run().바꾼층, []);
});

test('두 조각의 남은 가장자리와 외벽 설정만 고치고 좌표 압축본과 목록을 함께 바꾼다', t => {
  const root = temporary(t), folder = join(root, 'tiles'), buildings = join(root, 'buildings');
  const indexFile = join(folder, 'index.json'), currentFile = join(buildings, 'current.json');
  const journal = join(root, 'journal');
  const keys = { '-10_-12': 'gis_buildings/11320000036780', '-25_-2': 'gis_buildings/11500000125670' };
  const neighbor = item('kept:0'), keep = { facade: { preset: 'stone' } };
  const index = { grid, revision: 'before', tiles: {} }, current = { revision: 7, tiles: {} };
  const previous = {};
  for (const [tile, key] of Object.entries(keys)) {
    const layers = {
      structures: layer(folder, tile, 'structures', [neighbor]),
      edge: layer(folder, tile, 'edge', [neighbor, item(key + ':0')]),
    };
    index.tiles[tile] = { layers };
    const text = JSON.stringify({ v: 1, tile, buildings: { kept: keep, [key]: { facts: { floors: 1 } } } });
    const hash = digest(text).slice(0, 12), path = join(buildings, 'tiles', tile + '-' + hash + '.json.gz');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, gzipSync(text));
    current.tiles[tile] = hash;
    previous[tile] = path;
  }
  index.tiles['0_0'] = { layers: { edge: layer(folder, '0_0', 'edge', [neighbor]) } };
  writeFileSync(indexFile, JSON.stringify(index));
  writeFileSync(currentFile, JSON.stringify(current));

  assert.equal(repairDemolishedEdges(root, { journal }).clean, false);
  assert.equal(existsSync(journal), false);
  assert.deepEqual(read(indexFile), index);
  assert.deepEqual(read(currentFile), current);
  assert.deepEqual(repairDemolishedEdges(root, { apply: true, journal }).changed, { edge: 2, settings: 2 });

  const nextIndex = read(indexFile), nextCurrent = read(currentFile);
  assert.equal(nextCurrent.revision, 8);
  assert.equal(nextIndex.revision, digest(JSON.stringify(nextIndex.tiles)));
  assert.deepEqual(nextIndex.tiles['0_0'], index.tiles['0_0']);
  for (const tile of Object.keys(keys)) {
    const { layers } = nextIndex.tiles[tile], old = index.tiles[tile].layers;
    assert.deepEqual(layers.structures, old.structures);
    const edge = checkedLayer(folder, tile, 'edge', layers.edge).value;
    assert.deepEqual(edge.data, { buildings: [neighbor], trees: [] });
    assert.equal(existsSync(join(folder, tile, 'edge-' + old.edge[0].slice(0, 12) + '.json.gz')), false);
    assert.equal(existsSync(join(folder, tile, 'edge-' + old.edge[2] + '.bin.gz')), false);
    assert.equal(existsSync(previous[tile]), false);
    const path = join(buildings, 'tiles', tile + '-' + nextCurrent.tiles[tile] + '.json.gz');
    assert.deepEqual(JSON.parse(gunzipSync(readFileSync(path))).buildings, { kept: keep });
  }
  assert.equal(repairDemolishedEdges(root, { journal }).clean, true);
  assert.deepEqual(repairDemolishedEdges(root, { apply: true, journal }).changed, { edge: 0, settings: 0 });
  assert.deepEqual(read(indexFile), nextIndex);
  assert.deepEqual(read(currentFile), nextCurrent);
});
