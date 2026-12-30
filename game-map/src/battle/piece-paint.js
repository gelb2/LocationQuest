// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 파편과 탄피, 돌 조각의 재질. 외벽 파편은 서 있는 벽과 같은 재질이라 화소마다 그림을 열여섯 번 넘게 읽는다. 48화소 아래에서는 벽 그림과 그림자를 한 번씩만,
// 16화소 아래에서는 그림자만 읽는다. 읽지 않는 그림은 그 평균으로, 하늘빛과 반사 표는 꼭짓점에서 읽은 값으로 셈한다. 셈하는 식은 같아 색과 밝기가 이어진다.
import * as T from 'three';
import { stageGlsl, stages } from '../render/effect-view.js';

const pieces = new WeakMap(), members = new WeakSet(), tall = { value: 1 };
/** 지금 그리는 그림의 세로 화소를 적는다. 그리기 직전에 부른다. */
export function seePicture(renderer) { tall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; }
/** `material` 을 파편과 탄의 재질로 적는다. `geometry` 는 그 재질로 그리는 도형이다. 묶음을 만들기 전에 부른다. */
export function asPiece(material, geometry) {
  members.add(material);
  // 마감 배열 재질은 파편이 싣지 않는 꼭짓점 값을 읽는다. 자리만 잡고 그리지 않으므로 고치지 않는다.
  if (!material.isMeshStandardMaterial || material.transparent || material.userData.skinned) return;
  const span = pieces.get(material) ?? { value: 0 };
  span.value = Math.max(span.value, longestOf(geometry));
  pieces.set(material, span);
}
export const isPiece = material => members.has(material);
export const isStaged = material => pieces.has(material);
/** 도형의 가장 긴 변(m). */
export function longestOf(geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
}

// 벽의 때 그림(surface-texture.js)을 읽는 여섯 자리의 평균. 파편은 모두 같은 자리의 벽 무늬를 쓰므로 그 자리에서, 문턱을 거친 뒤의 평균이 같아지는 값이다.
export const dirt = ['.5492, 0., 0.', '.518, .2688, 0.', '.5015, 0., 0.', '0., 0., .5189', '0., .6134, 0.', '.4878, 0., 0.'];
const plain = '.4862, .2638, .4987';
/** 읽지 않는 법선 그림의 요철이 줄이던 햇빛의 평균. */
const bump = '.96';

const vertexHead = `uniform float tall, pieceLong; uniform float roughness; uniform sampler2D dfgLUT; varying vec2 nearness; varying vec4 pieceSky, pieceGlint, pieceTone; varying vec3 pieceEmber;
  #ifdef PIECE_GLASS
    varying vec3 pieceMirror;
  #endif
  #ifdef USE_ENVMAP
    uniform samplerCube envMap; uniform mat3 envMapRotation; uniform float envMapIntensity;
  #endif
  #ifdef USE_MAP
    uniform sampler2D map;
  #endif
  #ifdef USE_ROUGHNESSMAP
    uniform sampler2D roughnessMap;
  #endif
  #ifdef USE_EMISSIVEMAP
    uniform sampler2D emissiveMap;
  #endif
  ${stageGlsl}
`;
/** 인스턴스 묶음의 한 줄이 단계를 정하는 식. */
const rowNearness = `#ifdef USE_INSTANCING
    nearness = stageAt(pieceLong * max(length(instanceMatrix[0].xyz), max(length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz))), (modelViewMatrix * instanceMatrix[3]).xyz);
  #else
    nearness = vec2(2.);
  #endif`;
/** 바닥에 누운 외벽 조각(ruin-rubble.js 의 `layGeo`)은 폭이 달라도 도형 하나를 쓴다. 가로 좌표가 -1 아래인 것이 그 표시이고, 창 한 칸이 2.4m이므로 자리의 가로 배율에서 칸 수를 읽는다. */
const laidUv = `vec2 pieceUv = uv;
  #ifdef USE_INSTANCING
    if (uv.x < -.5) pieceUv.x = (-1. - uv.x) * clamp(floor(length(instanceMatrix[0].xyz) / 2.4 + .5), 1., 3.);
  #endif
  #define uv pieceUv
  #include <uv_vertex>
  #undef uv`;
const vertexTail = (lod, near) => `#include <fog_vertex>
  ${near}
  // 하늘빛과 거칠기, 비친 하늘과 반사 표의 앞값, 그림의 평균색과 반사 표의 뒷값, 불빛의 평균색.
  pieceSky = vec4(0., 0., 0., 1.); pieceGlint = vec4(0.); pieceTone = vec4(1., 1., 1., 0.); pieceEmber = vec3(1.);
  if (nearness.x < 1.) {
    // 가장 작은 밉맵 한 칸이 그림 전체의 평균이다.
    #ifdef USE_MAP
      pieceTone.rgb = textureLod(map, vec2(.5), 99.).rgb;
    #endif
    #ifdef USE_ROUGHNESSMAP
      pieceSky.a = textureLod(roughnessMap, vec2(.5), 99.).g;
    #endif
    #ifdef USE_EMISSIVEMAP
      pieceEmber = textureLod(emissiveMap, vec2(.5), 99.).rgb;
    #endif
    vec3 pieceFace = normalize(transformedNormal), pieceEye = normalize(mvPosition.xyz);
    float pieceRough = max(roughness * pieceSky.a, .0525);
    vec2 pieceShare = textureLod(dfgLUT, vec2(pieceRough, clamp(-dot(pieceFace, pieceEye), 0., 1.)), 0.).rg;
    pieceGlint.a = pieceShare.x; pieceTone.a = pieceShare.y;
    #ifdef USE_ENVMAP
      float pieceBlur = pieceRough * pieceRough;
      pieceSky.rgb = textureLod(envMap, envMapRotation * (vec4(pieceFace, 0.) * viewMatrix).xyz, ${lod}).rgb * envMapIntensity;
      vec3 pieceTurn = reflect(pieceEye, pieceFace), pieceBack = normalize(mix(pieceTurn, pieceFace, pieceBlur * pieceBlur));
      pieceGlint.rgb = textureLod(envMap, envMapRotation * (vec4(pieceBack, 0.) * viewMatrix).xyz, ${lod} * pieceRough * (2. - pieceRough)).rgb * envMapIntensity;
      #ifdef PIECE_GLASS
        pieceMirror = textureLod(envMap, envMapRotation * (vec4(pieceTurn, 0.) * viewMatrix).xyz, ${lod} * .154).rgb * envMapIntensity;
      #endif
    #endif
  }`;

const fragmentHead = `varying vec2 nearness; varying vec4 pieceSky, pieceGlint, pieceTone; varying vec3 pieceEmber;
  #ifdef PIECE_GLASS
    varying vec3 pieceMirror;
  #endif
`;
// 여유 안에서는 두 값을 섞는다. 0 과 1 의 바깥에서는 한쪽만 읽는다.
const fragmentReads = `
  // 벽 그림의 유리는 벽보다 매끈하다. 1이면 유리이고 0이면 벽이다. 매끈한 면의 반사 몫은 표 없이도 셈할 수 있다.
  float pieceSlick(float rough) { return clamp(1. - rough / max(.0525, roughness * pieceSky.a), 0., 1.); }
  vec4 pieceShare(vec2 at) {
    float edge = pow(1. - at.y, 5.);
    vec4 mean = mix(vec4(pieceGlint.a, pieceTone.a, 0., 1.), vec4(1. - edge, edge, 0., 1.), pieceSlick(at.x));
    return nearness.x <= 0. ? mean : mix(mean, texture2D(dfgLUT, at), min(1., nearness.x));
  }
  vec4 pieceRead(sampler2D from, vec2 at, vec4 mean) { return nearness.x <= 0. ? mean : mix(mean, texture2D(from, at), min(1., nearness.x)); }
  #ifdef USE_MAP
    vec4 pieceMap(vec2 at, vec2 dx, vec2 dy) { return nearness.y <= 0. ? vec4(pieceTone.rgb, 1.) : mix(vec4(pieceTone.rgb, 1.), textureGrad(map, at, dx, dy), min(1., nearness.y)); }
  #endif
`;
const reads = {
  map_fragment: `#ifdef USE_MAP
    diffuseColor *= pieceMap(vMapUv, dFdx(vMapUv), dFdy(vMapUv));
  #endif`,
  roughnessmap_fragment: `float roughnessFactor = roughness;
  #ifdef USE_ROUGHNESSMAP
    roughnessFactor *= pieceRead(roughnessMap, vRoughnessMapUv, vec4(pieceSky.a)).g;
  #endif`,
  emissivemap_fragment: `#ifdef USE_EMISSIVEMAP
    totalEmissiveRadiance *= pieceRead(emissiveMap, vEmissiveMapUv, vec4(pieceEmber, 1.)).rgb;
  #endif`,
  normal_fragment_maps: `vec3 pieceFlat = normal;
  if (nearness.x > 0.) {
    #include <normal_fragment_maps>
    normal = normalize(mix(pieceFlat, normal, min(1., nearness.x)));
  }`,
  lights_fragment_maps: `#ifdef USE_NORMALMAP
    reflectedLight.directDiffuse *= mix(${bump}, 1., clamp(nearness.x, 0., 1.));
  #endif
  if (nearness.x > 0.) {
    #include <lights_fragment_maps>
  }
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
    if (nearness.x < 1.) {
      iblIrradiance = mix(PI * pieceSky.rgb, iblIrradiance, max(0., nearness.x));
      vec3 pieceBack = pieceGlint.rgb;
      #ifdef PIECE_GLASS
        pieceBack = mix(pieceBack, pieceMirror, pieceSlick(material.roughness));
      #endif
      radiance = mix(pieceBack, radiance, max(0., nearness.x));
    }
  #endif`,
};
const swap = (text, from, to) => { if (!text.includes(from)) throw new Error('파편의 셰이더에서 바꿀 자리가 없습니다: ' + from); return text.replaceAll(from, to); };
/** 그림자를 네 번 읽는 식(world-real/shadow-filter.js)을 멀리서 한 번으로 줄인다. */
function shadowOnce() {
  const chunk = T.ShaderChunk.shadowmap_pars_fragment, sum = /shadow = lowWeight\.x[\s\S]*?SHADOW_TAP\( high \);/;
  if (!sum.test(chunk)) throw new Error('파편의 셰이더에서 그림자를 읽는 식을 찾지 못했습니다');
  return chunk.replace(sum, whole => `if (nearness.x <= 0.) shadow = SHADOW_TAP( shadowCoord.xy );
        else {
          ${whole}
          if (nearness.x < 1.) shadow = mix( SHADOW_TAP( shadowCoord.xy ), shadow, nearness.x );
        }`);
}

/** 원래 재질의 처리를 마친 셰이더에 단계를 넣는다. `near` 는 정점에서 `nearness` 를 정하는 식이다. */
export function pieceStages(material, shader, near = rowNearness) {
  const glass = shader.fragmentShader.includes('wallDetail') ? '#define PIECE_GLASS\n' : '';
  Object.assign(shader.uniforms, { tall, pieceLong: pieces.get(material) ?? { value: 1 }, stageEdges: stages.blast.edges });
  shader.vertexShader = glass + vertexHead + swap(swap(shader.vertexShader, '#include <uv_vertex>', laidUv), '#include <fog_vertex>', vertexTail((shader.envMapMaxLod ?? 8).toFixed(1), near));
  let text = shader.fragmentShader;
  for (const name in reads) text = text.replace(`#include <${name}>`, reads[name]);
  const spots = text.split('texture2D(wallDetail, ').length - 1;
  let at = 0;
  // 괄호가 닫히는 자리까지가 읽는 자리다. 자리마다 그 문턱에 맞는 평균을 넘긴다.
  for (let from = text.indexOf('texture2D(wallDetail, '); from >= 0; from = text.indexOf('texture2D(wallDetail, ')) {
    let end = from + 'texture2D('.length;
    for (let open = 1; open; end++) open += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0;
    text = text.slice(0, from) + 'pieceRead(' + text.slice(from + 'texture2D('.length, end - 1) + `, vec4(${spots === dirt.length ? dirt[at] : plain}, 1.))` + text.slice(end);
    at++;
  }
  text = text.replaceAll('textureGrad(map, ', 'pieceMap(').replace('#include <lights_fragment_begin>', swap(T.ShaderChunk.lights_fragment_begin, 'texture2D( dfgLUT, vec2( material.roughness, dotNVms ) )', 'pieceShare( vec2( material.roughness, dotNVms ) )'));
  text = swap(text, '#include <shadowmap_pars_fragment>', shadowOnce());
  shader.fragmentShader = glass + fragmentHead + swap(text, 'void main() {', fragmentReads + 'void main() {');
}
