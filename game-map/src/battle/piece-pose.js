// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import { Matrix3, Matrix4 } from 'three';
import { castLayer, unitLayer } from '../shared/unit-layers.js';

// three.js가 낱장에 쓰던 것처럼 배정밀도로 눈 좌표와 법선을 구한 뒤 한 번만 Float32로 바꾼다.
// 한 줄에 눈·세계·법선 행렬을 적는다. 깊이만 그릴 때는 눈 행렬 하나면 된다.
const eye = new Matrix4(), normal = new Matrix3();
export function writePose(table, row, camera, object) {
  const { data, width } = table.image, start = row * width * 4;
  eye.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld).toArray(data, start);
  if (width > 4) {
    object.matrixWorld.toArray(data, start + 16);
    normal.getNormalMatrix(eye).toArray(data, start + 32);
  }
}

const header = `
#undef USE_BATCHING
uniform highp sampler2D batchingTexture;
uniform int cutFirst;
mat4 cutView;
#define modelViewMatrix cutView
vec4 cutRead(int x, int y) { return texelFetch(batchingTexture, ivec2(x, y), 0); }
`;
const paint = `
mat4 cutWorld;
mat3 cutNormal;
#define modelMatrix cutWorld
#define normalMatrix cutNormal
`;
const begin = `void main() {
  int cutRow = cutFirst + gl_DrawID;
  cutView = mat4(cutRead(0, cutRow), cutRead(1, cutRow), cutRead(2, cutRow), cutRead(3, cutRow));
`;
const light = `
  cutWorld = mat4(cutRead(4, cutRow), cutRead(5, cutRow), cutRead(6, cutRow), cutRead(7, cutRow));
  vec4 cutA = cutRead(8, cutRow), cutB = cutRead(9, cutRow);
  cutNormal = mat3(cutA.xyz, vec3(cutA.w, cutB.xy), vec3(cutB.zw, cutRead(10, cutRow).x));
`;

/** WebGLRenderer의 BatchedMesh 경로로 정점 구간을 한 번에 보낸다. 재질마다 표의 시작 줄만 다르다. */
export function preparePass(group, table) {
  const { mesh, source } = group, { material } = mesh, depth = !source;
  const first = group.first = { value: 0 };
  group.list = [];
  mesh.name = depth ? 'Cut shadows' : 'Cut ' + source.name;
  mesh.layers.set(depth ? castLayer : unitLayer);
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false;
  mesh.receiveShadow = !depth && group.kind !== 'core';
  mesh.isBatchedMesh = true;
  mesh._colorsTexture = null;
  mesh._matricesTexture = table;
  mesh._multiDrawStarts = new Int32Array(table.image.height);
  mesh._multiDrawCounts = new Int32Array(table.image.height);
  mesh._multiDrawCounts[0] = 3;
  mesh._multiDrawCount = 1;
  // 그림자 장면의 공용 깊이 재질은 개별 행렬을 모른다.
  if (depth) material.allowOverride = false;
  const key = (source ?? material).customProgramCacheKey() + (depth ? '|cut-depth' : '|cut-color');
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    source?.onBeforeCompile(shader, renderer);
    shader.uniforms.cutFirst = first;
    if (!shader.vertexShader.includes('void main() {')) throw new Error('건물 조각의 버텍스 셰이더 시작점을 찾지 못했습니다.');
    shader.vertexShader = header + (depth ? '' : paint) + shader.vertexShader.replace('void main() {', begin + (depth ? '' : light));
  };
  return { object: mesh, geometry: mesh.geometry, material, start: 0 };
}
