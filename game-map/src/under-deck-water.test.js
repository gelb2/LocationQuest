// 정본: [다리 밑의 물](../../design/TERRAIN-DATA-CANON.md#다리-밑의-물)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { areaIndex } from './mapped/area-index.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
const read = (id, layer) => {
  const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file)).data;
};

test('노량대교 밑의 한강에 물이 있다', () => {
  const wet = areaIndex(read('-14_5', 'surface').water);
  // 잇기 전에 맨땅이던 자리의 점
  assert.ok(wet(-184, 262));
});
