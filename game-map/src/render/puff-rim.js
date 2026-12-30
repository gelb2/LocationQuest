// 정본: [먼지가 칠하는 넓이](../../../design/RENDERING-STRATEGY-CANON.md#먼지가-칠하는-넓이)
// 구름 그림은 가운데만 차 있고 셰이더는 나머지 화소를 읽은 뒤 버린다. 칸마다 그림이 실제로 닿는 여덟 방향의 거리를 재어 그 여덟모만 그린다.
// 옅어지며 가장자리부터 뜯기는 덩이는 문턱이 오르는 만큼 여덟모도 줄인다. 빠지는 것은 버려지던 화소뿐이라 그림은 같다.
import * as T from 'three';
import { atlas } from './billows.js';

/** 여덟모를 재어 둔 불투명도의 문턱. 셰이더는 자기 문턱보다 낮은 칸을 고른다. */
export const steps = [.04, .14, .28, .44];
/** 그림을 줄여 읽는 단계의 수. 그보다 더 줄여 읽으면 칸 전체를 그린다. */
export const levels = 7;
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

/** 줄여 읽는 단계·문턱·칸마다 여덟 방향의 거리(칸의 폭이 1). */
export function rims(pixels) {
  const { across, down } = atlas, cells = across * down, far = new Float32Array(levels * steps.length * cells * sides).fill(1);
  const side = Math.floor(Math.sqrt(pixels.length / 4 / cells));
  if (side < 2 ** levels) return { far, side: Math.max(1, side) };
  let level = { alpha: Float32Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + 3] / 255), wide: side * across, tall: side * down };
  const reach = new Float64Array(steps.length * sides), first = new Float64Array(steps.length), last = new Float64Array(steps.length);
  for (let l = 0; l < levels; l++) {
    // 두 점 사이를 곧게 잇는 읽기라 보이는 자리는 늘 보이는 텍셀의 한가운데와 이어진다. 한가운데를 지나는 격자로 재고 격자 한 칸을 더한다.
    const texels = side / 2 ** l, fine = texels < 32 ? 4 : 1, count = Math.ceil(texels) * fine, step = 1 / texels / fine, from = fine === 1 ? step / 2 : 0;
    for (let c = 0; c < cells; c++) {
      const column = c % across, line = Math.floor(c / across);
      reach.fill(-2);
      for (let j = 0; j <= count; j++) {
        const v = from + j * step;
        if (v > 1) break;
        first.fill(2); last.fill(-1);
        for (let i = 0; i <= count; i++) {
          const u = from + i * step;
          if (u > 1) break;
          const value = fine === 1 ? level.alpha[(line * texels + j) * level.wide + column * texels + i] : sample(level, (column + u) / across, (line + v) / down);
          for (let s = 0; s < steps.length && value >= steps[s]; s++) { if (first[s] > 1) first[s] = u; last[s] = u; }
        }
        // 한 줄에서는 양 끝의 점만 바깥 거리를 정한다.
        for (let s = 0; s < steps.length && last[s] >= 0; s++) for (let k = 0; k < sides; k++) {
          const way = ways[k], u = way[0] > 0 ? last[s] : first[s], out = (u - .5) * way[0] + (v - .5) * way[1] + step * (k & 1 ? 2 * half : 1);
          if (out > reach[s * sides + k]) reach[s * sides + k] = out;
        }
      }
      // 문턱을 넘는 자리가 없는 칸은 한 점으로 모은다.
      for (let s = 0; s < steps.length; s++) for (let k = 0; k < sides; k++) far[((l * steps.length + s) * cells + c) * sides + k] = reach[s * sides] > -2 ? reach[s * sides + k] : 0;
    }
    level = halved(level);
  }
  return { far, side };
}

/** 여덟모 판. `position` 은 모서리마다 두 점이 겹친 네모라, 같은 버퍼로 그리는 불티와 파편은 네모 그대로다. */
export function rimShape(geometry) {
  const square = [[.5, .5], [.5, .5], [-.5, .5], [-.5, .5], [-.5, -.5], [-.5, -.5], [.5, -.5], [.5, -.5]];
  geometry.setAttribute('position', new T.Float32BufferAttribute(square.flatMap(([x, y]) => [x, y, 0]), 3));
  geometry.setAttribute('corner', new T.Float32BufferAttribute(square.map((_, i) => i), 1));
  geometry.setIndex([0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 0, 0, 2, 4, 0, 4, 6]);
  return geometry;
}

/** 여덟모의 꼭짓점(-.5~.5). 가로가 칸과 꼭짓점, 세로가 단계와 문턱이다. 두 단계를 섞어 읽으므로 두 단계 가운데 먼 쪽을 쓴다. 가장 아래 단계는 칸 전체다.
 * 정점은 이 표를 한 번만 읽는다. */
export function corners(far) {
  const cells = atlas.across * atlas.down, wide = cells * sides, table = new Float32Array(levels * steps.length * wide * 2);
  for (let l = 0; l < levels; l++) for (let s = 0; s < steps.length; s++) for (let c = 0; c < cells; c++) {
    const low = ((l * steps.length + s) * cells + c) * sides, high = low + steps.length * wide, reach = k => l < levels - 1 ? Math.max(far[low + k], far[high + k]) : 1;
    for (let k = 0; k < sides; k++) {
      // 짝수 변은 가로와 세로, 홀수 변은 모서리를 깎는 변이다. 칸 밖으로는 나가지 않는다.
      const even = k % 2 === 0, a = even ? k : (k + 1) % sides, flat = Math.min(.5, reach(a)), beside = Math.min(.5, reach(even ? (k + 2) % sides : k - 1));
      const [x, y] = ways[a], off = (Math.min(2 * half * reach(even ? k + 1 : k), flat + beside) - flat) * (even ? 1 : -1), at = ((l * steps.length + s) * wide + c * sides + k) * 2;
      table[at] = x * flat - y * off; table[at + 1] = y * flat + x * off;
    }
  }
  return table;
}

/** 셰이더가 읽는 값. `tall` 은 지금 그리는 그림의 세로 화소이고 `seeRim` 이 그릴 때마다 적는다. */
export function rimValues(pixels) {
  const { far, side } = rims(pixels), table = new T.DataTexture(corners(far), atlas.across * atlas.down * sides, levels * steps.length, T.RGFormat, T.FloatType);
  table.needsUpdate = true;
  return { rim: { value: table }, cellSide: { value: side }, tall: { value: 1 } };
}
/** 전투를 다시 열면 유니폼이 바뀌므로 `tall` 은 그때그때 읽는 함수로 받는다. */
export function seeRim(mesh, tall) {
  mesh.onBeforeRender = renderer => { tall().value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return mesh;
}

/** `puffRim(칸, 문턱, 판의 크기 m, 카메라까지 m, 그림을 흐리게 읽는 단계)` 는 -.5~.5 의 꼭짓점이다. */
export const rimGlsl = `uniform highp sampler2D rim; uniform float cellSide, tall; attribute float corner;
  vec2 puffRim(float cell, float least, float size, float away, float blur) {
    int row = least >= ${steps[3]} ? 3 : least >= ${steps[2]} ? 2 : least >= ${steps[1]} ? 1 : 0;
    float level = max(0., log2(cellSide / max(size * projectionMatrix[1][1] * .5 * tall / max(away, .01), .01)) + blur + .1);
    return texelFetch(rim, ivec2(int(cell) * ${sides} + int(corner + .5), int(min(level, ${(levels - 1).toFixed(1)})) * ${steps.length} + row), 0).xy;
  }`;
