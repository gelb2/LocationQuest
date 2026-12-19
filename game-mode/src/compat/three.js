// 원본 시안은 three.js r128 로 만들었다. 이 파일은 three 0.187 이 r128 과 같은 그림을 내도록 맞추는 자리다.
// 시안의 코드는 이 파일의 THREE 를 쓴다. 맞춘 차이는 아래 번호와 같다.
import * as T from 'three';
export * from 'three';

// 1. 색 관리. r128 은 16진수 색을 그대로 선형 값으로 쓰고 출력 단계에서만 sRGB 로 바꾼다. 0.187 은 16진수 색을 sRGB 로 보고 선형으로 바꾼다.
//    색 관리를 끄면 색 값이 r128 처럼 그대로 쓰이고, 출력(outputColorSpace)과 텍스처 색 공간(colorSpace)만 sRGB 로 남는다.
T.ColorManagement.enabled = false;

// 2. 조명 단위. r128 은 PHYSICALLY_CORRECT_LIGHTS 가 꺼져 있을 때 모든 빛(주변광·반구광·방향광·점광)에 셰이더에서 π 를 곱한다. 0.187 에는 그 곱셈이 없다.
// 3. 점광 거리 감쇠. r128 은 pow(saturate(1 - d/거리), decay) (거리 0이면 감쇠 없음), 0.187 은 역제곱 + 창 함수다.
// 4. 그림자. r128 의 PCFSoftShadowMap 은 0.187 에서 없어졌다. 깊이를 점으로 읽는 BasicShadowMap 위에 r128 의 3×3 쌍선형 PCF 를 셰이더로 옮겼다.
const chunks = T.ShaderChunk;
function swap(name, from, to) {
  const before = chunks[name];
  if (!before.includes(from)) throw new Error(`three ${T.REVISION}: ${name} 에서 바꿀 부분을 찾지 못했습니다`);
  chunks[name] = before.replace(from, to);
}
swap('lights_pars_begin', 'vec3 irradiance = ambientLightColor;', 'vec3 irradiance = ambientLightColor * PI;');
swap('lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;');
swap('lights_pars_begin', 'light.color = directionalLight.color;', 'light.color = directionalLight.color * PI;');
swap('lights_pars_begin', 'light.color = pointLight.color;', 'light.color = pointLight.color * PI;');
swap('lights_pars_begin', 'light.color = spotLight.color * spotAttenuation;', 'light.color = spotLight.color * spotAttenuation * PI;');
{
  const text = chunks.lights_pars_begin;
  const a = text.indexOf('float getDistanceAttenuation(');
  const b = text.indexOf('float getSpotAttenuation(');
  if (a < 0 || b < a) throw new Error('three: 거리 감쇠 함수를 찾지 못했습니다');
  chunks.lights_pars_begin = text.slice(0, a) + `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) {
		return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );
	}
	return 1.0;
}

` + text.slice(b);
}
{
  const text = chunks.shadowmap_pars_fragment;
  const from = 'float depth = texture2D( shadowMap, shadowCoord.xy ).r;';
  const a = text.indexOf(from);
  const endMark = 'shadow = step( shadowCoord.z, depth );';
  const b = text.indexOf('#endif', text.indexOf(endMark, a)) + '#endif'.length;
  if (a < 0 || b < a) throw new Error('three: 그림자 셰이더에서 바꿀 부분을 찾지 못했습니다');
  const soft = `vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float dx = texelSize.x;
				float dy = texelSize.y;
				vec2 uv = shadowCoord.xy;
				vec2 f = fract( uv * shadowMapSize + 0.5 );
				uv -= f * texelSize;
				shadow = (
					r128Compare( shadowMap, uv, shadowCoord.z ) +
					r128Compare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
					r128Compare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
					r128Compare( shadowMap, uv + texelSize, shadowCoord.z ) +
					mix( r128Compare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
						 r128Compare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ), f.x ) +
					mix( r128Compare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
						 r128Compare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ), f.x ) +
					mix( r128Compare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
						 r128Compare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ), f.y ) +
					mix( r128Compare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
						 r128Compare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ), f.y ) +
					mix( mix( r128Compare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
							  r128Compare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ), f.x ),
						 mix( r128Compare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
							  r128Compare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ), f.x ), f.y )
				) * ( 1.0 / 9.0 );`;
  const withSoft = text.slice(0, a) + soft + text.slice(b);
  const at = withSoft.lastIndexOf('float getShadow( sampler2D shadowMap');
  if (at < 0) throw new Error('three: 그림자 함수를 찾지 못했습니다');
  chunks.shadowmap_pars_fragment = withSoft.slice(0, at) + `float r128Compare( sampler2D depths, vec2 uv, float compare ) {
	return step( compare, texture2D( depths, uv ).r );
}
` + withSoft.slice(at);
}


// 6. 텍스처 색 공간. r128 은 sRGB 텍스처를 RGBA8 그대로 올려 필터링한 뒤 셰이더에서 선형으로 바꾼다. 0.187 은 하드웨어가 먼저 선형으로 바꾼 뒤 필터링하므로
//    무늬 가장자리(창틀·리벳·글자)의 평균이 달라진다. colorSpace = SRGBColorSpace 로 표시된 텍스처는 올릴 때 NoColorSpace 로 두고,
//    그 텍스처를 쓰는 재질(map, emissiveMap)의 셰이더에서 필터링 뒤에 sRGB → 선형 변환을 한다.
const srgbToLinear = `vec4 r128sRGBToLinear( vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
`;
chunks.common = chunks.common + "\n" + srgbToLinear;
swap('map_fragment', 'diffuseColor *= sampledDiffuseColor;', '#ifdef R128_SRGB_MAP\n\t\tsampledDiffuseColor = r128sRGBToLinear( sampledDiffuseColor );\n\t#endif\n\tdiffuseColor *= sampledDiffuseColor;');
swap('emissivemap_fragment', 'totalEmissiveRadiance *= emissiveColor.rgb;', '#ifdef R128_SRGB_EMISSIVEMAP\n\t\temissiveColor = r128sRGBToLinear( emissiveColor );\n\t#endif\n\ttotalEmissiveRadiance *= emissiveColor.rgb;');
Object.defineProperty(T.Texture.prototype, 'colorSpace', {
  configurable: true,
  get() { return this._colorSpace ?? T.NoColorSpace; },
  set(value) { this._r128Srgb = value === T.SRGBColorSpace; this._colorSpace = this._r128Srgb ? T.NoColorSpace : value; },
});
function followTexture(Material, prop, define) {
  const key = '_' + prop;
  Object.defineProperty(Material.prototype, prop, {
    configurable: true,
    get() { return this[key] ?? null; },
    set(texture) {
      this[key] = texture;
      const on = !!texture?._r128Srgb;
      if (on) { this.defines ??= {}; if (!(define in this.defines)) { this.defines[define] = ''; this.needsUpdate = true; } }
      else if (this.defines && define in this.defines) { delete this.defines[define]; this.needsUpdate = true; }
    },
  });
}
for (const Material of [T.MeshStandardMaterial, T.MeshBasicMaterial, T.MeshLambertMaterial, T.MeshPhongMaterial]) {
  followTexture(Material, 'map', 'R128_SRGB_MAP');
  followTexture(Material, 'emissiveMap', 'R128_SRGB_EMISSIVEMAP');
}


// 8. 직접광 확산 성분. 0.187 은 표면 반사(프레넬 F)로 나간 빛만큼 확산광을 줄이고(directDiffuse *= 1 - F),
//    거친 금속의 다중 산란 보정(multiScatteringCompensation)을 곱한다. r128 에는 둘 다 없다. 정면 비춤에서 4% 어두워지는 차이다.
swap('lights_physical_pars_fragment', 'irradiance * diffuseBRDF * ( 1.0 - F )', 'irradiance * diffuseBRDF');
swap('lights_physical_pars_fragment', 'irradiance * specularBRDF * material.multiScatteringCompensation', 'irradiance * specularBRDF');

// 5. 점광의 decay 기본값. r128 은 1, 0.187 은 2 다. 시안은 decay 를 생략한 점광을 쓴다.
export class PointLight extends T.PointLight {
  constructor(color, intensity = 1, distance = 0, decay = 1) { super(color, intensity, distance, decay); }
}

// 7. 재질별 envMapIntensity. 0.187 은 scene.environment 를 쓰는 재질의 envMapIntensity 를 무시하고 scene.environmentIntensity(1)만 쓴다.
//    r128 은 재질마다 envMapIntensity 를 곱했다(시안은 0.7~2.0). 환경 맵을 재질의 envMap 으로 직접 걸면 재질 값이 그대로 쓰인다.
export const env = { texture: null };
export class MeshStandardMaterial extends T.MeshStandardMaterial {
  constructor(parameters) {
    super(parameters);
    if (!this.envMap && env.texture) this.envMap = env.texture;
  }
}
