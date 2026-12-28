// 정본: [벽과 지붕의 세 단계](../../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 광주의 세 건물(병원, 터미널, GA타워)이 멀어진 단계. 간판과 지붕의 그림 한 장만 읽고, 금속은 재질에 적은 몫으로 센다. 벽의 요철은 읽지 않는다.
import { Color } from 'three';
import { staged } from '../stage-paint.js';
import { writeFar } from '../wall-far.js';

/** 꼭짓점의 색, 가게 유리의 저녁 불빛, 글자만 남기는 간판까지 가까운 재질과 같다. */
const paint = `#include <map_fragment>
  #include <color_fragment>
  #ifdef USE_ALPHATEST
    if (diffuseColor.a < alphaTest) discard;
  #endif
  metalShare = metalness;
  totalEmissiveRadiance = emissive;`;
const farStreet = shader => writeFar(shader, { declared: 'uniform float metalness;', bump: 1, paint });
/** 재질의 먼 단계를 붙인다. 다른 재질의 먼 셰이더와 섞이지 않게 셰이더의 이름을 따로 준다. */
export function faraway(materials) {
  for (const each of Object.values(materials)) if (!each.userData.far) staged(Object.assign(each, { customProgramCacheKey: () => 'street-building' }), 'landmark', farStreet);
  return materials;
}

/** 콘크리트의 빗물 자국, 창보다 넓은 얼룩, 잔 알갱이가 색에 곱하는 몫의 평균(`all`)과, 얼룩을 뺀 나머지의 평균(`rest`). street-buildings-far.test.js 가 그림과 대조한다. */
export const weatherMean = { all: .921, rest: .975 };
const farWeathered = (detail, color) => (shader, stage) => writeFar(shader, {
  declared: `uniform float metalness; uniform vec3 farPaint; ${stage === 1 ? 'uniform sampler2D wallDetail;' : ''}`, bump: 1,
  paint: `${paint}
  diffuseColor.rgb = mix(farPaint, diffuseColor.rgb, .25) * ${stage === 1 ? `mix(.86, 1.05, smoothstep(.30, .75, texture2D(wallDetail, vMapUv * 5. / vec2(17., 11.)).b)) * ${weatherMean.rest}` : weatherMean.all};`,
  uniforms: { farPaint: { value: new Color(color) }, ...stage === 1 && { wallDetail: { value: detail } } },
});
/** 때 묻은 콘크리트의 먼 단계. LOD 는 콘크리트와 넓은 얼룩의 그림 두 장을, 임포스터는 콘크리트 한 장을 읽는다. */
export function farawayWeathered(material, detail, color) {
  material.userData.far = true;
  return staged(material, 'landmark', farWeathered(detail, color));
}
