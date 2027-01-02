// 정본: [청량리 구역 건물 · 명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { facingOf, seedOf, sharedModel, shown } from './shared-model.mjs';

// 2026-12-20에 instances.mjs가 지금의 강북경찰서 옛 건물(11305000219420)에 적은 정면, 외벽, 씨앗이다.
test('건물 설정에서 만든 공용 모형은 instances.mjs가 적던 값과 같다', () => {
  const ring = [[0, 0], [10, 0], [10, 6], [0, 6], [0, 0]], model = sharedModel({ key: 'gis_buildings/11305000219420', name: '강북경찰서', landmark: 'suyu-way415158414', type: 'police', ring, settings: { entrance: { wall: 1 }, facade: { preset: 'brick-brown' } } });
  assert.deepEqual(model.ops[0].args.skin, { finish: 'brick', wall: '#80503f', trim: '#b79f86', frame: '#dcd9cf', window: 'pair' });
  assert.equal(model.ops[0].args.seed, 67370);
  assert.deepEqual([model.building, model.landmarks], ['gis_buildings/11305000219420', ['suyu-way415158414']]);
});

test('정면은 현관 벽의 방향이고, 현관 벽이 4m보다 짧으면 가장 긴 벽을 쓴다', () => {
  const ring = [[0, 0], [10, 0], [10, 3], [0, 3], [0, 0]];
  assert.equal(facingOf(ring, 2), 180);
  assert.equal(facingOf(ring, 1), facingOf(ring, undefined));
  assert.equal(seedOf('a'), 7 * 31 + 97);
  assert.equal(shown('무명 시설 (1)'), '');
});
