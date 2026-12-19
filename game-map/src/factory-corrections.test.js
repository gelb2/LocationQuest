// 정본: [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { corrections } from '../tools/factory/run/corrections.mjs';

const site = new URL('../public/cities/seoul/', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, site))), zipped = path => JSON.parse(gunzipSync(readFileSync(new URL(path, site))));
test('확인해 고친 건물이 실려 있는 조각과 설정에 그대로 있다', () => {
  const index = read('tiles/index.json'), current = read('buildings/current.json');
  for (const { key, tile, gone, record = {}, settings = {}, model } of corrections().buildings) {
    const items = zipped(`tiles/${tile}/structures-${index.tiles[tile].layers.structures[0].slice(0, 12)}.json.gz`).data.buildings.filter(item => item.sourceId === key), entry = zipped(`buildings/tiles/${tile}-${current.tiles[tile]}.json.gz`).buildings[key];
    if (gone) { assert.equal(items.length, 0, key); assert.equal(entry, undefined, key); continue; }
    assert.equal(items.length, 1, key);
    for (const [name, value] of Object.entries(record)) assert.deepEqual(items[0][name] ?? null, value, `${key} ${name}`);
    for (const [name, value] of Object.entries(settings)) assert.deepEqual(entry[name], value, `${key} ${name}`);
    if (model) assert.ok(zipped(`buildings/models/${entry.model.id.slice(6)}.json.gz`).ops.length);
  }
});
