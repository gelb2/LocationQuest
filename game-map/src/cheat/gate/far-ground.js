// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 60m보다 먼 땅(world-real/terrain-shader.js)은 가장 가는 결, 잔디 그림, 표면 요철을 읽지 않고 그 그림의 평균으로 칠한다. 길의 자리와 종류, 땅 사진, 넓은 얼룩은 그대로 읽는다. 2026-12-24의 81081baa4 와 같은 식이다.
import { farShare, rewrite } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:far-ground');
// 가까운 화소만 읽는 자리로 옮기는 줄. 기울기는 갈라지기 전에 잰다.
const pairs = [
  ['vec4 fineGrain = texture2D(terrainDetail, meters / 9.1 + terrainPatch.rb * .13);', `float groundFar = ${farShare};
        vec2 fineAt = meters / 9.1 + terrainPatch.rb * .13, fineAcross = dFdx(fineAt), fineDown = dFdy(fineAt);
        vec4 fineGrain = vec4(.486, .264, .499, .520);
        if (groundFar < 1.) { fineGrain = mix(textureGrad(terrainDetail, fineAt, fineAcross, fineDown), fineGrain, groundFar); }`],
  ['close = 1. - smoothstep(.03, .22, perPixel);', 'close = (1. - smoothstep(.03, .22, perPixel)) * (1. - groundFar);'],
  ['vec3 near = planned(farPlan, streetPlan, farUv, controlUv, farStep, nearStep, fine, 4.5948).rgb;', 'vec3 near = plan;\n        if (groundFar < 1.) { near = mix(planned(farPlan, streetPlan, farUv, controlUv, farStep, nearStep, fine, 4.5948).rgb, plan, groundFar); }'],
  ['float bladeNear = 1. - smoothstep(.006, .05, perPixel);', 'float bladeNear = (1. - smoothstep(.006, .05, perPixel)) * (1. - groundFar);'],
  // 잔디 그림과 5m 덩어리의 평균.
  ['vec3 grassColor = textureGrad(turfColor, turfUv, turfStep.xy, turfStep.zw).rgb;', `vec3 grassColor = vec3(.1563, .1192, .0487);
            float clumps = .469;
            if (groundFar < 1.) {
              grassColor = mix(textureGrad(turfColor, turfUv, turfStep.xy, turfStep.zw).rgb, grassColor, groundFar);
              clumps = mix(smoothstep(.25, .75, textureGrad(terrainDetail, meters / 5.3, across / 5.3, down / 5.3).r), clumps, groundFar);
            }`],
  ['grass *= .80 + .34 * smoothstep(.25, .75, textureGrad(terrainDetail, meters / 5.3, across / 5.3, down / 5.3).r);', 'grass *= .80 + .34 * clumps;'],
  ['if (green > 0.) roughnessFactor = mix(roughnessFactor, textureGrad(turfRoughness, turfUv, turfStep.xy, turfStep.zw).r, green*.78);', `float turfRough = .938;
      if (green > 0. && groundFar < 1.) { turfRough = mix(textureGrad(turfRoughness, turfUv, turfStep.xy, turfStep.zw).r, turfRough, groundFar); }
      if (green > 0.) { roughnessFactor = mix(roughnessFactor, turfRough, green*.78); }`],
];
const normalFrom = /vec3 groundNormal = texture2D\(normalMap, ([^;]+)\)\.xyz \* 2\.-1\.;/, normalTo = /surfaceNormal\.xy \*= (normalScale [^;]+);\s*normal = normalize\(tbn \* surfaceNormal\);/;
/** 먼 땅은 눕혀 칠한다. 요철을 읽는 줄 전체를 가까운 화소로 옮긴다. */
function edit(text) {
  const next = rewrite(text, pairs), from = next?.match(normalFrom), to = next?.match(normalTo);
  if (!from || !to || to.index < from.index) return undefined;
  return next.slice(0, from.index) + `vec2 grainAt = ${from[1]}, grainAcross = dFdx(grainAt), grainDown = dFdy(grainAt);
      if (groundFar < 1.) {
      vec3 groundNormal = textureGrad(normalMap, grainAt, grainAcross, grainDown).xyz * 2.-1.;` + next.slice(from.index + from[0].length, to.index)
    + `surfaceNormal.xy *= ${to[1]} * (1. - groundFar);\n      normal = normalize(tbn * surfaceNormal);\n      }` + next.slice(to.index + to[0].length);
}
export const farGround = { takes: material => /gyeongan-(?:ground|bank)-surface/.test(material.customProgramCacheKey()), edit };
