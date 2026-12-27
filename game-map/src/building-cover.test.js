// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { buildingCoverTurn, coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';

test('가리개를 그리지 않은 카메라에는 가리지 않았다고 답한다', () => {
  const camera = new PerspectiveCamera();
  assert.equal(coveredByBuildings(camera, -1, 0, -51, 1, 2, -49), false);
  drawBuildingCover(camera, []);
  assert.equal(coveredByBuildings(camera, -1, 0, -51, 1, 2, -49, 10), false);
  assert.equal(typeof buildingCoverTurn(), 'number');
});
