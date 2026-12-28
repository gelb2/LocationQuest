// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 길의 줄과 글자, 경계석, 공사장과 굴의 흙처럼 땅에 누운 단순한 재질의 LOD. 조건표의 땅 LOD 거리부터 화소마다 그림자를 한 번만 읽고, 요철 그림과 반사 그림, 반사 표를 읽지 않는다.
// 가까운 땅(terrain-shader.js)과 같은 두 거리 사이에서 서서히 옮겨 가므로 메시를 나누지 않고 그리는 명령도 늘지 않는다.
import { ShaderChunk, Vector2 } from 'three';
import { plainFrom } from './ground-surface.js';
import { patchMaterial } from './lod.js';

/** 이 몫의 거리부터 화소마다 서서히 옮겨 가 `plainFrom` 에서는 먼 땅의 칠과 색이 같다. */
const plainNear = .8;
/** 옮겨 가는 두 끝의 거리를 제곱한 값. 땅에 누운 것은 모두 이 값 하나를 읽는다. */
export const plainEnds = { value: new Vector2((plainNear * plainFrom) ** 2, plainFrom ** 2) };

const eye = 'varying vec3 vViewPosition;';
// 반사 표를 대신하는 식은 three.js 의 옛 DFGApprox 다. 거친 비금속에서 표와 값이 거의 같다.
const share = `${eye}
uniform vec2 plainEnds;
// 1이면 먼 땅이다. 위에서 곧게 내려다보는 지도는 늘 가까운 땅이다.
float plainShare() { return isOrthographic ? 0. : smoothstep(plainEnds.x, plainEnds.y, dot(vViewPosition, vViewPosition)); }
vec2 plainTable(float rough, float facing) {
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  return vec2(-1.04, 1.04) * (min(r.x * r.x, exp2(-9.28 * facing)) * r.x + r.y) + r.zw;
}`;
const table = 'material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;';
const glint = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
const bumps = 'texture2D( normalMap, vNormalMapUv )';

/** 네 번 읽는 그림자(shadow-filter.js)를 먼 땅에서 한 번으로 줄인다. */
const shadowOnce = text => text.replace(/shadow = lowWeight\.x[\s\S]*?SHADOW_TAP\( high \);/, whole => `float plain = plainShare();
        if (plain < 1.) { ${whole} }
        if (plain > 0.) shadow = mix(shadow, SHADOW_TAP( shadowCoord.xy ), plain);`);
const tableOnce = text => text.replace(table, `float plainLight = plainShare();
	material.dfg = plainTable(material.roughness, dotNVms);
	if (plainLight < 1.) material.dfg = mix(texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg, material.dfg, plainLight);`);
/** 휴대폰과 태블릿은 거친 면의 반사를 이미 하늘빛으로 대신한다(surface-light.js). 그 글에는 바꿀 줄이 없다. */
const skyOnce = text => text.replace(glint, `vec3 iblRadiance = vec3(0.);
	#if defined( ENVMAP_TYPE_PMREM ) && defined( RE_IndirectDiffuse )
		float plainSky = plainShare();
		if (plainSky > 0.) iblRadiance = iblIrradiance * RECIPROCAL_PI;
		if (plainSky < 1.) iblRadiance = mix(getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ), iblRadiance, plainSky);
	#else
		iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif`);
/** 요철은 기울기를 갈라지기 전에 재어 두고 가까운 화소만 읽는다. */
const bumpOnce = text => `#ifdef USE_NORMALMAP_TANGENTSPACE
	vec2 plainAcross = dFdx(vNormalMapUv), plainDown = dFdy(vNormalMapUv);
	vec3 plainFace = normal;
	float plainBump = plainShare();
	if (plainBump < 1.) {
		${text.replaceAll(bumps, 'textureGrad( normalMap, vNormalMapUv, plainAcross, plainDown )')}
		normal = normalize(mix(normal, plainFace, plainBump));
	}
#else
	#include <normal_fragment_maps>
#endif`;

/** 표준 재질 `material` 에 땅의 LOD 를 붙인다. 다른 처리를 붙이기 전에 부른다. */
export function plainLand(material) {
  patchMaterial(material, 'plain-land', shader => {
    shader.uniforms.plainEnds = plainEnds;
    let text = shader.fragmentShader.replace(eye, share);
    for (const [name, edit] of [['shadowmap_pars_fragment', shadowOnce], ['lights_fragment_begin', tableOnce], ['lights_fragment_maps', skyOnce], ['normal_fragment_maps', bumpOnce]]) text = text.replace(`#include <${name}>`, () => edit(ShaderChunk[name]));
    shader.fragmentShader = text;
  });
  return material;
}
