import * as T from 'three';
export * from '../render/three.js';

// 점광의 세기와 거리 감쇠는 원본(r128)의 식을 쓴다. 지도에는 점광이 없어 전투의 포구 화염과 관측창 불빛만 이 식을 쓴다. 지도의 셰이더를 엮기 전에 실행된다.
{
  const text = T.ShaderChunk.lights_pars_begin, from = text.indexOf('float getDistanceAttenuation('), to = text.indexOf('float getSpotAttenuation('), color = 'light.color = pointLight.color;';
  if (from < 0 || to < from || !text.includes(color)) throw new Error(`three ${T.REVISION}: 점광 셰이더에서 바꿀 부분을 찾지 못했습니다`);
  T.ShaderChunk.lights_pars_begin = (text.slice(0, from) + `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( 1.0 - lightDistance / cutoffDistance ), decayExponent );
	return 1.0;
}
` + text.slice(to)).replace(color, 'light.color = pointLight.color * PI;');
}
