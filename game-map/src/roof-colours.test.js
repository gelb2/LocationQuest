// 정본: [모양 결정](../tools/factory/shape/README.md)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { FUN_COLORS } from '../tools/factory/shape/roof.mjs';

test('서울 건물 자료의 지붕에는 채도가 끝까지 찬 색이 없고, 놀이시설 색은 궁궐·종묘·시장에 없다', () => {
  const root = new URL('../public/cities/seoul/buildings/', import.meta.url), { tiles } = JSON.parse(readFileSync(new URL('current.json', root)));
  const raw = [], fun = [];
  for (const [id, hash] of Object.entries(tiles)) {
    const { buildings } = JSON.parse(gunzipSync(readFileSync(new URL(`tiles/${id}-${hash}.json.gz`, root))));
    for (const [key, { roof }] of Object.entries(buildings)) {
      if (!roof?.color) continue;
      const parts = [1, 3, 5].map(at => Number.parseInt(roof.color.slice(at, at + 2), 16));
      if (Math.min(...parts) === 0 && Math.max(...parts) >= 128) raw.push(`${key} ${roof.color}`);
      if (FUN_COLORS.includes(roof.color) && /^-1[2-4]_-?[0-4]$/.test(id)) fun.push(`${key} ${roof.color}`);
    }
  }
  assert.deepEqual(raw, []);
  assert.deepEqual(fun, []);
});
