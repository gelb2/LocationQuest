// 정본: [한 화소보다 가는 것](../../../design/RENDERING-STRATEGY-CANON.md#한-화소보다-가는-것)
import { AddEquation, CustomBlending, DataUtils, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor } from 'three';
import { patchMaterial } from './lod.js';

/** 그림 세로의 화소 수를 2로 나눈 값의 역수. 그림 크기를 정할 때와 한 장의 시작에 적는다(film.js, part-spans.js). */
export const pixelStep = { value: 0 };
export const measurePixels = height => { pixelStep.value = 2 / Math.max(1, height); };

// 꼭짓점이 놓인 거리에서 한 화소가 덮는 길이(m).
const pixelAt = 'uniform float pixelStep;\nvarying float thinCover;\nfloat pixelAt(vec4 at) { return pixelStep / projectionMatrix[1][1] * (isOrthographic ? 1. : max(.01, -at.z)); }\nvec3 rayTo(vec4 at) { return isOrthographic ? vec3(0., 0., -1.) : normalize(at.xyz); }\n';

// 상자마다 긴 쪽을 뺀 두 쪽이 화면에서 차지하는 폭을 재어, 한 화소에 못 미치면 한 화소가 되게 넓힌다. 긴 쪽도 한 화소보다 짧으면 같게 한다.
const boxes = `#include <begin_vertex>
  mat4 thinPlace = modelViewMatrix;
  #ifdef USE_INSTANCING
    thinPlace = modelViewMatrix * instanceMatrix;
  #endif
  vec4 thinAt = thinPlace * vec4(transformed, 1.);
  vec3 thinUnit = max(vec3(length(thinPlace[0].xyz), length(thinPlace[1].xyz), length(thinPlace[2].xyz)), 1e-6);
  mat3 thinAxes = mat3(thinPlace[0].xyz / thinUnit.x, thinPlace[1].xyz / thinUnit.y, thinPlace[2].xyz / thinUnit.z);
  vec3 thinHalf = thinReach * thinUnit, thinRay = rayTo(thinAt);
  vec3 thinLong = thinHalf.x >= thinHalf.y && thinHalf.x >= thinHalf.z ? vec3(1., 0., 0.) : thinHalf.y >= thinHalf.z ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
  vec3 thinSide = cross(thinAxes * thinLong, thinRay);
  float thinTurn = length(thinSide), thinPixel = pixelAt(thinAt);
  thinSide /= max(thinTurn, 1e-4);
  float thinWide = 2. * dot(thinHalf, abs(thinSide * thinAxes)), thinTall = 2. * dot(thinHalf, thinLong) * thinTurn;
  vec2 thinGrow = clamp(thinPixel / max(vec2(thinWide, thinTall), 1e-5), 1., 16.);
  if (thinTurn < .05) thinGrow.y = 1.;
  transformed += (transformed - thinCore) * (mix(vec3(thinGrow.x), vec3(thinGrow.y), thinLong) - 1.);
  thinCover = 1. / (thinGrow.x * thinGrow.y);`;

// 바닥에 칠한 줄. across 의 앞 셋은 줄 가운데에서 이 꼭짓점 쪽, 마지막은 줄의 폭(m)이다. 폭을 적지 않은 칠은 그대로 둔다.
const strips = `#include <begin_vertex>
  thinCover = 1.;
  if (across.x != 0. || across.z != 0.) {
    vec4 thinAt = modelViewMatrix * vec4(transformed, 1.);
    vec3 thinWay = normalize(across.xyz), thinSide = mat3(modelViewMatrix) * thinWay;
    vec3 thinTurn = cross(mat3(modelViewMatrix) * vec3(-thinWay.z, 0., thinWay.x), rayTo(thinAt));
    float thinWide = across.w * abs(dot(thinSide, thinTurn)) / max(length(thinTurn), 1e-4);
    float thinGrow = clamp(pixelAt(thinAt) / max(thinWide, 1e-5), 1., 16.);
    transformed += thinWay * across.w * .5 * (thinGrow - 1.);
    thinCover = 1. / thinGrow;
  }`;

// 난간 위의 갓돌과 기운 지붕의 처마 테두리. 넓힐 쪽을 꼭짓점 색의 네 번째 바이트에 담는다: 255 는 넓히지 않고, 나머지는 바깥쪽 방향(한 바퀴의 63분의 1)의 네 배에 처마면 2, 위 꼭짓점이면 1을 더한 수다.
const turns = 63, sizes = { coping: [.3, .06], eave: [.48, .18] }, vec2 = ([width, height]) => `vec2(${width}, ${height})`;
const ledges = `#include <begin_vertex>
  thinCover = 1.;
  #ifdef USE_COLOR_ALPHA
    float thinCode = floor(color.a * 255. + .5);
    if (thinCode < 254.) {
      float thinAngle = floor(thinCode * .25) * ${2 * Math.PI / turns}, thinKind = mod(thinCode, 4.);
      vec2 thinSize = thinKind > 1.5 ? ${vec2(sizes.eave)} : ${vec2(sizes.coping)};
      vec3 thinWay = vec3(cos(thinAngle), 0., sin(thinAngle)), thinRise = vec3(0., mod(thinKind, 2.) * 2. - 1., 0.);
      vec4 thinAt = modelViewMatrix * vec4(transformed, 1.);
      vec3 thinTurn = cross(mat3(modelViewMatrix) * vec3(-thinWay.z, 0., thinWay.x), rayTo(thinAt));
      vec2 thinSeen = abs(vec2(dot(mat3(modelViewMatrix) * thinWay, thinTurn), dot(mat3(modelViewMatrix) * thinRise, thinTurn))) / max(length(thinTurn), 1e-4);
      float thinGrow = clamp(pixelAt(thinAt) / max(dot(thinSeen, thinSize), 1e-5), 1., 16.);
      transformed += (thinWay * thinSize.x + thinRise * thinSize.y) * .5 * (thinGrow - 1.);
      thinCover = 1. / thinGrow;
    }
  #endif`;

/** `batch` 에 방금 더한 테두리(`first` 번째 꼭짓점부터)에 넓힐 쪽을 적는다. `kind` 는 갓돌(`coping`)이나 처마(`eave`), `out` 은 벽의 바깥쪽 방향, `at` 은 단면의 가운데를 지나는 한 점이다. */
export function markLedge(batch, first, kind, [ox, oz], [x, y, z]) {
  const places = batch.positions.array, colors = batch.colors, full = colors.Type === Uint8Array ? 1 : 0;
  const code = (sign, up) => { const turn = Math.atan2(oz * sign, ox * sign) / (2 * Math.PI); return Math.round((turn - Math.floor(turn)) * turns) % turns * 4 + (kind === 'eave' ? 2 : 0) + up; };
  const codes = [code(-1, 0), code(-1, 1), code(1, 0), code(1, 1)].map(value => full ? value : DataUtils.toHalfFloat(value / 255));
  for (let v = first; v < batch.positions.length / 3; v++) {
    const outside = (places[v * 3] - x) * ox + (places[v * 3 + 2] - z) * oz > 0;
    colors.array[v * 4 + 3] = codes[(outside ? 2 : 0) + (places[v * 3 + 1] > y ? 1 : 0)];
  }
}

/** 화면에서 한 화소보다 가늘어지는 것을 한 화소 굵기로 그리고, 넓힌 만큼 뒤의 색에 옅게 섞는다.
 * 표본이 하나인 그림에서 가는 것은 화소 한가운데에 걸린 자리만 찍혀 점선이 된다. 넓이와 짙기의 곱이 같으므로 멀리서 보는 밝기도 같다.
 * 뒤의 것이 먼저 그려져 있어야 하므로 이 재질을 쓰는 메시는 `orderThin` 으로 다른 불투명한 것보다 뒤에 그린다. */
export function keepThin(material, kind) {
  material.userData.thin = true;
  Object.assign(material, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor });
  patchMaterial(material, 'thin-' + kind, shader => {
    shader.uniforms.pixelStep = pixelStep;
    shader.vertexShader = { boxes: 'attribute vec3 thinCore, thinReach;\n', strips: 'attribute vec4 across;\n', ledges: '' }[kind] + pixelAt + shader.vertexShader.replace('#include <begin_vertex>', { boxes, strips, ledges }[kind]);
    shader.fragmentShader = 'varying float thinCover;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = thinCover;');
  });
  return material;
}
export const orderThin = mesh => { if (mesh.material.userData?.thin) mesh.renderOrder = 1; return mesh; };
