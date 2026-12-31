// 정본: [무너진 조각의 묶음](../../../design/RENDERING-STRATEGY-CANON.md#무너진-조각의-묶음)
// 무너진 조각(battle/cut-batch.js)의 정점은 제 행렬을 표에서 읽는다. 서 있는 벽도 같은 글로 엮고 `usePiece` 로 갈라, 둘이 셰이더 하나를 함께 쓴다.
import { DataTexture, FloatType, REVISION, RGBAFormat } from 'three';
import { patchMaterial } from './lod.js';

const name = 'piece-seat', open = 'void main() {';
/** 정점의 자리를 표에서 읽는 글. three.js 의 앞머리가 선언한 세 행렬의 이름을 표에서 읽은 것으로 바꾼다. 층의 조각은 무너지며 늘고 줄어, 법선은 여인수로 옮긴다.
 * `asks` 와 `stands` 는 서 있는 벽과 함께 쓰는 글에만 든다. */
const seat = (asks, stands) => `attribute float pieceSlot;
uniform highp sampler2D piecePose;
${asks}mat4 pieceModel, pieceView;
mat3 pieceNormal;
void takePiece() {
${stands}  int at = int(pieceSlot);
  vec4 a = texelFetch(piecePose, ivec2(0, at), 0), b = texelFetch(piecePose, ivec2(1, at), 0), c = texelFetch(piecePose, ivec2(2, at), 0);
  pieceModel = mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
  mat3 turned = mat3(viewMatrix), own = mat3(pieceModel), cofactor = mat3(cross(own[1], own[2]), cross(own[2], own[0]), cross(own[0], own[1]));
  pieceView = mat4(turned * own);
  pieceView[3] = vec4(turned * (pieceModel[3].xyz - cameraPosition), 1.);
  pieceNormal = turned * cofactor * (1. / max(dot(own[0], cofactor[0]), 1e-6));
}
#define modelMatrix pieceModel
#define modelViewMatrix pieceView
#define normalMatrix pieceNormal
`;
const alone = seat('', '');
// 서 있는 벽은 three.js 가 올린 세 행렬을 셈하지 않고 그대로 옮긴다. 뒤의 곱은 원래와 같다. 칸 번호와 표는 읽지 않는다.
const both = seat('uniform bool usePiece;\n', '  if (!usePiece) { pieceModel = modelMatrix; pieceView = modelViewMatrix; pieceNormal = normalMatrix; return; }\n');
function put(text, head) {
  if (!text.includes(open)) throw new Error(`three ${REVISION}: 조각의 자리를 읽을 곳을 찾지 못했습니다`);
  return head + text.replace(open, open + '\n\ttakePiece();');
}
/** 조각만 그리는 재질의 정점 글. */
export const seated = text => put(text, alone);
/** 서 있는 벽과 조각이 셰이더를 함께 쓰는 재질인가. */
export const sharesSeat = material => material.customProgramCacheKey().includes('|' + name);
/** `source` 의 글을 다 적은 `shader` 가 자리를 표 `pose` 에서 읽게 한다. 함께 쓰는 글이 이미 있으면 이 재질의 값만 바꾼다. */
export function seatPiece(shader, pose) {
  if (shader.uniforms.usePiece) shader.uniforms.usePiece = { value: true };
  else shader.vertexShader = seated(shader.vertexShader);
  shader.uniforms.piecePose = pose;
}

/** 지도 하나가 쓰는 빈 표. `share` 에 준 재질은 처음 엮을 때부터 조각과 같은 글과 열쇠를 쓴다. 그래서 다른 처리를 붙이거나 엮기 전에 부른다. */
export function sharedSeats() {
  // 서 있는 벽은 읽지 않지만 샘플러는 비워 둘 수 없다. 형식과 거르기는 조각의 표와 같다(DataTexture 의 기본은 NearestFilter 이고 밉맵이 없다).
  const blank = new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType);
  blank.needsUpdate = true;
  return {
    share(materials) {
      for (const material of new Set(materials)) {
        if (!material || sharesSeat(material)) continue;
        patchMaterial(material, name, shader => {
          // 여럿을 한 번에 그리는 메시와 뼈대는 조각이 되지 않는다. three.js 의 열쇠가 이미 이들을 가르므로 원래 글을 둔다.
          if (shader.instancing || shader.batching || shader.skinning) return;
          shader.vertexShader = put(shader.vertexShader, both);
          shader.uniforms.usePiece = { value: false };
          shader.uniforms.piecePose = { value: blank };
        });
      }
    },
    dispose() { blank.dispose(); },
  };
}
