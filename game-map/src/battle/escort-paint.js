// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 자세표를 읽어 정점을 옮기는 재질. 색과 그림, 빛은 원래 재질의 것을 그대로 쓴다.
import { screenDither } from '../world-real/lod.js';

// 행렬표를 읽는 셰이더 머리. 한 줄은 3×4 행렬과 값 네 개다. 앞의 둘은 차체에서 구른 거리 왼쪽·오른쪽이고 포탑에서는 빛무리와 고리를 당기는 몫이다. 셋째는 그을음, 넷째는 단계를 바꾸는 정도이고 컨테이너에서는 노즐의 밝기다. `place` 는 표에서 읽기 시작할 줄과, 단계를 바꾸는 쪽이다.
const poseHead = `
uniform highp sampler2D poses;
attribute float bone;
attribute vec2 place;
varying float vSoot;
vec4 poseA, poseB, poseC, poseD;
void takePose( float at ) {
  int line = int( at + 0.5 );
  poseA = texelFetch( poses, ivec2( 0, line ), 0 ); poseB = texelFetch( poses, ivec2( 1, line ), 0 );
  poseC = texelFetch( poses, ivec2( 2, line ), 0 ); poseD = texelFetch( poses, ivec2( 3, line ), 0 );
  vSoot = poseD.z;
}
vec3 posed( vec3 p ) { return vec3( dot( poseA, vec4( p, 1.0 ) ), dot( poseB, vec4( p, 1.0 ) ), dot( poseC, vec4( p, 1.0 ) ) ); }
vec3 turned( vec3 n ) { return vec3( dot( poseA.xyz, n ), dot( poseB.xyz, n ), dot( poseC.xyz, n ) ); }
`;
/** 셰이더의 한 군데를 바꾼다. 찾지 못하면 멈춘다. */
export function swap(text, from, to) {
  if (!text.includes(from)) throw new Error('호위전차 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + from);
  return text.replace(from, () => to);
}
/** 재질의 셰이더가 행렬표를 따르게 한다. `edit` 는 그 재질에만 드는 고침이다. */
export function pose(material, poses, key, edit) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.poses = { value: poses };
    // 바퀴는 차체의 구른 거리로 돈다.
    let text = shader.vertexShader.replace('#define ROLLED vec3( 0.0 )', '#define ROLLED poseD.xyz');
    text = swap(text, 'void main() {', 'void main() {\n\ttakePose( place.x + bone );');
    text = text.replace(/#include <beginnormal_vertex>(\s*roll\( objectNormal, false \);)?/, '$&\n\tobjectNormal = turned( objectNormal );')
      .replace(/#include <begin_vertex>(\s*roll\( transformed, true \);)?/, '$&\n\ttransformed = posed( transformed );');
    shader.vertexShader = poseHead + text;
    edit?.(shader);
  };
  material.customProgramCacheKey = () => 'battle-escort-' + key;
  return material;
}
/** 그을음 1 이면 격파된 기체다. 검게 타고 불이 꺼진다. */
export function soot(shader) {
  shader.fragmentShader = 'varying float vSoot;\n' + swap(shader.fragmentShader, '#include <tonemapping_fragment>', 'gl_FragColor.rgb *= mix( 1.0, 0.13, vSoot );\n#include <tonemapping_fragment>');
}

/** 단계를 바꾸는 동안 두 단계가 화면의 점을 나눠 그린다(fade-paint.js 와 같은 식). `place.y` 가 1 이면 들어오는 단계, -1 이면 나가는 단계다. */
export function fading(shader) {
  shader.vertexShader = 'flat varying vec2 leaving;\n' + swap(shader.vertexShader, 'takePose( place.x + bone );', 'takePose( place.x + bone );\n\tleaving = vec2( poseD.w, place.y );');
  shader.fragmentShader = 'flat varying vec2 leaving;\n' + (shader.fragmentShader.includes('float screenDither()') ? '' : screenDither + '\n') + swap(shader.fragmentShader, '#include <alphatest_fragment>',
    '#include <alphatest_fragment>\n\tif ( leaving.y < 0.0 ? screenDither() < leaving.x : screenDither() >= leaving.x ) discard;');
}
