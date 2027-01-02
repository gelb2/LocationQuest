// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도) · [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 지면 셰이더가 평면도를 길의 경계로 자르는 줄과 먼 땅이 길 그림을 나누는 줄을 게임의 글 그대로 돌린다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { farBankColour, farRoadColours, layRoads, paintRoads, splitRoads } from '../../game-map/src/world-real/far-ground-roads.js';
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
  const out = { out1: [0, 0, 0], out2: 0, out3: 0, out4: 0 }, number = value => value.toFixed(6);
  compile(`varying vec3 out1; varying float out2; varying float out3; varying float out4; void main() {
    float farStride = ${number(stride)}, farBare = ${number(bare)};
    vec4 road = vec4(${road.map(number)});
    ${splitRoads}
    out1 = farWay; out2 = farKerbing; out3 = farPainting; out4 = farLot;
  }`).run(strict)(out);
  return [...out.out1, out.out2, out.out3, out.out4];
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
  assert.deepEqual(split([1, 1, 1, 1], 1, 0), [0, 0, 0, 0, 0, 0]);
});

/** 먼 땅의 색 `ground`, 그림의 물 몫 `wet` 인 화소에 길 그림 `road` 를 읽었을 때의 [색, 물 몫]. 사본이 없는 칸의 값은 -1 이다. */
function painted(road, { ground = [.30, .29, .27], wet = 0, seen = 1 } = {}) {
  const survey = paintRoads.slice(paintRoads.indexOf('if (road.a >= 0.)'), paintRoads.indexOf(splitRoads));
  const out = { out1: [0, 0, 0], out2: 0 }, number = value => value.toFixed(6);
  compile(`varying vec3 out1; varying float out2; void main() {
    vec4 diffuseColor = vec4(${ground.map(number)}, 1.), road = vec4(${road.map(number)});
    float farWet = ${number(wet)}, farSeen = ${number(seen)}, farStride = 1.;
    ${survey}
    ${splitRoads}
    ${layRoads}
    out1 = diffuseColor.rgb; out2 = farWet;
  }`).run(strict)(out);
  return [out.out1, out.out2];
}
const close = (got, want, why) => got.forEach((value, i) => assert.ok(Math.abs(value - want[i]) < 1e-3, `${why}: ${got} ≠ ${want}`));
/** 먼 땅 그림의 둔치·공원 녹색. */
const green = [.159, .254, .065];

test('녹지 색의 물가에서도 주차장과 길은 남고, 보행로는 흙빛이다', () => {
  close(painted([1, 0, 1, 0], { ground: green })[0], farRoadColours.lot, '녹지 위 주차장');
  close(painted([1, 0, 1, 0])[0], farRoadColours.lot, '회색 땅 위 주차장');
  close(painted([1, 0, 0, 0], { ground: green })[0], farRoadColours.carriage, '녹지 위 차도');
  close(painted([0, 1, 0, 0], { ground: green })[0], farRoadColours.trail, '녹지 위 보행로');
  close(painted([0, 1, 0, 0])[0], farRoadColours.walk, '시가지 보도');
  close(painted([0, 0, 0, 0], { ground: green })[0], green, '도형이 없는 녹지는 그대로');
  // 그림의 흐린 물이 번진 물가의 주차장도 측량상 마른 땅이면 남는다.
  const [colour, wet] = painted([1, 0, 1, 0], { wet: .8 });
  assert.equal(wet, 0);
  close(colour, farRoadColours.lot, '흐린 물 속 주차장');
});

test('물은 측량 외곽선을 따르고, 사본이 없는 칸은 그림 그대로다', () => {
  for (const wet of [0, .5, 1]) assert.equal(painted([0, 0, 0, 1], { ground: green, wet })[1], 1, '샛강의 수면은 녹지 색 화소에서도 물');
  assert.equal(painted([0, 0, 0, 0], { wet: 1 })[1], 0, '그림만 물인 땅은 마른다');
  close(painted([0, 0, 0, 0], { wet: 1 })[0], farBankColour, '마른 자리는 물가의 풀색');
  const [colour, wet] = painted([-1, -1, -1, -1], { wet: .6 });
  assert.equal(wet, .6);
  close(colour, [.30, .29, .27], '사본이 없는 칸');
  assert.equal(painted([0, 0, 0, 1], { wet: .2, seen: 0 })[1], .2, '멀어지면 그림으로');
});

test('물과 길, 물과 보도, 주차장과 풀의 가장자리는 어느 몫에서도 유한하고, 물가에 흰 칠이 서지 않는다', () => {
  for (let i = 0; i <= 20; i++) {
    const part = i / 20;
    for (const road of [[part, 0, 0, 1 - part], [0, part, 0, 1 - part], [part, 0, part, 0]]) {
      const [colour, wet] = painted(road, { ground: green });
      assert.ok([...colour, wet].every(value => Number.isFinite(value) && value >= 0 && value <= 1), `${road}: ${colour} ${wet}`);
    }
    assert.equal(split([part, 0, 0, 1 - part], 1)[4] > .2 && part < .6, false, `물가의 칠 ${part}`);
  }
});

test('조각이 선 자리는 한강의 그림을 읽지 않고 남고, 조각이 없는 한강만 버린다', async () => {
  const { makeFarGround, readBoxes } = await import('../../game-map/src/world-real/far-ground.js');
  const meta = { west: 0, north: 0, span: 15000, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
  const far = makeFarGround(meta, new Float32Array(40000), {}, readBoxes(new Uint8Array(9), 1), [0, 0], { han: { uniforms: {} } });
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n}' };
  far.mesh.getObjectByName('Far ground').material.onBeforeCompile(shader);
  far.dispose();
  const line = shader.fragmentShader.match(/bool farStands = [^;]*;\s*if \(!farStands && hanDepth[^;]*;/)[0];
  const thrown = (ringed, built, depth) => { try { compile(`bool farBuilt(vec2 at) { return ${built}; }
    vec2 hanUv(vec2 at) { return at; } float hanDepth(vec2 uv) { return ${depth.toFixed(2)}; }
    void main() { bool farRinged = ${ringed}; float farAway = 100., farInner = 520.; vec2 farWorld = vec2(0.); ${line} }`).run(strict)({}); } catch (error) { if (typeof error === 'symbol') return true; throw error; } return false; };
  assert.equal(thrown(true, true, 1), false, '지은 조각의 자리');
  assert.equal(thrown(true, false, 1), true, '짓지 않은 한강');
  assert.equal(thrown(false, true, 1), true, '원이 없는 한강');
  assert.equal(thrown(true, false, 0), false, '샛강처럼 한강 그림에 없는 자리');
});
