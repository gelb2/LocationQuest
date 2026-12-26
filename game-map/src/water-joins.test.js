// 정본: [맞닿은 물 면](../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { areaIndex } from './mapped/area-index.js';
import { shoreline } from './mapped/shoreline.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
const read = (id, layer) => {
  const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file));
};

// 물가 선에서 바깥 1.3m와 3m가 모두 물이면 물 한가운데에 그린 흙 띠다. 잇기 전에는 조각마다 7,000m를 넘었다.
test('맞닿은 물 면 사이에 흙 띠가 서지 않는다', () => {
  for (const id of ['-8_10', '-8_-10', '-12_6']) {
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(layer => [layer, read(id, layer)])));
    const wet = areaIndex(data.surface.water);
    let strip = 0;
    for (const { a, b, id: edge } of shoreline(data.surface.water, data.manifest.bounds)) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      // 중심선에서 만든 5m 개울은 잇지 않는다.
      if (length < .3 || edge.startsWith('streams/ngii-river-line/')) continue;
      const nx = (b[1] - a[1]) / length, nz = -(b[0] - a[0]) / length;
      if (wet(x + nx * 1.3, z + nz * 1.3) && wet(x + nx * 3, z + nz * 3)) strip += length;
    }
    assert.ok(strip < 1000, `${id} ${Math.round(strip)}m`);
  }
});
