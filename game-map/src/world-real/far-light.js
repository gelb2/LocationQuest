// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
import * as THREE from 'three';
import { touch } from './picture-size.js';

/** 이 거리(m)보다 먼 화소는 가벼운 식으로 빛을 계산한다. `from`부터 `to`까지는 두 식을 섞는다. 0이면 쓰지 않는다. */
export const farPaint = { from: 56, to: 60 };

const across = 48, up = 24, samples = across * up;
const aim = new Float32Array(samples * 3), share = new Float32Array(samples);
for (let i = 0; i < samples; i++) {
  const tilt = ((i / across | 0) + .5) / up * Math.PI - Math.PI / 2, turn = (i % across + .5) / across * Math.PI * 2 - Math.PI;
  aim[i * 3] = Math.cos(tilt) * Math.cos(turn); aim[i * 3 + 1] = Math.sin(tilt); aim[i * 3 + 2] = Math.cos(tilt) * Math.sin(turn);
  share[i] = Math.cos(tilt) * (Math.PI / up) * (Math.PI * 2 / across);
}
const seen = new Float32Array(samples * 3), bands = new Float32Array(9), basis = new Float32Array(9);

/** 하늘의 색을 고른 자리마다 읽어 둔다. `skyAt(x, y, z, color)` 는 그쪽 하늘의 색을 적는다. */
export function readSky(skyAt) {
  const color = [0, 0, 0];
  for (let i = 0; i < samples; i++) { skyAt(aim[i * 3], aim[i * 3 + 1], aim[i * 3 + 2], color); seen.set(color, i * 3); }
}

/**
 * 읽어 둔 하늘 전체에서 한 면으로 모이는 빛을, 면이 향한 쪽(x, y, z)의 식으로 바꾼다. `turn` 은 장면이 하늘을 돌려 놓은 각이다.
 * 곱하는 차례는 1, x, y, z, xy, yz, xz, xx, zz 이고 값은 `out` 에 빨강·초록·파랑으로 적는다.
 * 넓은 하늘빛은 이 아홉 값으로 거의 다 나타난다. https://graphics.stanford.edu/papers/envmap/envmap.pdf
 */
export function gatherSky(out, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn);
  for (let channel = 0; channel < 3; channel++) {
    bands.fill(0);
    for (let i = 0; i < samples; i++) {
      // 하늘을 돌려 놓은 장면에서는 읽을 쪽을 거꾸로 돌린다.
      const u = aim[i * 3], y = aim[i * 3 + 1], w = aim[i * 3 + 2], x = c * u + s * w, z = c * w - s * u, light = seen[i * 3 + channel] * share[i];
      basis[0] = .282095; basis[1] = .488603 * x; basis[2] = .488603 * y; basis[3] = .488603 * z;
      basis[4] = 1.092548 * x * y; basis[5] = 1.092548 * y * z; basis[6] = 1.092548 * x * z; basis[7] = .546274 * (x * x - y * y); basis[8] = .315392 * (3 * z * z - 1);
      for (let k = 0; k < 9; k++) bands[k] += light * basis[k];
    }
    const put = (k, value) => { out[k * 3 + channel] = value; };
    put(0, .886227 * bands[0] - .429043 * bands[7] - .247708 * bands[8]);
    for (let k = 1; k < 4; k++) put(k, 1.023328 * bands[k]);
    for (let k = 4; k < 7; k++) put(k, .858086 * bands[k]);
    put(7, .858086 * bands[7]);
    put(8, .429043 * bands[7] + .743125 * bands[8]);
  }
  return out;
}

const swap = (text, from, to) => {
  if (!from.test(text)) throw new Error(`three ${THREE.REVISION}: 먼 화소의 빛을 넣을 부분을 찾지 못했습니다: ${from}`);
  return text.replace(from, to);
};

/** 화면의 공용 값(frame-values.js)과 하늘 그림을 함께 쓰는 거친 표면의 재질에만 든다. */
export const farSky = text => text + `
#if defined( STANDARD ) && defined( FRAME_SHARED ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && ! defined( USE_CLEARCOAT ) && ! defined( USE_SHEEN ) && ! defined( USE_IRIDESCENCE ) && ! defined( USE_ANISOTROPY ) && ! defined( USE_TRANSMISSION )
	#define FAR_LIGHT
	/** 0 up close, 1 where a pixel is painted the short way. */
	float farAmount() {
		return isOrthographic || frameSky[ 0 ].w <= 0.0 ? 0.0 : smoothstep( frameSky[ 1 ].w, frameSky[ 0 ].w, dot( vViewPosition, vViewPosition ) );
	}
	vec3 getFarSky( const in vec3 normal ) {
		vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
		vec3 light = frameSky[ 0 ].xyz + n.x * frameSky[ 1 ].xyz + n.y * frameSky[ 2 ].xyz + n.z * frameSky[ 3 ].xyz
			+ n.x * n.y * frameSky[ 4 ].xyz + n.y * n.z * frameSky[ 5 ].xyz + n.x * n.z * frameSky[ 6 ].xyz
			+ n.x * n.x * frameSky[ 7 ].xyz + n.z * n.z * frameSky[ 8 ].xyz;
		return max( light, vec3( 0.0 ) ) * envMapIntensity;
	}
#endif
`;

export const nearOnly = text => swap(text, /#ifdef STANDARD\s+float dotNVms/, `#ifdef FAR_LIGHT
	bool farShadow = receiveShadow;
	float farShare = farAmount();
	if ( farShare < 1.0 ) {
#endif

#ifdef STANDARD

	float dotNVms`);

export const farOnly = text => text + `
#ifdef FAR_LIGHT
	}
	if ( farShare > 0.0 ) {
		vec3 farDirect = vec3( 0.0 ), farGlint = vec3( 0.0 );
		// A metal shows what it mirrors: it keeps the glint of the sun and the lamps, and reads the sky picture.
		bool farMetal = material.metalness > 0.1;
		#if NUM_DIR_LIGHTS > 0
			#pragma unroll_loop_start
			for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
				{
					vec3 lit = directionalLights[ i ].color * saturate( dot( normal, directionalLights[ i ].direction ) );
					#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
						vec3 at = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
						at.z += directionalLightShadows[ i ].shadowBias;
						if ( farShadow && all( greaterThanEqual( at.xy, vec2( 0.0 ) ) ) && all( lessThanEqual( at, vec3( 1.0 ) ) ) ) {
							// The shadow map fades out at its edge, as in atmosphere.js.
							vec2 rim = min( at.xy, 1.0 - at.xy );
							lit *= mix( 1.0, texture( directionalShadowMap[ i ], at ), directionalLightShadows[ i ].shadowIntensity * smoothstep( 0.0, 0.08, min( rim.x, rim.y ) ) );
						}
					#endif
					farDirect += lit;
					if ( farMetal ) farGlint += lit * BRDF_GGX( directionalLights[ i ].direction, geometryViewDir, normal, material );
				}
			}
			#pragma unroll_loop_end
		#endif
		for ( int i = 0; i < int( frameLit ); i ++ ) {
			vec3 toLamp = frameLamps[ i * 2 ].xyz - geometryPosition;
			float away = max( length( toLamp ), 0.001 );
			toLamp /= away;
			vec3 lit = frameLamps[ i * 2 + 1 ].xyz * ( getDistanceAttenuation( away, frameLamps[ i * 2 ].w, frameLamps[ i * 2 + 1 ].w ) * saturate( dot( normal, toLamp ) ) );
			farDirect += lit;
			if ( farMetal ) farGlint += lit * BRDF_GGX( toLamp, geometryViewDir, normal, material );
		}
		vec3 farAround = getFarSky( normal ), farAmbient = ambientLightColor;
		#if NUM_HEMI_LIGHTS > 0
			#pragma unroll_loop_start
			for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
				farAmbient += getHemisphereLightIrradiance( hemisphereLights[ i ], normal );
			}
			#pragma unroll_loop_end
		#endif
		// How much of the sky the surface throws back uncoloured: less when rough, more at a glancing angle. Fitted to the full model within .01 for a wall.
		float farFacing = 1.0 - saturate( dot( normal, geometryViewDir ) ), farSmooth = 1.0 - material.roughness;
		vec3 farGloss = material.specularColorBlended;
		farGloss *= 1.05 - 0.6 * material.roughness * material.roughness * ( 1.0 - farGloss );
		farGloss += ( 0.07 + 0.93 * farSmooth * farSmooth ) * pow2( pow2( farFacing ) ) * farFacing * ( 1.0 - farGloss );
		vec3 farBody = material.diffuseContribution * RECIPROCAL_PI;
		vec3 farMirror = material.roughness > 0.45 && ! farMetal ? farAround * RECIPROCAL_PI : getIBLRadiance( geometryViewDir, normal, material.roughness );
		reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, farDirect * farBody * ( 1.0 - material.specularColor ), farShare );
		reflectedLight.directSpecular = mix( reflectedLight.directSpecular, farGlint, farShare );
		reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, ( farAround + farAmbient ) * farBody * ( 1.0 - farGloss ), farShare );
		reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, farMirror * farGloss, farShare );
	}
#endif
`;

if (touch) {
  const chunks = THREE.ShaderChunk;
  chunks.envmap_physical_pars_fragment = farSky(chunks.envmap_physical_pars_fragment);
  chunks.lights_fragment_begin = nearOnly(chunks.lights_fragment_begin);
  chunks.lights_fragment_end = farOnly(chunks.lights_fragment_end);
}
