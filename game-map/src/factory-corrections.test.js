// 정본: [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { correctTiles, corrections, newBuildings, within } from '../tools/factory/run/corrections.mjs';

const site = new URL('../public/cities/seoul/', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, site))), zipped = path => JSON.parse(gunzipSync(readFileSync(new URL(path, site))));
const index = read('tiles/index.json'), current = read('buildings/current.json'), held = new Map();
const once = (key, make) => { if (!held.has(key)) held.set(key, make()); return held.get(key); };
const layer = (tile, name) => once(tile + name, () => zipped(`tiles/${tile}/${name}-${index.tiles[tile].layers[name][0].slice(0, 12)}.json.gz`).data), settingsOf = tile => once(tile, () => zipped(`buildings/tiles/${tile}-${current.tiles[tile]}.json.gz`).buildings);
const standing = tile => once(tile + ' 건물', () => Map.groupBy(layer(tile, 'structures').buildings, item => item.sourceId));

test('확인해 고친 건물과 새 건물이 실려 있는 조각과 설정에 그대로 있다', () => {
  for (const { key, tile, gone, parts, record = {}, settings = {}, model } of corrections().buildings) {
    const items = standing(tile).get(key) ?? [], entry = settingsOf(tile)[key];
    if (gone) { assert.equal(items.length, 0, key); continue; }
    assert.equal(items.length, parts?.length ?? 1, key);
    for (const [name, value] of Object.entries(record)) assert.deepEqual(items[0][name] ?? null, value, `${key} ${name}`);
    for (const [name, value] of Object.entries(settings)) assert.deepEqual(entry[name], value, `${key} ${name}`);
    if (parts) { assert.deepEqual(items.map(item => item.ring), parts.map(part => part.ring), key); assert.deepEqual([entry.facts.floors, entry.facts.heightM], [record.floors, record.heightM], key); }
    if (model) assert.ok(zipped(`buildings/models/${entry.model.id.slice(6)}.json.gz`).ops.length);
  }
});

test('새 건물은 차도의 가운데 선을 6m 넘게 막지 않는다', () => {
  const driven = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
  for (const { key, tile, parts } of newBuildings().filter(one => one.parts)) {
    let met = 0;
    for (const { ring, holes = [] } of parts) {
      const [xs, zs] = [0, 1].map(k => ring.map(p => p[k])), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
      for (const road of layer(tile, 'mobility').roads) if (driven.has(road.role)) for (const line of road.centerlines) for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        if (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[2] || Math.max(a[1], b[1]) < box[1] || Math.min(a[1], b[1]) > box[3]) continue;
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(long / .5);
        for (let s = 0; s < steps; s++) { const p = [a[0] + (b[0] - a[0]) * (s + .5) / steps, a[1] + (b[1] - a[1]) * (s + .5) / steps]; if (within(ring, p) && !holes.some(hole => within(hole, p))) met += long / steps; }
      }
    }
    // 고를 때는 벽에서 1.5m 안쪽만 센다. 벽을 스치는 만큼을 더 봐준다.
    assert.ok(met <= 12, `${key} ${tile} ${met.toFixed(1)}m`);
  }
});

test('새 건물은 제 조각에 서고 이웃 조각의 가장자리에도 적히며, 다시 걸어도 같다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-new-building-')), save = (tile, name, data) => {
    const text = JSON.stringify({ schemaVersion: 1, layer: name, tile, data }), hash = createHash('sha256').update(text).digest('hex');
    mkdirSync(join(folder, tile), { recursive: true }); writeFileSync(join(folder, tile, `${name}-${hash.slice(0, 12)}.json`), text); return [hash, Buffer.byteLength(text)];
  };
  try {
    const flat = height => ({ origin: [-528, -528], pitch: 12, cols: 89, rows: 89, heights: Array(89 * 89).fill(height) }), old = { id: 'old:0', sourceId: 'old', ring: [[440, 0], [450, 0], [450, 10], [440, 0]] };
    const tiles = Object.fromEntries([['0_0', 20], ['1_0', 30]].map(([id, height], i) => [id, { layers: { elevation: save(id, 'elevation', flat(height)), structures: save(id, 'structures', { buildings: i ? [] : [old] }), edge: save(id, 'edge', { buildings: i ? [{ ...old, ring: old.ring.map(([x, z]) => [x - 960, z]) }] : [] }) } }]));
    writeFileSync(join(folder, 'index.json'), JSON.stringify({ grid: { west: 0, north: 0, size: 960 }, tiles }));
    const rows = newBuildings([{ key: 'ngii/new', tile: '0_0', floors: 20, heightM: 66, parts: [{ ring: [[440, 0], [470, 0], [470, 30], [440, 30], [440, 0]], holes: [], point: [455, 15] }], gone: ['old'] }]);
    const open = (id, name) => { const list = JSON.parse(readFileSync(join(folder, 'index.json'))); return JSON.parse(readFileSync(join(folder, id, `${name}-${list.tiles[id].layers[name][0].slice(0, 12)}.json`))).data.buildings; };
    correctTiles(folder, ['0_0', '1_0'], { buildings: rows, demolished: [] });
    const [mine] = open('0_0', 'structures'), [beside] = open('1_0', 'edge');
    assert.deepEqual([open('0_0', 'structures').length, mine.sourceId, mine.floors, mine.baseY], [1, 'ngii/new', 20, 20]);
    assert.deepEqual([open('1_0', 'edge').length, beside.ring[0], beside.baseY], [1, [-520, 0], 20]);
    assert.equal(open('1_0', 'structures').length, 0);
    assert.equal(correctTiles(folder, ['0_0', '1_0'], { buildings: rows, demolished: [] }).바꾼층.length, 0);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
