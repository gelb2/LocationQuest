// 정본: [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { correctTiles, corrections, newBuildings, overlapped, within } from '../tools/factory/run/corrections.mjs';
import { movedBases } from '../tools/factory/run/bases.mjs';
import { pointedAt } from '../tools/factory/run/references.mjs';
import { unsetBuildings } from '../tools/factory/run/unset.mjs';

const site = new URL('../public/cities/seoul/', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, site))), zipped = path => JSON.parse(gunzipSync(readFileSync(new URL(path, site))));
const index = read('tiles/index.json'), current = read('buildings/current.json'), held = new Map();
const once = (key, make) => { if (!held.has(key)) held.set(key, make()); return held.get(key); };
const layer = (tile, name) => once(tile + name, () => zipped(`tiles/${tile}/${name}-${index.tiles[tile].layers[name][0].slice(0, 12)}.json.gz`).data), settingsOf = tile => once(tile, () => zipped(`buildings/tiles/${tile}-${current.tiles[tile]}.json.gz`).buildings);
const listOf = name => JSON.parse(readFileSync(new URL(`../tools/factory/run/${name}`, import.meta.url)));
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
  // 항공 사진에는 건물이 서 있고 길 자료의 선이 그 건물을 지나는 곳: 수아주 서울대.
  const misdrawn = new Set(['ngii/B0010000000RFPKMD']);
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
    assert.ok(met <= 12 || misdrawn.has(key), `${key} ${tile} ${met.toFixed(1)}m`);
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

test('겹친 건물은 적힌 도형만 빼고, 두 조각에 든 건물은 한 조각에 남기며, 다시 걸어도 같다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-overlaps-')), ring = [[440, 0], [450, 0], [450, 10], [440, 0]];
  const save = (tile, name, data) => { const text = JSON.stringify({ data }), hash = createHash('sha256').update(text).digest('hex'); mkdirSync(join(folder, tile), { recursive: true }); writeFileSync(join(folder, tile, `${name}-${hash.slice(0, 12)}.json`), text); return [hash, Buffer.byteLength(text)]; };
  try {
    const all = ids => ({ buildings: ids.map(id => ({ id, sourceId: id.split(':')[0], ring })) });
    const tiles = { '0_0': { layers: { structures: save('0_0', 'structures', all(['a:0', 'a:1', 'both:0', 'stay:0'])), edge: save('0_0', 'edge', all(['both:0'])) } }, '1_0': { layers: { structures: save('1_0', 'structures', all(['both:0'])), edge: save('1_0', 'edge', all(['a:0', 'both:0', 'stay:0'])) } } };
    writeFileSync(join(folder, 'index.json'), JSON.stringify({ grid: { west: 0, north: 0, size: 960 }, tiles }));
    const overlaps = overlapped({ tiles: { '0_0': [{ id: 'a:0', by: 'stay:0' }, { id: 'both:0', by: 'both:0', stay: '1_0' }] }, take: { 'stay:0': { tile: '0_0', year: 2014, name: '새집' } } });
    const open = (id, name) => { const list = JSON.parse(readFileSync(join(folder, 'index.json'))); return JSON.parse(readFileSync(join(folder, id, `${name}-${list.tiles[id].layers[name][0].slice(0, 12)}.json`))).data.buildings; };
    correctTiles(folder, ['0_0', '1_0'], { buildings: [], demolished: [], overlaps });
    const ids = (id, name) => open(id, name).map(item => item.id);
    assert.deepEqual([ids('0_0', 'structures'), ids('0_0', 'edge'), ids('1_0', 'structures'), ids('1_0', 'edge')], [['a:1', 'stay:0'], ['both:0'], ['both:0'], ['stay:0']]);
    assert.deepEqual([open('0_0', 'structures')[1].year, open('1_0', 'edge')[0].name], [2014, '새집']);
    assert.equal(correctTiles(folder, ['0_0', '1_0'], { buildings: [], demolished: [], overlaps }).바꾼층.length, 0);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('가장자리에 이웃 건물이 없는 조각은 값만 고치는 줄이 있어도 그대로 둔다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-no-edge-')), save = (name, data) => { const text = JSON.stringify({ data }), hash = createHash('sha256').update(text).digest('hex'); mkdirSync(join(folder, '0_0'), { recursive: true }); writeFileSync(join(folder, '0_0', `${name}-${hash.slice(0, 12)}.json`), text); return [hash, Buffer.byteLength(text)]; };
  try {
    writeFileSync(join(folder, 'index.json'), JSON.stringify({ grid: { west: 0, north: 0, size: 960 }, tiles: { '0_0': { layers: { structures: save('structures', { buildings: [{ id: 'low:0', sourceId: 'low', heightM: 3, ring: [[0, 0], [9, 0], [9, 9], [0, 0]] }] }), edge: save('edge', { trees: [] }) } } } }));
    assert.deepEqual(correctTiles(folder, ['0_0'], { buildings: newBuildings([{ key: 'low', tile: '0_0', floors: 2, heightM: 7 }]), demolished: [] }).바꾼층, ['0_0/structures']);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('번호가 적힌 건물은 겹쳐도 빼지 않고, 빠진 도형 대신 남는 건물은 목록에 없다', () => {
  const { drops } = overlapped(), gone = new Set(drops.filter(one => !one.stay).map(one => one.id));
  assert.equal(new Set(drops.map(one => `${one.tile} ${one.id}`)).size, drops.length);
  const twice = overlapped(listOf('overlapped.json')).drops, off = new Set(twice.filter(one => !one.stay).map(one => one.id));
  for (const { id, by, why, stay } of twice) if (by && !stay && why !== '큰 도형') assert.ok(!off.has(by), `${id} 대신 남는 ${by}도 빠진다`);
  const { left, tiles } = listOf('on-road.json'), around = tile => { const [x, z] = tile.split('_').map(Number); return [0, -1, 1].flatMap(i => [0, -1, 1].map(j => `${x + i}_${z + j}`)).filter(id => index.tiles[id]); };
  for (const [tile, rows] of Object.entries(left)) for (const { id } of rows) assert.ok(!gone.has(id), `${tile} ${id}: 남기기로 한 건물이 빠진다`);
  // 출입구와 정류장은 대신 서는 모형이 그 조각이나 이웃 조각에 있어야 한다.
  for (const [tile, rows] of Object.entries(tiles)) for (const { id, why, by } of rows) if (by) assert.ok(around(tile).some(near => layer(near, 'street')[why === '역 출입구' ? 'signals' : 'stops']?.some(one => one.id === by)), `${id} 자리에 설 ${by}가 ${tile} 조각과 이웃에 없다`);
  assert.deepEqual(pointedAt(drops), []);
  const [one] = drops, key = one.id.replace(/:\d+$/u, '');
  assert.equal(pointedAt([one], { [key]: { floors: 3 } }, []).length, 1);
  assert.equal(pointedAt([one], undefined, [['코스', JSON.stringify([one.id])]]).length, 1);
});

test('헐린 건물은 사진에서 빈 땅이나 공사장으로 확인한 것뿐이고, 세우거나 값을 고친 건물은 빼지 않는다', () => {
  const rows = Object.values(listOf('demolished.json').tiles).flat(), own = id => id.replace(/:\d+$/u, ''), kept = new Set(newBuildings().filter(one => !one.gone).map(one => one.key));
  assert.ok(rows.length > 1000);
  for (const { id, why, roof } of rows) { assert.ok(['빈 땅', '공사장'].includes(why) && roof <= .15, id); assert.ok(!kept.has(own(id)), `${id}: 고친 건물이 빠진다`); }
});

test('길 둑에 묻힌 건물은 그려지는 땅으로 올리고, 비탈에 걸친 건물은 그대로 둔다', () => {
  const at = (id, x, baseY) => ({ id, baseY, ring: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 0]] });
  const buildings = [at('buried', 100, 20), at('floating', 100, 40), at('sloped', 0, 22), at('level', 100, 29.5)], terrainAt = x => x >= 100 ? 30 : 20 + x / 2;
  assert.deepEqual(movedBases('0_0', { structures: { buildings } }, { terrainAt }).map(({ id, record }) => [id, record.baseY]), [['buried', 30], ['floating', 30]]);
});

test('굽고 나면 설정 없이 서게 될 건물을 하나에서 멈추지 않고 모두 찾는다', () => {
  const at = id => ({ id: id + ':0', sourceId: id }), good = { v: 1 };
  const found = unsetBuildings(['0_0', '1_0'], {
    standing: id => id === '0_0' ? ['kept', 'bare', 'old', 'overlap', 'moved'].map(at) : [at('bare-2')],
    raised: [{ key: 'new', tile: '0_0' }, { key: 'new-bad', tile: '1_0' }, { key: 'new-none', tile: '1_0' }], gone: new Set(['old']), drops: [{ id: 'overlap:0', tile: '0_0' }],
    fresh: new Map([['new', { tile: '0_0' }], ['new-bad', { tile: '1_0' }], ['new-none', { tile: '1_0' }], ['moved', { tile: '0_0' }]]),
    have: id => id === '0_0' ? { kept: good, moved: good } : {}, made: id => id === '0_0' ? { new: good } : { 'new-bad': {} }, valid: value => value.v === 1,
  });
  assert.deepEqual(found.map(one => [one.tile, one.key, one.새설정]), [['0_0', 'bare', false], ['0_0', 'moved', true], ['1_0', 'bare-2', false], ['1_0', 'new-bad', true], ['1_0', 'new-none', true]]);
});

test('옛 담과 포장은 길 층에서 한 번만 바뀌고 다시 걸어도 같다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-yards-'));
  const save = (name, data) => { const text = JSON.stringify({ data }), hash = createHash('sha256').update(text).digest('hex'); mkdirSync(join(folder, '0_0'), { recursive: true }); writeFileSync(join(folder, '0_0', `${name}-${hash.slice(0, 12)}.json`), text); return [hash, Buffer.byteLength(text)]; };
  try {
    const street = save('street', { fences: [{ id: 'wall' }, { id: 'kept' }], roadSurfaces: [{ id: 'old' }] }), mobility = save('mobility', { roads: [] });
    writeFileSync(join(folder, 'index.json'), JSON.stringify({ grid: { west: 0, north: 0, size: 960 }, tiles: { '0_0': { layers: { street, mobility } } } }));
    const yards = { tiles: { '0_0': { drop: ['wall', 'old'], add: [{ id: 'new' }] } } }, run = () => correctTiles(folder, ['0_0'], { buildings: [], demolished: [], yards });
    assert.deepEqual(run().바꾼층, ['0_0/street']);
    const list = JSON.parse(readFileSync(join(folder, 'index.json'))), data = JSON.parse(readFileSync(join(folder, '0_0', `street-${list.tiles['0_0'].layers.street[0].slice(0, 12)}.json`))).data;
    assert.deepEqual(data, { fences: [{ id: 'kept' }], roadSurfaces: [{ id: 'new' }] });
    assert.deepEqual(list.tiles['0_0'].layers.mobility, mobility);
    assert.equal(run().바꾼층.length, 0);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
