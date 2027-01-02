// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 지면 셰이더가 평면도를 길의 경계로 자르는 두 줄을 게임의 글 그대로 돌린다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { roadEdge } from '../../game-map/src/world-real/terrain-shader.js';
import { compile } from './compile.mjs';
import { runtime } from './runtime.mjs';

/** 평면도의 값 `value` 를 화소 하나의 길이 `pixel`(m)에서 읽었을 때의 [경계의 반폭, 칠]. */
function edge(value, pixel) {
  const out = { out1: 0, out2: 0 };
  compile(`varying float out1; varying float out2; void main() {
    float perPixel = ${pixel.toFixed(6)}, farTexel = 1.3, planTexel = .45, fine = 1.;
    vec3 plan = vec3(${value.toFixed(6)});
    ${roadEdge}
    out1 = soft; out2 = way.r;
  }`).run(runtime)(out);
  return [out.out1, out.out2];
}

test('평면도의 .5 가 길의 경계이고, 경계의 반폭은 .03 과 .5 사이에서 화소 크기를 따른다', () => {
  for (const pixel of [0, .01, .45, 5]) assert.ok(Math.abs(edge(.5, pixel)[1] - .5) < 1e-9);
  assert.deepEqual(edge(.46, .001), [.03, 0]);
  assert.deepEqual(edge(.54, .001), [.03, 1]);
  assert.ok(Math.abs(edge(.5, .45)[0] - .45) < 1e-6);
  assert.equal(edge(.5, 100)[0], .5);
  assert.ok(edge(.25, 100)[1] > 0 && edge(.25, 100)[1] < .5);
});
