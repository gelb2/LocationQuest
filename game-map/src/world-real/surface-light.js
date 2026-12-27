// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
import * as THREE from 'three';
import { touch } from './picture-size.js';

const swap = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`three ${THREE.REVISION}: 표면의 빛 셰이더에서 바꿀 부분을 찾지 못했습니다: ${from}`);
  return text.replace(from, to);
};

/** 세기가 0이거나 닿지 않는 점조명은 표면의 빛을 계산하지 않는다. 더해질 값이 0이라 화면은 같다.
 * 꺼진 점조명은 거리와 감쇠도 셈하지 않는다. 탐색에서는 점조명 다섯이 늘 꺼져 있다(frame-values.js). */
export function skipDarkLamps(text) {
  const loop = text.indexOf('i < NUM_POINT_LIGHTS'), info = text.indexOf('getPointLightInfo(', loop), call = text.indexOf('RE_Direct(', info), end = text.indexOf(';', call) + 1;
  if (loop < 0 || info < 0 || call < 0) throw new Error(`three ${THREE.REVISION}: 점조명 셰이더가 바뀌었습니다`);
  return text.slice(0, info) + 'if ( pointLight.color != vec3( 0.0 ) ) {\n\t\t' + text.slice(info, call) + 'if ( directLight.visible ) ' + text.slice(call, end) + '\n\t\t}' + text.slice(end);
}

// 거친 비금속(벽·땅·잎)은 반짝임이 4% 아래로 넓게 퍼진다. 금속과 매끈한 유리는 그대로 계산한다.
const dull = 'material.roughness > 0.45 && material.metalness < 0.1';
/** 휴대폰과 태블릿: 거친 비금속 면은 해와 불빛의 퍼지는 빛만 계산한다. */
export const plainSun = text => swap(text, 'vec3 specularBRDF = BRDF_GGX(', `if ( ${dull} ) {
		reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - material.specularColor );
		return;
	}
	vec3 specularBRDF = BRDF_GGX(`);
/** 휴대폰과 태블릿: 거친 비금속 면의 하늘 반사는 이미 읽은 하늘빛으로 대신한다. */
export const plainSky = text => swap(text, 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `vec3 iblRadiance;
		#if defined( ENVMAP_TYPE_PMREM ) && defined( RE_IndirectDiffuse )
			if ( ${dull} ) iblRadiance = iblIrradiance * RECIPROCAL_PI;
			else
		#endif
		iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);

const chunks = THREE.ShaderChunk;
chunks.lights_fragment_begin = skipDarkLamps(chunks.lights_fragment_begin);
if (touch) {
  chunks.lights_physical_pars_fragment = plainSun(chunks.lights_physical_pars_fragment);
  chunks.lights_fragment_maps = plainSky(chunks.lights_fragment_maps);
}
