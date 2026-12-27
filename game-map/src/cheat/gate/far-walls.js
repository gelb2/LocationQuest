// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 60m보다 먼 외벽(world-real/factory/facade-skin.js)은 때, 얼룩, 결 그림을 읽지 않고 그 그림의 평균으로 칠한다. 한 화소가 7~11cm를 넘으면 줄눈과 요철도 뺀다. 2026-12-24의 dfd18de80 과 같은 식이다.
import { ShaderChunk } from 'three';
import { farShare, rewrite } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:far-walls');
const room = 'vec3(.750, .667, .548) * (.20 + .26 * shade) + vec3(.065, .093, .112)';
// 읽는 자리를 먼저 이름으로 바꾸고, 그 이름을 정하는 줄을 나중에 넣는다.
const pairs = [
  ['float bay = max(.5, vSkin.z / 20.);', `float wallFar = ${farShare}, wallFlat = 0.;\n      float bay = max(.5, vSkin.z / 20.);`],
  // 넓은 색 차이와 줄눈을 나누려고 같은 그림을 흐리게 한 번 더 읽던 것.
  ['vec3 broad = textureGrad(finishColor, vec3(finAt, layer), finRight + vec2(.04, 0.), finBelow + vec2(0., .04)).rgb, mean = max(finishMean[int(layer + .5)], vec3(.02));', `vec2 wallAcross = dFdx(wallAt), wallDown = dFdy(wallAt);
      wallFlat = wallFar * smoothstep(.07, .11, max(length(wallAcross), length(wallDown)));
      vec3 broad = fc.rgb, mean = max(finishMean[int(layer + .5)], vec3(.02));
      if (wallFlat < 1.) { broad = mix(textureGrad(finishColor, vec3(finAt, layer), finRight + vec2(.04, 0.), finBelow + vec2(0., .04)).rgb, fc.rgb, wallFlat); }`],
  ['if (interior > 0.) {', `if (interior > 0. && wallFar >= 1.) { wallTexel.rgb = mix(wallTexel.rgb, ${room}, .56 * interior); }\n      else if (interior > 0.) {`],
  ['+ lamp * vec3(.48, .34, .16) + vec3(.06, .09, .11);', `+ lamp * vec3(.48, .34, .16) + vec3(.06, .09, .11);\n        roomLight = mix(roomLight, ${room}, wallFar);`],
  ['      float drip = smoothstep(.40, .74, run.r);\n', ''],
  ['smoothstep(.5, .78, blot.r)', 'spots'], ['smoothstep(.3, .8, blot.r)', 'faded'],
  ['vec2 chipAt = wallAt / 1.9, chipRight = dFdx(chipAt), chipBelow = dFdy(chipAt);', ''],
  ['if (worn * nearWall > 0.) worn = worn * smoothstep(.42, .60, textureGrad(wallDetail, chipAt, chipRight, chipBelow).r) * nearWall; else worn = 0.;', 'worn *= chipped * nearWall;'],
  ['.7 * run.g;', '.7 * splash;'],
  [`vec2 stainAt = wallAt / vec2(31., 23.) + vRim.z * 5., stainRight = dFdx(stainAt), stainBelow = dFdy(stainAt), grainAt = wallAt / .55, grainRight = dFdx(grainAt), grainBelow = dFdy(grainAt);
      vec4 stain = vec4(0.);
      float grain = 0.;
      if (wall > 0.) stain = textureGrad(wallDetail, stainAt, stainRight, stainBelow);
      if (wall * nearWall > 0.) grain = textureGrad(wallDetail, grainAt, grainRight, grainBelow).r;`, ''],
  ['smoothstep(.3, .7, stain.b)', 'tone'],
  // 얼룩 그림을 평균한 값이다: 빗물 자국, 옅은 얼룩, 바랜 얼룩, 밑동, 넓은 때, 결, 닳은 모서리.
  [`vec2 blotAt = wallAt / vec2(13., 9.) + vRim.z * 7., blotRight = dFdx(blotAt), blotBelow = dFdy(blotAt);
      vec4 blot = vec4(0.);
      if (wall > 0.) blot = textureGrad(wallDetail, blotAt, blotRight, blotBelow);
      vec4 run = texture2D(wallDetail, vec2(wallAt.x / 3.3 + vRim.z, wallAt.y / 41.));`, `float drip = .319, spots = .192, faded = .372, splash = .264, tone = .494, grain = .486, chipped = 0.;
      if (wallFar < 1.) {
        vec2 tall = vec2(3.3, 41.), wide = vec2(13., 9.), broadest = vec2(31., 23.);
        vec4 blot = textureGrad(wallDetail, wallAt / wide + vRim.z * 7., wallAcross / wide, wallDown / wide), run = textureGrad(wallDetail, wallAt / tall + vec2(vRim.z, 0.), wallAcross / tall, wallDown / tall);
        drip = mix(smoothstep(.40, .74, run.r), drip, wallFar); splash = mix(run.g, splash, wallFar);
        spots = mix(smoothstep(.5, .78, blot.r), spots, wallFar); faded = mix(smoothstep(.3, .8, blot.r), faded, wallFar);
        tone = mix(smoothstep(.3, .7, textureGrad(wallDetail, wallAt / broadest + vRim.z * 5., wallAcross / broadest, wallDown / broadest).b), tone, wallFar);
        grain = mix(textureGrad(wallDetail, wallAt / .55, wallAcross / .55, wallDown / .55).r, grain, wallFar);
        chipped = smoothstep(.42, .60, textureGrad(wallDetail, wallAt / 1.9, wallAcross / 1.9, wallDown / 1.9).r) * (1. - wallFar);
      }`],
  ['vec3 mapN = vec3((fd.rg', 'if (wallFlat < 1.) {\n        vec3 mapN = vec3((fd.rg'],
  ['smoothstep(.22, .58, roughnessFactor + .2)));', 'smoothstep(.22, .58, roughnessFactor + .2) * (1. - wallFlat)));\n        }'],
];
const takes = ({ userData, isMeshStandardMaterial }) => Boolean(isMeshStandardMaterial && userData.skinned);
export const farWalls = { takes, edit: text => rewrite(text, pairs) };

// 유리에 비친 하늘은 표면의 빛 조각(three.js 의 lights_fragment_maps)이 읽는다. 60m보다 멀면 읽지 않고, 앞에서 이미 읽은 사방의 하늘빛으로 갈음한다.
const pars = '#include <lights_physical_pars_fragment>', maps = '#include <lights_fragment_maps>', read = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
export const farGlass = { takes, edit(text) {
  const light = rewrite(ShaderChunk.lights_fragment_maps, [[read, `farRadiance( geometryViewDir, geometryNormal, material.roughness, iblIrradiance, ${farShare} )`]]);
  return light && rewrite(text, [[maps, light], [pars, `${pars}
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
vec3 farRadiance(const in vec3 eye, const in vec3 normal, const in float rough, const in vec3 around, const in float far) {
  vec3 sky = around * RECIPROCAL_PI;
  if (far < 1.) { sky = mix(getIBLRadiance(eye, normal, rough), sky, far); }
  return sky;
}
#endif`]]);
} };
