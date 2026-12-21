import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { zoneTiles as shape } from './shape/paths.mjs';
import { zoneTiles as verify } from './verify/paths.mjs';

test('서울 32개 구역의 제작과 검증이 지도 조각을 정확히 한 번씩 읽는다', () => {
  const zones = JSON.parse(readFileSync(new URL('../../geodata/cities/seoul/zone-tiles.json', import.meta.url)));
  const all = Object.values(zones).flat();
  assert.equal(Object.keys(zones).length, 32);
  assert.equal(all.length, 762);
  assert.equal(new Set(all).size, all.length);
  for (const [zone, tiles] of Object.entries(zones)) {
    assert.deepEqual(shape(zone), tiles, zone);
    assert.deepEqual(verify(zone), tiles, zone);
  }
  assert.equal(shape('nowon').includes('-7_-14'), false);
  assert.equal(verify('dobong').includes('-7_-14'), true);
});
