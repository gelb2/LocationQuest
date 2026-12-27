// 정본: [탄천 물가](../../design/TERRAIN-DATA-CANON.md#탄천-물가)
import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneOf } from '../tools/battle-starts.mjs';
import { areaIndex } from './mapped/area-index.js';
import { groundSampler } from './mapped/spatial.js';
import { wideLevels } from './mapped/water-level.js';

const tancheon = data => data.surface.water.filter(({ sourceId }) => sourceId === 'streams/water/401');

test('탄천은 제방 사이 전체가 아니라 저수로를 흐르고, 바닥에서 2m 넘게 뜨지 않는다', () => {
  // 제방 안쪽 전체가 물이던 때는 수면이 둑마루 높이를 따라 -3_7 에서 바닥보다 5.8m, -1_9 에서 4.59m 높았다.
  for (const id of ['-3_7', '-1_9', '-1_8', '-1_7', '-2_7', '-3_6']) {
    const data = sceneOf(id), river = tancheon(data), wet = areaIndex(river), ground = groundSampler(data.elevation);
    let points = 0, high = 0;
    for (let x = -476; x < 480; x += 8) for (let z = -476; z < 480; z += 8) {
      const item = wet(x, z);
      if (!item) continue;
      points++;
      high = Math.max(high, wideLevels(data)(item)(x, z) - ground(x, z));
    }
    assert.ok(points > 100, `${id} ${points}`);
    assert.ok(high < 2, `${id} 바닥보다 ${high.toFixed(2)}m 높다`);
  }
});

test('탄천 둔치에 있는 건물은 물 밖에 선다', () => {
  const data = sceneOf('0_9'), wet = areaIndex(tancheon(data));
  const buildings = data.structures.buildings.filter(({ id }) => /^gis_buildings\/117100000(05110|05240|05260|05270):/.test(id));
  assert.equal(buildings.length, 4);
  for (const { id, ring } of buildings) assert.deepEqual(ring.filter(point => wet(...point)), [], id);
});
