// 정본: [탱크와 적을 그리는 방법](../../../game-mode/README.md#탱크와-적을-그리는-방법)
import { Matrix3, Matrix4 } from 'three';

// 행렬 세 벌에 132개 벡터가 든다. 나머지는 원래 재질과 바퀴가 쓴다.
export const rows = 12;
const view = new Matrix4(), normal = new Matrix3();
const head = `
attribute float pieceNumber;
uniform mat4 pieceWorld[${rows}], pieceView[${rows}];
uniform mat3 pieceNormal[${rows}];
int pieceIndex;
`;
const use = `
#define modelMatrix pieceWorld[pieceIndex]
#define modelViewMatrix pieceView[pieceIndex]
#define normalMatrix pieceNormal[pieceIndex]
void main() {
  pieceIndex = int(pieceNumber);
`;

/** CPU에서 세계 좌표로 정점을 미리 옮기면 멀리서 정밀도를 잃는다. three.js가 한 메시씩 보낸 행렬을 순서대로 적는다. */
export function poses(stride = 0) {
  const world = new Float32Array(rows * 16), eye = new Float32Array(rows * 16), normals = new Float32Array(rows * 9);
  const roll = stride && new Float32Array(rows * 3);
  return {
    write(index, object, camera) {
      object.matrixWorld.toArray(world, index * 16);
      view.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld).toArray(eye, index * 16);
      normal.getNormalMatrix(view).toArray(normals, index * 9);
      if (roll && object.instanceColor) roll.set(object.instanceColor.array, index * 3);
    },
    /** 원본이 마감과 조명·차폐를 붙인 뒤 행렬과 구른 거리를 읽는 곳만 바꾼다. */
    paint(material, source) {
      const key = source.customProgramCacheKey() + (stride ? '|battle-models' : '|battle-pieces');
      material.customProgramCacheKey = () => key;
      material.onBeforeCompile = (shader, renderer) => {
        source.onBeforeCompile(shader, renderer);
        shader.uniforms.pieceWorld = { value: world };
        shader.uniforms.pieceView = { value: eye };
        shader.uniforms.pieceNormal = { value: normals };
        if (!shader.vertexShader.includes('void main() {')) throw new Error('조각의 버텍스 셰이더에서 시작점을 찾지 못했습니다.');
        let before = head, begin = use;
        if (stride) {
          shader.uniforms.pieceStride = { value: stride };
          shader.uniforms.pieceRoll = { value: roll };
          before += 'uniform int pieceStride;\nuniform vec3 pieceRoll[' + rows + '];\n';
          begin += '  pieceIndex += gl_InstanceID * pieceStride;\n';
          shader.vertexShader = shader.vertexShader.replace('#define ROLLED vec3( 0.0 )', '#define ROLLED pieceRoll[pieceIndex]');
        }
        shader.vertexShader = before + shader.vertexShader.replace('void main() {', begin);
      };
      return material;
    },
  };
}

/** 빛과 표면은 원본에서 읽는다. 프로그램과 행렬은 독립된 재질로 관리한다. */
export function separate(source, { id, uuid }) {
  return Object.create(source, { id: { value: id }, uuid: { value: uuid }, _listeners: { value: undefined, writable: true } });
}
