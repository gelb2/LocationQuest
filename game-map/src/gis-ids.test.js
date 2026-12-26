import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { isBuildingKey } from '../../src/shared/buildings/contract.mjs';

// Seoul's tiles name a GIS building 'gis_buildings/<sigungu 5><number 8><part 1>' (2026). A model table that still asks for an older
// short number finds nothing, and its model silently stays a plain block. Every GIS number a model asks for must be on a tile.
// Numbers known to be old wait in `pending` with the region that fixes them; a pending number that resolves must leave the list too.
const pending = {
};

const known = new Set();
test.before(() => {
  const tiles = new URL('../public/cities/seoul/tiles/', import.meta.url);
  for (const name of readdirSync(tiles)) {
    if (!statSync(new URL(name, tiles)).isDirectory()) continue;
    const folder = new URL(name + '/', tiles);
    const file = readdirSync(folder).find(item => item.startsWith('structures') && item.includes('.json'));
    if (!file) continue;
    const bytes = readFileSync(new URL(file, folder));
    for (const { sourceId } of JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes).data.buildings) known.add(sourceId);
  }
  assert.ok(known.size > 700000, `읽은 건물 ${known.size}채`);
});

test('every building on a Seoul tile has a number the building editor and its database accept', () => {
  assert.deepEqual([...known].filter(key => !isBuildingKey(key)).slice(0, 10), []);
});

test('every GIS building number a Seoul model asks for is on a Seoul tile', () => {
  const models = new URL('./world-real/', import.meta.url), asked = new Map();
  for (const file of readdirSync(models, { recursive: true }).filter(item => item.endsWith('.js') && !item.endsWith('.test.js')))
    for (const [id] of readFileSync(new URL(file, models), 'utf8').matchAll(/gis_buildings\/\d{6,}/g)) asked.set(id, file);
  const waiting = new Set(Object.values(pending).flat().map(number => 'gis_buildings/' + number));
  const missing = [...asked].filter(([id]) => !known.has(id) && !waiting.has(id)).map(([id, file]) => `${file}: ${id}`);
  assert.deepEqual(missing, [], '서울 조각에 없는 GIS 번호입니다. 14자리 번호(구 5 + 번호 8 + 부분 1)로 고치세요.');
  const solved = [...waiting].filter(id => known.has(id) || !asked.has(id));
  assert.deepEqual(solved, [], '고쳐진 번호입니다. pending에서 지우세요.');
});
