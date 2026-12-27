// 정본: [먼지가 칠하는 넓이](../../../design/RENDERING-STRATEGY-CANON.md#먼지가-칠하는-넓이)
// 구름 그림은 가운데만 차 있고 셰이더는 나머지 화소를 읽은 뒤 버린다. 칸마다 그림이 실제로 닿는 여덟 방향의 거리를 재어 그 여덟모만 그린다.
// 옅어지며 가장자리부터 뜯기는 덩이는 문턱이 오르는 만큼 여덟모도 줄인다. 빠지는 것은 버려지던 화소뿐이라 그림은 같다.
import * as T from 'three';
import { atlas } from './billows.js';

/** 여덟모를 재어 둔 불투명도의 문턱. 셰이더는 자기 문턱보다 낮은 칸을 고른다. */
export const steps = [.04, .14, .28, .44];
/** 그림을 줄여 읽는 단계의 수. 그보다 더 줄여 읽으면 칸 전체를 그린다. */
export const levels = 6;
const sides = 8, half = Math.SQRT1_2;
const ways = Array.from({ length: sides }, (_, k) => [[1, 0], [half, half], [0, 1], [-half, half], [-1, 0], [-half, -half], [0, -1], [half, -half]][k]);

/** 한 단계 줄인 불투명도. WebGL 의 generateMipmap 과 같이 네 칸을 평균한다. */
function halved({ alpha, wide, tall }) {
  const w = Math.max(1, wide >> 1), h = Math.max(1, tall >> 1), next = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) next[y * w + x] = (alpha[2 * y * wide + 2 * x] + alpha[2 * y * wide + 2 * x + 1] + alpha[(2 * y + 1) * wide + 2 * x] + alpha[(2 * y + 1) * wide + 2 * x + 1]) / 4;
  return { alpha: next, wide: w, tall: h };
}
/** 텍스처 좌표(0~1)를 그 단계에서 읽은 불투명도. */
function sample({ alpha, wide, tall }, u, v) {
  const x = u * wide - .5, y = v * tall - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const at = (p, q) => alpha[Math.max(0, Math.min(tall - 1, q)) * wide + Math.max(0, Math.min(wide - 1, p))];
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

/** 칸과 문턱마다 여덟 방향의 거리(칸의 폭이 1), 그리고 줄여 읽는 단계마다 더 번지는 거리. */
export function rims(pixels) {
  const { across, down } = atlas, cells = across * down, far = new Float32Array(steps.length * cells * sides).fill(-1), spill = new Float32Array(levels + 2).fill(1);
  const side = Math.floor(Math.sqrt(pixels.length / 4 / cells));
  if (side < 2 ** levels) return { far: far.fill(1), spill, side: Math.max(1, side) };
  let level = { alpha: Float32Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + 3] / 255), wide: side * across, tall: side * down };
  const reach = new Float64Array(steps.length * sides);
  for (let l = 0; l < levels; l++) {
    const texels = side / 2 ** l, fine = texels < 32 ? 4 : 1, count = Math.ceil(texels) * fine, step = 1 / texels / fine;
    let more = 0;
    for (let c = 0; c < cells; c++) {
      reach.fill(-1);
      // 두 점 사이를 곧게 잇는 읽기라 보이는 자리는 늘 보이는 텍셀의 한가운데와 이어진다. 한가운데를 지나는 격자로 재고 격자 한 칸을 더한다.
      for (let j = 0; j <= count; j++) for (let i = 0; i <= count; i++) {
        const u = fine === 1 ? (i + .5) * step : i * step, v = fine === 1 ? (j + .5) * step : j * step;
        if (u > 1 || v > 1) continue;
        const value = sample(level, (c % across + u) / across, (Math.floor(c / across) + v) / down);
        for (let s = 0; s < steps.length && value >= steps[s]; s++) for (let k = 0; k < sides; k++) { const out = (u - .5) * ways[k][0] + (v - .5) * ways[k][1] + step * (k & 1 ? 2 * half : 1); if (out > reach[s * sides + k]) reach[s * sides + k] = out; }
      }
      for (let s = 0; s < steps.length; s++) for (let k = 0; k < sides; k++) { const at = (s * cells + c) * sides + k; if (!l) far[at] = reach[s * sides + k]; else more = Math.max(more, reach[s * sides + k] - far[at]); }
    }
    spill[l] = l ? Math.max(more, spill[l - 1]) : 0;
    level = halved(level);
  }
  return { far, spill, side };
}

/** 여덟모 판. `position` 은 모서리마다 두 점이 겹친 네모라, 같은 버퍼로 그리는 불티와 파편은 네모 그대로다. */
export function rimShape(geometry) {
  const square = [[.5, .5], [.5, .5], [-.5, .5], [-.5, .5], [-.5, -.5], [-.5, -.5], [.5, -.5], [.5, -.5]];
  geometry.setAttribute('position', new T.Float32BufferAttribute(square.flatMap(([x, y]) => [x, y, 0]), 3));
  geometry.setAttribute('corner', new T.Float32BufferAttribute(square.map((_, i) => i), 1));
  geometry.setIndex([0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 0, 0, 2, 4, 0, 4, 6]);
  return geometry;
}

/** 셰이더가 읽는 값. `tall` 은 지금 그리는 그림의 세로 화소이고 `seeRim` 이 그릴 때마다 적는다. */
export function rimValues(pixels) {
  const { far, spill, side } = rims(pixels), rows = [];
  for (let i = 0; i < far.length; i += 4) rows.push(new T.Vector4(far[i], far[i + 1], far[i + 2], far[i + 3]));
  return { rim: { value: rows }, spill: { value: Array.from(spill) }, cellSide: { value: side }, tall: { value: 1 } };
}
/** 전투를 다시 열면 유니폼이 바뀌므로 `tall` 은 그때그때 읽는 함수로 받는다. */
export function seeRim(mesh, tall) {
  mesh.onBeforeRender = renderer => { tall().value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return mesh;
}

/** `puffRim(칸, 문턱, 판의 크기 m, 카메라까지 m, 그림을 흐리게 읽는 단계)` 는 -.5~.5 의 꼭짓점이다. */
export const rimGlsl = `uniform vec4 rim[${steps.length * atlas.across * atlas.down * sides / 4}]; uniform float spill[${levels + 2}]; uniform float cellSide, tall; attribute float corner;
  float rimFar(int from, int k) { vec4 four = rim[from + k / 4]; int i = k - k / 4 * 4; return i == 0 ? four.x : i == 1 ? four.y : i == 2 ? four.z : four.w; }
  vec2 puffRim(float cell, float least, float size, float away, float blur) {
    int row = least >= ${steps[3]} ? 3 : least >= ${steps[2]} ? 2 : least >= ${steps[1]} ? 1 : 0, from = (row * ${atlas.across * atlas.down} + int(cell)) * ${sides / 4}, k = int(corner + .5);
    float level = clamp(log2(cellSide / max(size * projectionMatrix[1][1] * .5 * tall / max(away, .01), .01)) + blur + .1, 0., ${(levels - .001).toFixed(3)}), more = spill[int(level) + 1];
    // 짝수 변은 가로와 세로, 홀수 변은 모서리를 깎는 변이다. 칸 밖으로는 나가지 않는다.
    bool even = k - k / 2 * 2 == 0;
    int a = even ? k : k + 1 - (k + 1) / ${sides} * ${sides}, d = even ? k + 1 : k, other = even ? k + 2 - (k + 2) / ${sides} * ${sides} : k - 1;
    float flat1 = min(.5, rimFar(from, a) + more), flat2 = min(.5, rimFar(from, other) + more), slant = min(1.4142136 * (rimFar(from, d) + more), flat1 + flat2);
    vec2 way = a == 0 ? vec2(1., 0.) : a == 2 ? vec2(0., 1.) : a == 4 ? vec2(-1., 0.) : vec2(0., -1.), along = vec2(-way.y, way.x) * (even ? 1. : -1.);
    return way * flat1 + along * (slant - flat1);
  }`;
