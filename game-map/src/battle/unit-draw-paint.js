// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 자세 표를 읽어 정점을 옮기는 재질. 색과 그림, 빛은 원래 재질의 것을 그대로 쓴다.
import * as T from 'three';
import { screenDither } from '../world-real/lod.js';
import { twin } from '../render/merge.js';
import { marks } from './unit-draw-shape.js';

// 한 줄이 한 기다. 첫 칸은 바퀴가 돈 각과 단계 전환의 정도이고, 그 뒤로 무리마다 세 칸씩 3×4 행렬이다.
const head = `
uniform highp sampler2D poses;
attribute float receives;
attribute vec2 place;
vec4 poseV, poseA, poseB, poseC;
void takePose() {
  int line = int( place.x + 0.5 ), at = 1 + 3 * ( int( receives + 0.5 ) / ${marks.bone} );
  poseV = texelFetch( poses, ivec2( 0, line ), 0 );
  poseA = texelFetch( poses, ivec2( at, line ), 0 ); poseB = texelFetch( poses, ivec2( at + 1, line ), 0 ); poseC = texelFetch( poses, ivec2( at + 2, line ), 0 );
}
vec3 posed( vec3 p ) { return vec3( dot( poseA, vec4( p, 1.0 ) ), dot( poseB, vec4( p, 1.0 ) ), dot( poseC, vec4( p, 1.0 ) ) ); }
// 깔려 우그러진 차체는 가로세로의 비율이 다르다. 여인수 행렬로 돌려야 면의 방향이 맞는다.
vec3 turned( vec3 n ) { return vec3( dot( cross( poseB.xyz, poseC.xyz ), n ), dot( cross( poseC.xyz, poseA.xyz ), n ), dot( cross( poseA.xyz, poseB.xyz ), n ) ); }
`;
function swap(text, from, to) {
  if (!text.includes(from)) throw new Error('묶어 그리는 적의 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + from);
  return text.replace(from, () => to);
}
/** 재질의 셰이더가 자세 표를 따르게 한다. `edit` 는 그 재질에만 드는 고침이다. */
function pose(material, poses, key, edit) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.poses = { value: poses };
    let text = shader.vertexShader.replace('#define ROLLED vec3( 0.0 )', '#define ROLLED vec3( poseV.x, 0.0, 0.0 )').replace('attribute float receives;', '');
    text = swap(text, 'void main() {', 'void main() {\n\ttakePose();');
    text = text.replace(/#include <beginnormal_vertex>(\s*roll\( objectNormal, false \);)?/, '$&\n\tobjectNormal = turned( objectNormal );')
      .replace(/#include <begin_vertex>(\s*roll\( transformed, true \);)?/, '$&\n\ttransformed = posed( transformed );');
    shader.vertexShader = head + text;
    edit?.(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
/** 거리 단계를 바꾸는 동안 두 단계가 화면의 점을 나눠 그린다(unit-copy.js 의 점묘와 같은 식). `place.y` 가 1 이면 들어오는 단계, -1 이면 나가는 단계다. */
function fading(shader) {
  shader.vertexShader = 'flat varying vec2 leaving;\n' + swap(shader.vertexShader, 'takePose();', 'takePose();\n\tleaving = vec2( poseV.y, place.y );');
  shader.fragmentShader = 'flat varying vec2 leaving;\n' + (shader.fragmentShader.includes('float screenDither()') ? '' : screenDither + '\n') + swap(shader.fragmentShader, '#include <alphatest_fragment>',
    '#include <alphatest_fragment>\n\tif ( leaving.y < 0.0 ? screenDither() < leaving.x : screenDither() >= leaving.x ) discard;');
}
/** 잔해의 두 재질(어두운 강철, 그을린 장갑)을 한 번에 그린다. 둘은 그림 셋만 다르고, 어느 쪽인지는 정점에 적혀 있다. */
const charring = dark => shader => {
  const { map, roughnessMap, emissiveMap } = dark, own = { map, roughnessMap, emissiveMap };
  for (const [name, value] of Object.entries(own)) shader.uniforms['dark_' + name] = { value };
  shader.vertexShader = 'flat varying float darkPart, sunPart;\n' + swap(shader.vertexShader, 'takePose();',
    `takePose();\n\tint note = int( receives + 0.5 );\n\tdarkPart = float( ( note / ${marks.dark} ) % 2 );\n\tsunPart = 1.0 - float( ( note / ${marks.sunless} ) % 2 );`);
  let text = shader.fragmentShader;
  const chunk = (name, from, to) => { text = swap(text, `#include <${name}>`, swap(T.ShaderChunk[name], from, to)); };
  for (const [name, place, at] of [['map', 'map_fragment', 'vMapUv'], ['roughnessMap', 'roughnessmap_fragment', 'vRoughnessMapUv'], ['emissiveMap', 'emissivemap_fragment', 'vEmissiveMapUv']])
    chunk(place, `texture2D( ${name}, ${at} )`, `( darkPart > 0.5 ? texture2D( dark_${name}, ${at} ) : texture2D( ${name}, ${at} ) )`);
  text = swap(text, '#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replaceAll('receiveShadow', '( receiveShadow && sunPart > 0.5 )'));
  shader.fragmentShader = 'uniform sampler2D dark_map, dark_roughnessMap, dark_emissiveMap;\nflat varying float darkPart, sunPart;\n' + text;
};
/** 줄 번호와 단계 전환의 방향을 인스턴스가 아니라 명령 안의 차례(gl_DrawID)로 읽는다. three.js 가 이 메시에 켜는 제 자리 표(USE_BATCHING)는 쓰지 않는다. */
const listed = rows => shader => {
  shader.uniforms.rowsOf = { value: rows };
  shader.vertexShader = swap(shader.vertexShader, 'attribute vec2 place;', `#undef USE_BATCHING
#if ! defined( GL_ANGLE_multi_draw )
#define gl_DrawID _gl_DrawID
uniform int _gl_DrawID;
#endif
uniform highp sampler2D rowsOf;
#define place texelFetch( rowsOf, ivec2( gl_DrawID, 0 ), 0 ).xy`);
};
const both = (...edits) => shader => { for (const edit of edits) edit?.(shader); };

/** 원래 재질마다 [평소, 단계를 바꾸는 동안] 두 재질을 한 번만 만든다. 점묘는 화소를 버리므로 바꾸는 동안에만 쓴다. */
export function unitPaints(poses, lifetime) {
  const made = new Map(), own = each => { lifetime.defer(() => each.dispose()); return each; };
  function pair(source, key, edit) {
    let paints = made.get(source);
    if (!paints) made.set(source, paints = [undefined, fading].map(fade => own(pose(twin(source), poses, `${source.customProgramCacheKey()}|unit-pose-${key}${fade ? '|fade' : ''}`, both(edit, fade)))));
    return paints;
  }
  return {
    live: source => pair(source, 'live'), wreck: ([dark, hull]) => pair(hull, 'wreck', charring(dark)),
    /** 모든 기종의 잔해를 한 번에 그리는 재질(unit-draw-wrecks.js). `rows` 는 명령의 차례마다 줄 번호를 적은 표다. */
    heap: ([dark, hull], rows, fade) => own(pose(twin(hull), poses, `${hull.customProgramCacheKey()}|unit-pose-heap${fade ? '|fade' : ''}`, both(charring(dark), listed(rows), fade ? fading : undefined))),
  };
}
