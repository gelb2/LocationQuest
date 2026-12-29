// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 땅(world-real/terrain-shader.js)과 서울 벽(world-real/factory/facade-skin.js)의 화소 셰이더에서 색, 거칠기, 섞는 비율을 담는 변수만 mediump 로 선언한다. 기본 정밀도는 highp 그대로다.
// 적지 않은 변수는 모두 highp 로 남는다: 자리, 그림 좌표, 깊이, 화면 미분, 그림자, 해시와 난수, 거듭제곱에 드는 벽 마감(fc, broad, mean), 빛을 쌓는 값, 법선, 그리고 문턱이 좁은 식에 드는 평면도 값(layer, yard, plan).
import { ShaderChunk } from 'three';
import { declarations } from './precision.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:precision-colour');
const words = text => new Set(text.trim().split(/\s+/));

/** `low` 는 낮출 변수, `some` 은 있을 때만 낮출 변수, `swaps` 는 먼저 고칠 글 [원래, 고친 것] 이다. 한 줄에 좌표와 색을 함께 적은 선언을 나누고, 좌표를 미는 데도 쓰는 그림 값은 highp 를 따로 둔다. */
export const paints = {
  ground: {
    swaps: () => [
      ['uniform float planTexel, farTexel, rain;', 'uniform float planTexel, farTexel; uniform float rain;'],
      ['uniform sampler2D turfColor, turfNormal, turfRoughness;', 'uniform mediump sampler2D turfColor, turfRoughness; uniform sampler2D turfNormal;'],
      // 땅은 이음매와 자갈을 따로 가르고 다리는 한 값으로 가른다. 이음매가 사라지는 문턱(lines)은 highp로 둔다.
      ['vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float lane, float close, float lines)', 'mediump vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, mediump float lane, mediump float close, float lines)'],
      ['vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float lane, float close)', 'mediump vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, mediump float lane, mediump float close)'],
      ['vec3 paverColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float close)', 'mediump vec3 paverColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, mediump float close)'],
      ['vec4 coverage = texture2D(terrainDetail, meters / 134.);', 'vec4 coverageAt = texture2D(terrainDetail, meters / 134.); vec4 coverage = coverageAt;'],
      ['vec4 terrainPatch = texture2D(terrainDetail, mat2(.83,-.54,.54,.83) * meters / 35. + coverage.rg * .14);', 'vec4 patchAt = texture2D(terrainDetail, mat2(.83,-.54,.54,.83) * meters / 35. + coverageAt.rg * .14); vec4 terrainPatch = patchAt;'],
      ['meters / 9.1 + terrainPatch.rb * .13', 'meters / 9.1 + patchAt.rb * .13'],
      ['meters / 2.5 + coverage.rb * .13', 'meters / 2.5 + coverageAt.rb * .13'],
      ['float perPixel = max(length(across), length(down)), lines = 1. - smoothstep(.03, .22, perPixel), close = lines * (1. - plain);', 'float perPixel = max(length(across), length(down)), lines = 1. - smoothstep(.03, .22, perPixel); float close = lines * (1. - plain);'],
      ['#include <roughnessmap_fragment>', ShaderChunk.roughnessmap_fragment],
    ],
    low: words(`rain season reliefLamps reliefNode reliefOpen reliefFacing lampPool
      lane worn tone relaid seam grain step0 mixed joint
      coverage terrainPatch fineGrain near close way closeDetail green paved stones wet bladeNear mountain
      asphalt albedo contact groundPhoto groundLight soil gravel dampSilt grassColor clumps turfPatch grassTint grass straw tufts blades lit understory shade opening lawn
      poured pavement contactDust sharp carriage kerb walk street snowUp cleared hard pooled damp parkWalk lightLimit surface turfRough
      diffuseColor roughnessFactor`),
    // 젖은 물가의 셰이더에만 있다.
    some: words('shorelinePatch locallyWet'),
  },
  walls: {
    swaps: () => [
      ['uniform sampler2D wallDetail;', 'uniform mediump sampler2D wallDetail;'],
      ['uniform sampler2DArray windowPictures;', 'uniform mediump sampler2DArray windowPictures;'],
      // 전차를 가린 벽을 버리는 셈(world-real/occlusion.js)에도 cover 가 있다. 그것은 그대로 둔다.
      ['float cover = 0.;\n      if (kind < .3)', 'mediump float cover = 0.;\n      if (kind < .3)'],
      ['length(dFdy(wallAt))), nearWall =', 'length(dFdy(wallAt))); float nearWall ='],
    ],
    low: words(`openWindows paperWindow balcony groundWall aptBlank paint aGlass aFrame far
      target wallCol frameCol wallTexel pane wearK dirtK cloth fine interior back floorBand lining shelf lamp roomLight
      nearWall blot run under drip wall grime worn ledge course ledgeOn stain grain calm averaged openSky
      diffuseColor roughnessFactor metalnessFactor`),
  },
};

/** 낮춘 글. 고칠 곳을 하나라도 찾지 못하거나 낮출 것과 남길 것이 한 선언에 섞여 있으면 받은 글을 그대로 준다. */
export function lowerColours(text, { swaps, low, some }) {
  let next = text;
  for (const [from, to] of swaps()) {
    if (next.split(from).length !== 2) return text;
    next = next.replace(from, () => to);
  }
  const found = new Set(), places = [];
  for (const { at, said, names } of declarations(next)) {
    const mine = names.filter(([name]) => low.has(name) || some?.has(name));
    if (!mine.length) continue;
    if (mine.length < names.length) return text;
    for (const [name] of mine) if (low.has(name)) found.add(name);
    if (!said) places.push(at);
  }
  if (found.size < low.size) return text;
  for (const at of places.reverse()) next = next.slice(0, at) + 'mediump ' + next.slice(at);
  return next;
}
