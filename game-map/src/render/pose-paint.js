// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 따로 움직이는 무리의 행렬을 표 하나에 적고 버텍스 셰이더가 정점을 옮긴다. 내 전차(player-near.js)가 쓴다.
import * as T from 'three';

/** 표 한 줄의 텍셀. 앞의 셋은 3×4 행렬이고 넷째는 그 무리의 값 네 개다. */
export const poseTexels = 4;
export function poseSheet(rows) {
  const table = new Float32Array(rows * poseTexels * 4);
  return { table, poses: new T.DataTexture(table, poseTexels, rows, T.RGBAFormat, T.FloatType) };
}

// 정점의 `bone` 이 표의 줄이다. 넷째 텍셀의 앞 둘(poseD.xy)은 왼쪽과 오른쪽 궤도가 구른 거리다.
const head = `
uniform highp sampler2D poses;
attribute float bone;
vec4 poseA, poseB, poseC, poseD;
void takePose( float at ) {
  int line = int( at + 0.5 );
  poseA = texelFetch( poses, ivec2( 0, line ), 0 ); poseB = texelFetch( poses, ivec2( 1, line ), 0 );
  poseC = texelFetch( poses, ivec2( 2, line ), 0 ); poseD = texelFetch( poses, ivec2( 3, line ), 0 );
}
vec3 posed( vec3 p ) { return vec3( dot( poseA, vec4( p, 1.0 ) ), dot( poseB, vec4( p, 1.0 ) ), dot( poseC, vec4( p, 1.0 ) ) ); }
vec3 turned( vec3 n ) { return vec3( dot( poseA.xyz, n ), dot( poseB.xyz, n ), dot( poseC.xyz, n ) ); }
`;
export function swap(text, from, to) {
  if (!text.includes(from)) throw new Error('자세 표를 읽는 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + from);
  return text.replace(from, () => to);
}
/** 재질의 셰이더가 표를 따르게 한다. `key` 는 셰이더의 이름, `edit` 는 그 재질에만 드는 고침이다. */
export function posePaint(material, poses, key, { edit } = {}) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.poses = { value: poses };
    // 바퀴는 차체의 구른 거리로 돈다.
    let text = shader.vertexShader.replace('#define ROLLED vec3( 0.0 )', '#define ROLLED poseD.xyz');
    text = swap(text, 'void main() {', 'void main() {\n\ttakePose( bone );');
    text = text.replace(/#include <beginnormal_vertex>(\s*roll\( objectNormal, false \);)?/, '$&\n\tobjectNormal = turned( objectNormal );')
      .replace(/#include <begin_vertex>(\s*roll\( transformed, true \);)?/, '$&\n\ttransformed = posed( transformed );');
    shader.vertexShader = head + text;
    edit?.(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
