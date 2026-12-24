// 정본: [한 화소보다 가는 것](../../../design/RENDERING-STRATEGY-CANON.md#한-화소보다-가는-것)
import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor } from 'three';
import { patchMaterial } from './lod.js';

/** 그림 세로의 화소 수를 2로 나눈 값의 역수. 그림 크기를 정할 때 함께 적는다. */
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

/** 화면에서 한 화소보다 가늘어지는 것을 한 화소 굵기로 그리고, 넓힌 만큼 뒤의 색에 옅게 섞는다.
 * 표본이 하나인 그림에서 가는 것은 화소 한가운데에 걸린 자리만 찍혀 점선이 된다. 넓이와 짙기의 곱이 같으므로 멀리서 보는 밝기도 같다.
 * 뒤의 것이 먼저 그려져 있어야 하므로 이 재질을 쓰는 메시는 `orderThin` 으로 다른 불투명한 것보다 뒤에 그린다. */
export function keepThin(material, kind) {
  material.userData.thin = true;
  Object.assign(material, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor });
  patchMaterial(material, 'thin-' + kind, shader => {
    shader.uniforms.pixelStep = pixelStep;
    shader.vertexShader = (kind === 'boxes' ? 'attribute vec3 thinCore, thinReach;\n' : 'attribute vec4 across;\n') + pixelAt + shader.vertexShader.replace('#include <begin_vertex>', kind === 'boxes' ? boxes : strips);
    shader.fragmentShader = 'varying float thinCover;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = thinCover;');
  });
  return material;
}
export const orderThin = mesh => { if (mesh.material.userData?.thin) mesh.renderOrder = 1; return mesh; };
