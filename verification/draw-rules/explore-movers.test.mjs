// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 브라우저 없이 움직이는 것의 장(explore.mjs movers)을 대역으로 돌린다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { movers } from './explore.mjs';
import * as routes from '../../game-map/src/mapped/moving-routes.js';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import { index } from '../../game-map/tools/courses/scenes.mjs';

test('분수, 전동차, 유람선 앞에서 차례로 한 장씩 찍는다', async () => {
  const eye = new PerspectiveCamera(), target = new Vector3(), shots = [];
  await movers({ frame: tileFrame(index, 'jongno') }, { add: (world, seen, label, { spot }) => shots.push([label, seen === eye, spot === target]) }, {
    module: async () => routes, eye, target, run: async () => {}, stand() {}, clockAt() {}, arrive: async () => {},
  });
  assert.deepEqual(shots, [['분수 40m', true, true], ['전동차 40m', true, true], ['유람선 40m', true, true]]);
});
