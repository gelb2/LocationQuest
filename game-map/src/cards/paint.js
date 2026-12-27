// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 찍어 둔 그림을 지금의 해와 그늘로 비춰 그리는 재질과, 그림판 하나하나의 자리를 담는 버퍼.
import * as T from 'three';
import { screenDither } from '../world-real/lod.js';
import { emberMost, glowMost } from './shoot.js';

/** 그림판 하나가 쓰는 값. 네 개씩 묶어 셰이더에 넘긴다: 조각에서 장면으로 가는 3×4 행렬, 그림에서의 네모, 판의 자리와 반 크기(m), 찍은 방향, 상태(뒤집기, 나타난 정도, 그을음, 밝기), 앞으로 당길 거리(아래, 위)와 반지름과 그림의 단계. */
const slots = ['cardX', 'cardY', 'cardZ', 'cardRect', 'cardPlane', 'cardView', 'cardState', 'cardNear'];
export const stride = slots.length * 4;

const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`three ${T.REVISION}: 그림판 셰이더에서 바꿀 부분을 찾지 못했습니다: ${from}`); return text.replace(from, () => to); };
const passed = `
flat varying vec3 cardRight, cardUp, cardFront;
flat varying vec4 cardFrame, cardSaid;
flat varying float cardStage;
varying vec2 cardUv;
varying vec3 cardLook;
varying vec4 cardSun;
`;
const head = slots.map(name => `attribute vec4 ${name};`).join('\n') + passed + `
vec3 cardNormal( vec3 n0, vec3 n1, vec3 n2, vec3 v ) { return normalize( ( viewMatrix * vec4( n0 * v.x + n1 * v.y + n2 * v.z, 0.0 ) ).xyz ); }
`;
/** 판은 찍은 방향에 똑바로 서고 조각의 한가운데를 지난다. 뒤집어 쓰는 조각은 축의 x 만 뒤집는다. */
const place = `
	vec3 cardAxisX = vec3( cardView.y * cardState.x, 0.0, - cardView.x );
	vec3 cardAxisY = vec3( - cardView.z * cardView.x * cardState.x, cardView.w, - cardView.z * cardView.y );
	vec3 cardAxisZ = vec3( cardView.w * cardView.x * cardState.x, cardView.z, cardView.w * cardView.y );
	vec3 cardA = vec3( cardX.x, cardY.x, cardZ.x ), cardB = vec3( cardX.y, cardY.y, cardZ.y ), cardC = vec3( cardX.z, cardY.z, cardZ.z );
	vec3 card0 = cross( cardB, cardC ), card1 = cross( cardC, cardA ), card2 = cross( cardA, cardB );
	float cardGrown = dot( cardA, card0 );
	vec3 cardEye = cameraPosition - modelMatrix[ 3 ].xyz - vec3( cardX.w, cardY.w, cardZ.w );
	cardEye = vec3( dot( card0, cardEye ), dot( card1, cardEye ), dot( card2, cardEye ) ) / cardGrown;
	cardEye = vec3( dot( cardEye, cardAxisX ), dot( cardEye, cardAxisY ), dot( cardEye, cardAxisZ ) );
	#ifdef CARD_SHIFT
		// 찍은 방향에서 비켜 보면 앞에 선 면이 판의 밖으로 나간다. 나간 만큼 판을 넓힌다.
		vec2 cardWide = min( abs( cardEye.xy / max( cardEye.z, 0.001 ) ), vec2( 0.6 ) ) * cardNear.z * 0.6;
	#else
		vec2 cardWide = vec2( 0.0 );
	#endif
	vec2 cardAt = cardPlane.xy + position.xy * ( cardPlane.zw + cardWide );
	vec3 cardSpot = cardAxisX * cardAt.x + cardAxisY * cardAt.y;
	cardUv = cardRect.xy + cardRect.zw * ( position.xy * ( 1.0 + cardWide / cardPlane.zw ) * 0.5 + 0.5 );
	cardFrame = cardRect;
	cardSaid = vec4( cardState.yzw, cardNear.z );
	cardStage = cardNear.w;
	cardLook = cardEye - vec3( cardAt, 0.0 );
	// 넓이를 그림의 좌표로 바꿔 둔다. 화소에서는 곱하기만 한다.
	cardLook.xy *= cardRect.zw * 0.5 / cardPlane.zw;
	cardRight = cardNormal( card0, card1, card2, cardAxisX ); cardUp = cardNormal( card0, card1, card2, cardAxisY ); cardFront = cardNormal( card0, card1, card2, cardAxisZ );
`;
const settle = `
	// 판을 눈 쪽으로 당겨 깊이만 앞에 적는다. 같은 비율로 줄인 자리라 화면에서는 움직이지 않는다.
	float cardPull = mix( cardNear.x, cardNear.y, position.y * 0.5 + 0.5 ) * cardNear.z * length( cardB );
	gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - min( cardPull / length( mvPosition.xyz ), 0.5 ) ), 1.0 );
`;
const sun = `
	cardSun = vec4( 0.0 );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		#ifdef FRAME_SHARED
			mat4 cardShade = frameShadow;
		#else
			mat4 cardShade = directionalShadowMatrix[ 0 ];
		#endif
		cardSun = vec4( ( cardShade * vec4( cameraPosition - worldPosition.xyz, 0.0 ) ).xyz, length( vec3( cardShade[ 0 ].z, cardShade[ 1 ].z, cardShade[ 2 ].z ) ) * CARD_LIFT );
	#endif
`;
const look = `
	vec2 cardAt = cardUv;
	#define cardInside( spot ) clamp( spot, cardFrame.xy, cardFrame.xy + cardFrame.zw )
	float cardHigh = 0.0, cardCoarse = max( cardStage - 1.0, 0.0 );
	vec4 cardLow = vec4( 0.5, 0.0, 0.0, 0.0 );
	#ifdef CARD_RELIEF
		cardLow = textureLod( cardRelief, cardInside( cardAt ), cardCoarse );
		#ifdef CARD_SHIFT
			// 눈에서 오는 줄을 앞에서 뒤로 따라가며 찍어 둔 면을 뚫는 자리를 찾아 반씩 좁힌다. 좁혀도 면에 닿지 않으면 앞에 선 것의 뒤를 지나는 줄이라 더 따라간다.
			vec2 cardSlide = cardLook.xy * ( cardSaid.w / cardLook.z );
			float cardStep = 2.0 / float( CARD_SHIFT ), cardRay = 1.0, cardLast = -1.0, cardMet = 0.0;
			#define cardOver( ray ) ( textureLod( cardRelief, cardInside( cardUv + cardSlide * ( ray ) ), cardCoarse ).r * 2.0 - 1.0 - ( ray ) )
			for ( int i = 0; i < CARD_SHIFT; i ++ ) {
				cardRay -= cardStep;
				float cardNow = cardOver( cardRay );
				if ( cardNow >= 0.0 && cardLast < 0.0 ) {
					float cardDeep = cardRay, cardRise = cardStep, cardMiss = cardNow;
					for ( int j = 0; j < 4; j ++ ) {
						cardRise *= 0.5;
						float cardTry = cardOver( cardDeep + cardRise );
						if ( cardTry >= 0.0 ) { cardDeep += cardRise; cardMiss = cardTry; }
					}
					cardAt = cardUv + cardSlide * cardDeep;
					if ( cardMiss < cardStep * 0.5 && textureLod( cardColour, cardInside( cardAt ), cardStage ).a >= 0.45 ) { cardMet = 1.0; break; }
				}
				cardLast = cardNow;
			}
			if ( cardMet == 0.0 ) discard;
			cardLow = textureLod( cardRelief, cardInside( cardAt ), cardCoarse );
		#endif
		cardHigh = ( cardLow.r * 2.0 - 1.0 ) * cardSaid.w / cardLook.z;
	#endif
	if ( any( lessThan( cardAt, cardFrame.xy ) ) || any( greaterThan( cardAt, cardFrame.xy + cardFrame.zw ) ) ) discard;
	vec4 cardSeen = textureLod( cardColour, cardAt, cardStage );
	if ( cardSeen.a < 0.45 || ( cardSaid.x > 0.0 ? screenDither() >= cardSaid.x : screenDither() < - cardSaid.x ) ) discard;
	vec4 cardFace = textureLod( cardSurface, cardAt, cardStage );
	vec3 cardPaint = cardSeen.rgb * cardSeen.rgb;
	float cardBurnt = cardSaid.y;
	#ifdef CARD_RELIEF
		float cardLum = cardLow.b * cardLow.b, cardRust = min( cardLow.a / 0.6, 1.0 ), cardEmber = max( ( cardLow.a - 0.6 ) / 0.4, 0.0 );
		vec3 cardGlow = mix( cardPaint * cardLow.g * ${glowMost.toFixed(1)}, vec3( 1.0, 0.058, 0.001 ) * cardEmber * ${emberMost}, cardBurnt );
		cardPaint = mix( cardPaint * ( 1.0 - step( 0.02, cardLow.g ) ), cardLum * mix( vec3( 1.0, 1.0, 0.9 ), vec3( 2.87, 0.53, 0.11 ), cardRust ), cardBurnt );
	#else
		vec3 cardGlow = vec3( 0.0 );
		cardPaint *= mix( 1.0, 0.42, cardBurnt );
	#endif
	diffuseColor.rgb = cardPaint;
`;
const turned = `
	float faceDirection = 1.0;
	vec2 cardLean = cardFace.xy * 2.0 - 1.0;
	vec3 normal = normalize( cardRight * cardLean.x + cardUp * cardLean.y + cardFront * sqrt( max( 1.0 - dot( cardLean, cardLean ), 0.04 ) ) );
	vec3 nonPerturbedNormal = normal;
`;

/** `material` 은 빛을 받는 새 재질(전투의 MeshStandardMaterial)이다. `shift` 는 깊이를 따라가는 걸음 수(0 이면 옮기지 않는다), `lift` 는 제 그늘에 묻히지 않게 해 쪽으로 드는 거리(m)다. */
export function cardPaint(material, { colour, surface, relief }, { shift = 8, lift = .35 } = {}) {
  material.side = T.DoubleSide;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { cardColour: { value: colour }, cardSurface: { value: surface }, ...relief && { cardRelief: { value: relief } } });
    const flags = `#define CARD_LIFT ${lift.toFixed(3)}\n${relief ? '#define CARD_RELIEF\n' : ''}${relief && shift ? `#define CARD_SHIFT ${shift}\n` : ''}`;
    let { vertexShader: vertex, fragmentShader: fragment } = shader;
    vertex = swap(vertex, '#include <common>', '#include <common>\n' + head);
    vertex = swap(vertex, '#include <uv_vertex>', place);
    vertex = swap(vertex, '#include <beginnormal_vertex>', 'vec3 objectNormal = card0 * cardAxisZ.x + card1 * cardAxisZ.y + card2 * cardAxisZ.z;');
    vertex = swap(vertex, '#include <begin_vertex>', 'vec3 transformed = vec3( dot( cardX, vec4( cardSpot, 1.0 ) ), dot( cardY, vec4( cardSpot, 1.0 ) ), dot( cardZ, vec4( cardSpot, 1.0 ) ) );');
    vertex = swap(vertex, '#include <project_vertex>', '#include <project_vertex>\n' + settle);
    vertex = swap(vertex, '#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n' + sun);
    fragment = swap(fragment, '#include <common>', '#include <common>\nuniform sampler2D cardColour, cardSurface, cardRelief;\n' + passed + screenDither);
    fragment = swap(fragment, '#include <map_fragment>', look);
    fragment = swap(fragment, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( cardFace.z, 0.9, cardBurnt );');
    fragment = swap(fragment, '#include <metalnessmap_fragment>', 'float metalnessFactor = mix( cardFace.w, 0.42, cardBurnt );');
    fragment = swap(fragment, '#include <normal_fragment_begin>', turned);
    fragment = swap(fragment, '#include <normal_fragment_maps>', '');
    fragment = swap(fragment, '#include <emissivemap_fragment>', 'totalEmissiveRadiance = cardGlow;');
    fragment = swap(fragment, '#include <lights_fragment_begin>', swap(T.ShaderChunk.lights_fragment_begin, 'vDirectionalShadowCoord[ i ] )', '( vDirectionalShadowCoord[ i ] + vec4( cardSun.xyz * cardHigh - vec3( 0.0, 0.0, cardSun.w ), 0.0 ) ) )'));
    fragment = swap(fragment, '#include <opaque_fragment>', 'outgoingLight *= cardSaid.z;\n#include <opaque_fragment>');
    shader.vertexShader = flags + vertex; shader.fragmentShader = flags + fragment;
  };
  material.customProgramCacheKey = () => `cards ${Boolean(relief)} ${shift} ${lift}`;
  return material;
}

/** 그림판 `capacity` 장의 자리를 담는 도형. */
export function cardShape(capacity) {
  const shape = new T.InstancedBufferGeometry(), rows = new T.InstancedInterleavedBuffer(new Float32Array(capacity * stride), stride).setUsage(T.DynamicDrawUsage);
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  slots.forEach((name, i) => shape.setAttribute(name, new T.InterleavedBufferAttribute(rows, 4, i * 4)));
  shape.instanceCount = 0;
  shape.boundingSphere = new T.Sphere();
  return { shape, rows };
}
