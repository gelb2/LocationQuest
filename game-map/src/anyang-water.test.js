// 정본: [안양천 물가](../../design/TERRAIN-DATA-CANON.md#안양천-물가)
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

test('안양천 둔치의 야구장 건물은 물 밖에 서고, 물 면은 저수로다', () => {
  const water = read('-22_4', 'surface').water.filter(item => item.sourceId === 'streams/water/366'), wet = areaIndex(water);
  const fields = read('-22_4', 'structures').buildings.filter(item => /RCT3FQ|RCWV7D|RCWV8E/.test(item.id));
  assert.equal(fields.length, 3);
  for (const building of fields) assert.deepEqual(building.ring.filter(point => wet(...point)), [], building.id);
  const area = ring => Math.abs(ring.slice(1).reduce((sum, b, i) => sum + ring[i][0] * b[1] - b[0] * ring[i][1], 0) / 2);
  const hectares = water.reduce((sum, item) => sum + area(item.ring) - item.holes.reduce((s, hole) => s + area(hole), 0), 0) / 1e4;
  assert.ok(hectares > 5 && hectares < 8, `${hectares}ha`);
});
