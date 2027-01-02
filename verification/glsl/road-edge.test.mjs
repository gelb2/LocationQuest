// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도) · [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 지면 셰이더가 평면도를 길의 경계로 자르는 줄과 먼 땅이 길 그림을 나누는 줄을 게임의 글 그대로 돌린다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { splitRoads } from '../../game-map/src/world-real/far-ground-roads.js';
import { firmEdge, roadEdge } from '../../game-map/src/world-real/terrain-shader.js';
import { compile } from './compile.mjs';
import { runtime } from './runtime.mjs';

/** 경계의 아래가 위보다 낮지 않으면 멈춘다. GLSL 의 뒤집힌 smoothstep 은 결과가 정해지지 않는다. */
const strict = { ...runtime, smoothstep(low, high, value) {
  [value].flat().forEach((_, i) => assert.ok((Array.isArray(low) ? low[i] : low) < (Array.isArray(high) ? high[i] : high), `smoothstep ${low} ${high}`));
  return runtime.smoothstep(low, high, value);
} };

/** 평면도의 값 `value` 를 화소 하나의 길이 `pixel`(m)에서 읽었을 때의 [경계의 반폭, 칠]. */
function edge(value, pixel) {
  const out = { out1: 0, out2: 0 };
  compile(`varying float out1; varying float out2; void main() {
    float perPixel = ${pixel.toFixed(6)}, farTexel = 1.3, planTexel = .45, fine = 1.;
    vec3 plan = vec3(${value.toFixed(6)});
    ${roadEdge}
    out1 = soft; out2 = way.r;
  }`).run(strict)(out);
  return [out.out1, out.out2];
}

/** 먼 칸의 몫 `plain`, 화소에 값이 바뀌는 폭 `run` 에서의 [가까운 칸의 칠, 새 칠, 새 반폭]. */
function firmed(value, pixel, run, plain) {
  const out = { out1: 0, out2: 0, out3: 0 };
  compile(`varying float out1; varying float out2; varying float out3; void main() {
    float perPixel = ${pixel.toFixed(6)}, farTexel = 1.3, planTexel = .45, fine = 1., plain = ${plain.toFixed(6)};
    vec3 plan = vec3(${value.toFixed(6)}), run = vec3(${run.toFixed(6)});
    ${roadEdge}
    out1 = way.r;
    ${firmEdge}
    out2 = way.r;
    out3 = soft;
    if (plain > 0.) out3 = mix(soft, min(soft, mix(.5, clamp(run.r * .9, .03, .5), smoothstep(.02, .10, run.r))), plain);
  }`).run(strict)(out);
  return [out.out1, out.out2, out.out3];
}

test('평면도의 .5 가 길의 경계이고, 경계의 반폭은 .03 과 .5 사이에서 화소 크기를 따른다', () => {
  for (const pixel of [0, .01, .45, 5]) assert.ok(Math.abs(edge(.5, pixel)[1] - .5) < 1e-9);
  assert.deepEqual(edge(.46, .001), [.03, 0]);
  assert.deepEqual(edge(.54, .001), [.03, 1]);
  assert.ok(Math.abs(edge(.5, .45)[0] - .45) < 1e-6);
  assert.equal(edge(.5, 100)[0], .5);
  assert.ok(edge(.25, 100)[1] > 0 && edge(.25, 100)[1] < .5);
});

test('먼 칸의 경계는 넓어지지 않고, 가까운 칸과 값이 거의 그대로인 옅은 길은 전과 같다', () => {
  for (const value of [0, .2, .4, .46, .5, .54, .8, 1]) for (const pixel of [0, .1, .45, 1, 4, 100]) for (const run of [0, .01, .02, .05, .1, .3, 2]) for (const plain of [0, .4, 1]) {
    const [was, now, half] = firmed(value, pixel, run, plain);
    assert.ok(Number.isFinite(now) && now >= 0 && now <= 1, `${value} ${pixel} ${run} ${plain}`);
    // 경계 .5 의 양쪽으로 갈라지는 방향은 그대로이고, 칠은 .5 에서 더 멀어진다.
    assert.ok(Math.abs(now - .5) >= Math.abs(was - .5) - 1e-9);
    assert.ok((value - .5) * (now - .5) >= -1e-9 && half <= firmed(value, pixel, 0, 0)[2] + 1e-9);
    if (!plain || run <= .02) assert.ok(Math.abs(now - was) < 1e-9);
  }
  // 값이 뚜렷이 바뀌는 먼 화소는 길의 안이 꽉 찬다.
  const [was, now] = firmed(.62, 4, .12, 1);
  assert.ok(was < .7 && now === 1, `${was} ${now}`);
  assert.equal(firmed(.4, 4, 0, 1)[1], firmed(.4, 4, 0, 0)[1], '.4 의 평지는 그대로');
});

/** 길 그림의 값 `road` 를 화소가 `stride` 텍셀을 건너뛰는 자리에서 나눈 [차도, 보도, 자전거길, 경계석, 칠]. */
function split(road, stride, bare = 1) {
  const out = { out1: [0, 0, 0], out2: 0, out3: 0 }, number = value => value.toFixed(6);
  compile(`varying vec3 out1; varying float out2; varying float out3; void main() {
    float farStride = ${number(stride)}, farBare = ${number(bare)};
    vec4 road = vec4(${road.map(number)});
    ${splitRoads}
    out1 = farWay; out2 = farKerbing; out3 = farPainting;
  }`).run(strict)(out);
  return [...out.out1, out.out2, out.out3];
}

test('먼 길은 어느 값에서도 유한한 몫이고, 칠은 차도 위에만, 경계석은 차도와 보도의 사이에만 선다', () => {
  for (const red of [0, .1, .28, .45, .6, .75, 1]) for (const green of [0, .2, .5, 1]) for (const alpha of [0, .5, 1]) for (const stride of [0, .5, 2, 8, 100]) {
    const values = split([red, green, 0, alpha], stride);
    assert.ok(values.every(value => Number.isFinite(value) && value >= 0 && value <= 1), `${red} ${green} ${alpha} ${stride}: ${values}`);
  }
  assert.equal(split([0, 0, 0, 1], 1)[4], 0, '차도가 없으면 칠하지 않는다');
  assert.ok(split([1, 0, 0, .5], 1)[4] > .39);
  assert.equal(split([1, 0, 0, 0], 1)[4], 0);
  const [carriage, , , kerb] = split([.45, .55, 0, 0], 1);
  assert.ok(kerb > .6 && carriage < .5, `${carriage} ${kerb}`);
  assert.equal(split([1, 0, 0, 0], 1)[3], 0);
  assert.equal(split([.45, .55, 0, 0], 8)[3], 0, '한 텍셀이 8화소보다 좁으면 경계석은 없다');
  // 눕은 화소에서 평균이 된 길도 지워지지 않는다(전의 경계 .1~.7 과 같다).
  assert.ok(split([.4, 0, 0, 0], 8)[0] > .4 && split([.4, 0, 0, 0], 0)[0] < .2);
  assert.deepEqual(split([1, 1, 1, 1], 1, 0), [0, 0, 0, 0, 0]);
});
