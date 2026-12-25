// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { areaIndex } from './mapped/area-index.js';
import { tileFrame } from './mapped/tile-index.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { hanWaterY, hanRiver, lowestWater } from './mapped/water-level.js';

test('서울의 모든 조각에서 그려진 땅이 한강 수면 위로 올라오지 않는다', () => {
  const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root))), frame = tileFrame(index, Object.keys(index.regions)[0]);
  const read = (id, layer) => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file));
  };
  const half = index.grid.size / 2, covered = [];
  let tiles = 0;
  for (const id of Object.keys(index.tiles)) {
    const surface = read(id, 'surface');
    if (!surface.data.water.some(item => item.sourceId === hanRiver)) continue;
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(layer => [layer, layer === 'surface' ? surface : read(id, layer)])));
    const [ox, oz] = frame.middle(id), han = x => hanWaterY(frame.easting(x + ox));
    const low = lowestWater(data, (x, z) => frame.level(x + ox, z + oz) ?? data.elevation.waterY, han);
    const ground = groundSampler(data.elevation), wet = areaIndex(data.surface.water.filter(item => item.sourceId === hanRiver));
    let points = 0, over = 0;
    for (let x = 4 - half; x < half; x += 8) for (let z = 4 - half; z < half; z += 8) {
      if (!wet(x, z)) continue;
      points++;
      // terrain-shader.js 는 물 자리의 땅을 이 높이보다 2cm 넘게 높을 때만 지우고, 수면은 7cm 위에 놓인다.
      const soil = ground(x, z);
      if (soil > han(x) + .07 && soil - low <= .02) over++;
    }
    if (points) tiles++;
    if (over) covered.push(`${id} ${over}/${points}`);
  }
  assert.ok(tiles > 80, String(tiles));
  assert.deepEqual(covered, []);
});
