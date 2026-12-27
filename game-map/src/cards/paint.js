// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 찍어 둔 그림을 지금의 해와 그늘로 비춰 그리는 재질과, 그림판 하나하나의 자리를 담는 버퍼.
import * as T from 'three';
import { screenDither } from '../world-real/lod.js';
import { emberMost, glowMost } from './shoot.js';

/** 그림판 하나가 쓰는 값. 네 개씩 묶어 셰이더에 넘긴다: 조각에서 장면으로 가는 3×4 행렬, 그림에서의 네모, 판의 자리와 반 크기(m), 찍은 방향, 상태(뒤집기, 나타난 정도, 그을음, 밝기), 앞으로 당길 거리(아래, 위)와 반지름, 그림의 단계와 걸음 수(`stages`).
 * 끝의 셋은 이웃한 방향의 네모, 자리와 반 크기, 찍은 방향이다. 이웃도 뒤집어 쓰는지는 뒤집기의 크기로 적는다(1 이면 같고 2 면 반대다).
 * 찍은 방향의 넷째 칸은 조각이 묻힌 땅의 면이다. `cardView.w` 는 동쪽과 남쪽으로 1m 갈 때 오르는 높이 둘(`leans` 로 묶는다), `cardViewB.w` 는 메시의 자리 밑에서 그 면의 높이다. */
const slots = ['cardX', 'cardY', 'cardZ', 'cardRect', 'cardPlane', 'cardView', 'cardState', 'cardNear', 'cardRectB', 'cardPlaneB', 'cardViewB'];
export const stride = slots.length * 4;
/** 땅의 기울기 둘을 수 하나로 묶는다. 저마다 ±2 안을 1/1024 로 나눈다. */
export const leans = (x, z) => Math.round(Math.min(Math.max(x + 2, 0) * 1024, 4095)) + Math.round(Math.min(Math.max(z + 2, 0) * 1024, 4095)) * 4096;

/** 그림의 단계와, 이 칸과 이웃 칸에서 깊이를 따라갈 걸음 수를 수 하나로 묶는다. */
export const stages = (stage, own, other) => Math.min(stage, 7.9) + (own + other * 16) * 8;
const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`three ${T.REVISION}: 그림판 셰이더에서 바꿀 부분을 찾지 못했습니다: ${from}`); return text.replace(from, () => to); };
// cardRight.w 와 cardUp.w 는 이 칸과 이웃 칸을 뒤집어 쓰는지, cardUv.zw 는 판 위의 자리(m), cardAim.w 는 그림의 단계, cardAimB.w 는 묶은 걸음 수, cardLook.w 는 땅에서 판까지의 높이를 땅에서 눈까지의 높이로 나눈 값이다.
const passed = `
flat varying vec4 cardRight, cardUp, cardFrame, cardSaid, cardAim, cardFrameB, cardBoardB, cardAimB;
varying vec4 cardUv, cardLook, cardSun;
mat3 cardAxes( vec4 aim, float flip ) {
	float level = sqrt( max( 1.0 - aim.z * aim.z, 0.0 ) );
	return mat3( vec3( aim.y * flip, 0.0, - aim.x ), vec3( - aim.z * aim.x * flip, level, - aim.z * aim.y ), vec3( level * aim.x * flip, aim.z, level * aim.y ) );
}
`;
const head = slots.map(name => `attribute vec4 ${name};`).join('\n') + passed + `
vec3 cardNormal( vec3 n0, vec3 n1, vec3 n2, vec3 v ) { return normalize( ( viewMatrix * vec4( n0 * v.x + n1 * v.y + n2 * v.z, 0.0 ) ).xyz ); }
`;
/** 판은 찍은 방향에 똑바로 서고 조각의 한가운데를 지난다. 뒤집어 쓰는 조각은 축의 x 만 뒤집는다. */
const place = `
	float cardFlip = sign( cardState.x ), cardFlipB = abs( cardState.x ) > 1.5 ? - cardFlip : cardFlip;
	mat3 cardAxis = cardAxes( cardView, cardFlip );
	vec3 cardA = vec3( cardX.x, cardY.x, cardZ.x ), cardB = vec3( cardX.y, cardY.y, cardZ.y ), cardC = vec3( cardX.z, cardY.z, cardZ.z );
	vec3 card0 = cross( cardB, cardC ), card1 = cross( cardC, cardA ), card2 = cross( cardA, cardB );
	float cardGrown = dot( cardA, card0 );
	vec3 cardEye = cameraPosition - modelMatrix[ 3 ].xyz - vec3( cardX.w, cardY.w, cardZ.w );
	cardEye = vec3( dot( card0, cardEye ), dot( card1, cardEye ), dot( card2, cardEye ) ) / cardGrown;
	cardEye = cardEye * cardAxis;
	#ifdef CARD_SHIFT
		// 찍은 방향에서 비켜 보면 앞에 선 면이 판의 밖으로 나간다. 나간 만큼 판을 넓힌다.
		vec2 cardWide = min( abs( cardEye.xy / max( cardEye.z, 0.001 ) ), vec2( 0.6 ) ) * cardNear.z * 0.6;
	#else
		vec2 cardWide = vec2( 0.0 );
	#endif
	vec2 cardAt = cardPlane.xy + position.xy * ( cardPlane.zw + cardWide );
	vec3 cardSpot = cardAxis[ 0 ] * cardAt.x + cardAxis[ 1 ] * cardAt.y;
	cardUv = vec4( cardRect.xy + cardRect.zw * ( position.xy * ( 1.0 + cardWide / cardPlane.zw ) * 0.5 + 0.5 ), cardAt );
	cardFrame = cardRect;
	cardSaid = vec4( cardState.yzw, cardNear.z );
	cardAim = vec4( cardView.xyz, mod( cardNear.w, 8.0 ) ); cardFrameB = cardRectB; cardBoardB = cardPlaneB; cardAimB = vec4( cardViewB.xyz, floor( cardNear.w / 8.0 ) );
	cardLook = vec4( cardEye - vec3( cardAt, 0.0 ), 0.0 );
	// 넓이를 그림의 좌표로 바꿔 둔다. 화소에서는 곱하기만 한다.
	cardLook.xy *= cardRect.zw * 0.5 / cardPlane.zw;
	cardRight = vec4( cardNormal( card0, card1, card2, cardAxis[ 0 ] ), cardFlip ); cardUp = vec4( cardNormal( card0, card1, card2, cardAxis[ 1 ] ), cardFlipB );
`;
const settle = `
	vec3 cardRise = vec3( 2.0 - mod( cardView.w, 4096.0 ) / 1024.0, 1.0, 2.0 - floor( cardView.w / 4096.0 ) / 1024.0 );
	cardLook.w = ( dot( cardRise, transformed ) - cardViewB.w ) / max( dot( cardRise, cameraPosition - modelMatrix[ 3 ].xyz ) - cardViewB.w, 0.01 );
	// 판을 눈 쪽으로 당겨 깊이만 앞에 적는다. 같은 비율로 줄인 자리라 화면에서는 움직이지 않는다.
	float cardPull = mix( cardNear.x, cardNear.y, position.y * 0.5 + 0.5 ) * cardNear.z * length( cardB );
	cardPull = min( cardPull / length( mvPosition.xyz ), 0.5 );
	// 땅속에 든 모서리는 땅 위로 나올 때까지 당긴다. 네 모서리가 땅보다 앞이면 땅이 판을 가로지르지 않는다.
	if ( cardLook.w < 0.0 ) cardPull = max( cardPull, cardLook.w / ( cardLook.w - 1.0 ) + 0.002 );
	gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - cardPull ), 1.0 );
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
/** 눈에서 오는 줄을 앞에서 뒤로 따라가며 찍어 둔 면을 뚫는 자리를 찾아 반씩 좁힌다. 0 은 빈 곳, 1 은 앞에 선 것의 뒤를 지난 줄, 2 는 앞뒤로 떨어진 두 면의 깊이를 이어 읽은 자리, 3 은 면이다. */
const march = `
#define cardInside( spot ) clamp( spot, frame.xy, frame.xy + frame.zw )
#define cardOver( ray ) ( textureLod( cardRelief, cardInside( from + slide * ( ray ) ), coarse ).r * 2.0 - 1.0 - ( ray ) )
int cardMarch( vec2 from, vec2 slide, vec4 frame, float stage, int steps, inout vec2 at ) {
	float pace = 2.0 / float( steps ), ray = 1.0, last = -1.0, coarse = max( stage - 1.0, 0.0 );
	int found = 0;
	for ( int i = 0; i < steps; i ++ ) {
		ray -= pace;
		float now = cardOver( ray );
		if ( now >= 0.0 && last < 0.0 ) {
			float deep = ray, rise = pace, miss = now;
			for ( int j = 0; j < 4; j ++ ) {
				rise *= 0.5;
				float over = cardOver( deep + rise );
				if ( over >= 0.0 ) { deep += rise; miss = over; }
			}
			vec2 spot = cardInside( from + slide * deep );
			if ( miss < 0.125 && textureLod( cardColour, spot, stage ).a >= 0.45 ) {
				// 가장 가까운 화소에 적힌 깊이와 맞아야 면이다.
				vec2 size = vec2( textureSize( cardRelief, int( coarse ) ) );
				at = from + slide * deep;
				return abs( textureLod( cardRelief, ( floor( spot * size ) + 0.5 ) / size, floor( coarse ) ).r * 2.0 - 1.0 - deep ) < CARD_SNAP ? 3 : 2;
			}
			// 맨 끝은 빈 곳의 깊이다. 거기까지 간 줄은 아무것도 지나지 않았다.
			if ( deep > - 0.96 ) found = 1;
		}
		last = now;
	}
	return found;
}
`;
const look = `
	vec2 cardAt = cardUv.xy;
	vec4 cardOwn = cardFrame, cardLow = vec4( 0.5, 0.0, 0.0, 0.0 );
	float cardHigh = 0.0;
	#ifdef CARD_RELIEF
		vec2 cardSlope = vec2( 0.0, cardSaid.w / cardLook.z );
	#endif
	#ifdef CARD_SHIFT
		mat3 cardTurn = mat3( 1.0 );
		int cardSteps = int( cardAimB.w + 0.5 );
		int cardFound = cardMarch( cardUv.xy, cardLook.xy * cardSlope.y, cardFrame, cardAim.w, cardSteps & 15, cardAt );
		if ( cardFound == 0 ) discard;
		if ( cardFound < 3 ) {
			// 앞에 선 것의 뒤로 들어가 버렸거나 두 면의 사이를 읽은 줄만 이웃한 방향의 칸에서 한 번 더 따라간다. 이 칸에서는 보이지 않던 옆면이 거기에 찍혀 있다.
			mat3 cardOther = transpose( cardAxes( cardAimB, cardUp.w ) ) * cardAxes( cardAim, cardRight.w );
			vec2 cardDense = cardFrameB.zw * 0.5 / cardBoardB.zw, cardNext;
			vec3 cardWay = cardOther * vec3( cardLook.xy / cardDense, cardLook.z ), cardStart = cardOther * vec3( cardUv.zw, 0.0 );
			vec2 cardTilt = vec2( - cardStart.z, cardSaid.w ) / cardWay.z;
			cardStart.xy = cardFrameB.xy + ( cardStart.xy + cardWay.xy * cardTilt.x - cardBoardB.xy + cardBoardB.zw ) * cardDense;
			if ( cardWay.z > 0.0 && cardMarch( cardStart.xy, cardWay.xy * cardDense * cardTilt.y, cardFrameB, cardAim.w, cardSteps >> 4, cardNext ) == 3 ) {
				cardTurn = cardOther; cardSlope = cardTilt; cardOwn = cardFrameB; cardAt = cardNext;
			} else if ( cardFound < 2 ) discard;
		}
	#endif
	if ( any( lessThan( cardAt, cardOwn.xy ) ) || any( greaterThan( cardAt, cardOwn.xy + cardOwn.zw ) ) ) discard;
	#ifdef CARD_RELIEF
		cardLow = textureLod( cardRelief, cardAt, max( cardAim.w - 1.0, 0.0 ) );
		cardHigh = cardSlope.x + ( cardLow.r * 2.0 - 1.0 ) * cardSlope.y;
	#endif
	// 판을 앞으로 당겨 그리므로 땅에 묻힌 데는 깊이로 가려지지 않는다. 눈에서 오는 줄이 땅속에서 면에 닿으면 버린다.
	if ( cardLook.w * ( 1.0 - cardHigh ) + cardHigh < 0.0 ) discard;
	vec4 cardSeen = textureLod( cardColour, cardAt, cardAim.w );
	if ( cardSeen.a < 0.45 || ( cardSaid.x > 0.0 ? screenDither() >= cardSaid.x : screenDither() < - cardSaid.x ) ) discard;
	// 이웃한 화소와 이어 읽으면 지붕과 벽 사이에 모형에 없는 비스듬한 면이 생긴다. 가장 가까운 화소의 값만 쓴다.
	vec2 cardGrain = vec2( textureSize( cardSurface, int( cardAim.w + 0.5 ) ) );
	vec4 cardFace = textureLod( cardSurface, ( floor( cardAt * cardGrain ) + 0.5 ) / cardGrain, floor( cardAim.w + 0.5 ) );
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
	vec3 cardFacing = vec3( cardLean, sqrt( max( 1.0 - dot( cardLean, cardLean ), 0.04 ) ) );
	#ifdef CARD_SHIFT
		cardFacing = cardFacing * cardTurn;
	#endif
	vec3 normal = normalize( cardRight.xyz * cardFacing.x + cardUp.xyz * cardFacing.y + cross( cardRight.xyz, cardUp.xyz ) * ( cardRight.w * cardFacing.z ) );
	vec3 nonPerturbedNormal = normal;
`;

/** `material` 은 빛을 받는 새 재질(전투의 MeshStandardMaterial)이다. `shift` 는 깊이를 따라가는지, `snap` 은 화소에 적힌 깊이와 얼마까지 어긋나도 면으로 보는지(반지름에 견준 몫), `lift` 는 제 그늘에 묻히지 않게 해 쪽으로 드는 거리(m)다. */
export function cardPaint(material, { colour, surface, relief }, { shift = true, snap = .06, lift = .35 } = {}) {
  material.side = T.DoubleSide;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { cardColour: { value: colour }, cardSurface: { value: surface }, ...relief && { cardRelief: { value: relief } } });
    const flags = `#define CARD_LIFT ${lift.toFixed(3)}\n${relief ? '#define CARD_RELIEF\n' : ''}${relief && shift ? `#define CARD_SHIFT\n#define CARD_SNAP ${snap.toFixed(3)}\n` : ''}`;
    let { vertexShader: vertex, fragmentShader: fragment } = shader;
    vertex = swap(vertex, '#include <common>', '#include <common>\n' + head);
    vertex = swap(vertex, '#include <uv_vertex>', place);
    vertex = swap(vertex, '#include <beginnormal_vertex>', 'vec3 objectNormal = card0 * cardAxis[ 2 ].x + card1 * cardAxis[ 2 ].y + card2 * cardAxis[ 2 ].z;');
    vertex = swap(vertex, '#include <begin_vertex>', 'vec3 transformed = vec3( dot( cardX, vec4( cardSpot, 1.0 ) ), dot( cardY, vec4( cardSpot, 1.0 ) ), dot( cardZ, vec4( cardSpot, 1.0 ) ) );');
    vertex = swap(vertex, '#include <project_vertex>', '#include <project_vertex>\n' + settle);
    vertex = swap(vertex, '#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n' + sun);
    fragment = swap(fragment, '#include <common>', '#include <common>\nuniform sampler2D cardColour, cardSurface, cardRelief;\n' + passed + screenDither + (relief && shift ? march : ''));
    fragment = swap(fragment, '#include <map_fragment>', look);
    fragment = swap(fragment, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( cardFace.z, 0.9, cardBurnt );');
    fragment = swap(fragment, '#include <metalnessmap_fragment>', 'float metalnessFactor = mix( cardFace.w, 0.42, cardBurnt );');
    fragment = swap(fragment, '#include <normal_fragment_begin>', turned);
    fragment = swap(fragment, '#include <normal_fragment_maps>', '');
    fragment = swap(fragment, '#include <emissivemap_fragment>', 'totalEmissiveRadiance = cardGlow;');
    // 가까운 점광은 판이 아니라 찍어 둔 면의 자리에서 받는다.
    fragment = swap(fragment, '#include <lights_fragment_begin>', swap(swap(T.ShaderChunk.lights_fragment_begin, 'geometryPosition = - vViewPosition;', 'geometryPosition = - vViewPosition * ( 1.0 - cardHigh );'), 'vDirectionalShadowCoord[ i ] )', '( vDirectionalShadowCoord[ i ] + vec4( cardSun.xyz * cardHigh - vec3( 0.0, 0.0, cardSun.w ), 0.0 ) ) )'));
    fragment = swap(fragment, '#include <opaque_fragment>', 'outgoingLight *= cardSaid.z;\n#include <opaque_fragment>');
    shader.vertexShader = flags + vertex; shader.fragmentShader = flags + fragment;
  };
  material.customProgramCacheKey = () => `cards ${Boolean(relief)} ${shift} ${snap} ${lift}`;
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
