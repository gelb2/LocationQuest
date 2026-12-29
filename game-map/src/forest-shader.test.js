import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { felledPicture, makeTrees } from './world-real/vegetation.js';

test('distant tree and shadow programs emit valid decimal literals at the near transition', () => {
  const group = new THREE.Group();
  makeTrees(group, null, [], { models: [], target: null });
  const [trees] = group.children;
  for (const material of [trees.material, trees.customDepthMaterial]) {
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /nearTrees.w - \d+\.\d+/);
    assert.doesNotMatch(shader.vertexShader, /\d+\.\d+\./);
    material.dispose();
  }
  trees.geometry.dispose();
});

test('먼 나무의 네 그림을 같은 횟수로 읽고 방위와 높이의 중간에서 반반 섞는다', () => {
  const group = new THREE.Group();
  makeTrees(group, null, [], { models: [], target: null });
  const [trees] = group.children, fallen = felledPicture(null);
  const read = material => {
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
    material.onBeforeCompile(shader);
    material.dispose();
    return shader;
  };
  const { vertexShader: vertex, fragmentShader: pixel } = read(trees.material);
  for (const material of [trees.customDepthMaterial, fallen]) assert.doesNotMatch(read(material).vertexShader, /betweenViews/);
  trees.geometry.dispose();
  assert.match(vertex, /if \(!treeMirror\) \{\s+vec2 betweenViews = fract\(treeUv\.zw\);/);
  assert.doesNotMatch(pixel, /betweenViews/);
  assert.match(pixel, /high < 2;/);
  assert.equal(pixel.match(/texture2D\(treePictures,/g).length, 2);
  assert.match(pixel, /nextColumn = mod\(column \+ 1\., 8\.\)/);
  const [, amount] = vertex.match(/treeUv\.zw \+= (\.\d+) \* betweenViews \* \(1\. - betweenViews\) \* \(2\. \* betweenViews - 1\.\);/);
  const [, rowMax, sideMax] = vertex.match(/min\(treeUv\.zw, vec2\(([\d.]+), ([\d.]+)\)\)/);
  // 꼭짓점에서 넘기는 비율을 대조한다. 선형 보간보다 가파른 곳은 중간이고 최대 기울기는 1.32다.
  const weight = t => t + Number(amount) * t * (1 - t) * (2 * t - 1);
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6);
  [0, .19, .5, .81, 1].forEach((expected, i) => close(weight(i / 4), expected));
  for (let i = 1; i <= 1024; i++) {
    const t = i / 1024, change = weight(t) - weight(t - 1 / 1024);
    assert.ok(change > 0 && change <= 1.32 / 1024);
    close(weight(t) + weight(1 - t), 1);
  }
  // 방위 7→0과 높이 0→1→2에서 같은 칸의 몫이 이어지고 마지막 행 다음의 수종은 읽지 않는다.
  const at = (x, max) => Math.fround(Math.min(Number(max), Math.floor(x) + weight(x % 1)));
  for (let side = 1; side <= 8; side++) {
    const left = at(side - 1e-6, sideMax), right = at(side % 8 + 1e-6, sideMax);
    assert.equal((Math.floor(left) + 1) % 8, Math.floor(right));
    assert.ok(Math.abs(left % 1 - (1 - right % 1)) < .00002);
  }
  close(at(1 - 1e-6, rowMax), at(1 + 1e-6, rowMax));
  assert.ok(at(1.999, rowMax) < 2 && at(1.999, rowMax) >= 1.9989);
});

test('모형이 다 나타난 나무의 그림은 화면에서만 접고 그림자는 그대로 드리운다', () => {
  const group = new THREE.Group();
  makeTrees(group, null, [], { models: [], target: null });
  const [trees] = group.children, read = material => {
    const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <map_fragment>\n#include <alphatest_fragment>' };
    material.onBeforeCompile(shader);
    material.dispose();
    return shader.vertexShader;
  };
  const drawn = read(trees.material), shade = read(trees.customDepthMaterial);
  assert.match(drawn, /lodDither <= -2\.\) gl_Position = vec4\(2\., 2\., 2\., 1\.\);/);
  assert.ok(drawn.indexOf('attribute float lodDither;') < drawn.indexOf('lodDither <= -2.'), '쓰기 전에 선언한다');
  assert.ok(drawn.lastIndexOf('gl_Position = projectionMatrix') < drawn.indexOf('lodDither <= -2.'), '자리를 정한 뒤에 접는다');
  assert.doesNotMatch(shade, /lodDither <=|treeEnd/);
  // 쓰러뜨린 나무(-3)는 그림과 그림자가 함께 땅속으로 간다.
  for (const text of [drawn, shade]) assert.ok(text.indexOf('attribute float lodDither;') < text.indexOf('lodDither < -2.5 ? -1e5 : position.y'));
  trees.geometry.dispose();
});

test('꼭짓점 넷의 값으로 만든 행렬과 네 귀는 인스턴스로 그리던 판과 같고, 가까운 모형도 같은 자리에 선다', () => {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial(), row = { x: 312.25, y: 41.5, z: -77.125, spread: 4.5, height: 11.25, turn: 5.41, variant: 1, tint: '#ffffff' };
  const trees = makeTrees(group, null, [row], { models: [box, box].map(() => ({ wood: box.clone(), leaves: box.clone() })), barks: [material, material.clone()], leaves: [material.clone(), material.clone()], target: null, weather: { points: new THREE.Group(), update() {} }, weatherAt: -1 });
  const far = group.getObjectByName('Distant trees'), { attributes: { position, treeShape, normal, color }, index } = far.geometry, plane = new THREE.PlaneGeometry(1, 1), half = THREE.DataUtils.fromHalfFloat;
  assert.deepEqual([...index.array], [...plane.index.array]);
  const made = new THREE.Object3D(), want = new THREE.Matrix4();
  made.position.set(row.x, row.y, row.z); made.rotation.y = row.turn; made.scale.set(row.spread, row.height, row.spread); made.updateMatrix(); want.copy(made.matrix);
  for (let v = 0; v < 4; v++) {
    // vegetation.js quadStart 의 셈을 옮긴 것.
    const [spread, height, turn, code] = [0, 1, 2, 3].map(c => half(treeShape.array[v * 4 + c])), cos = Math.cos(turn) * spread, sin = Math.sin(turn) * spread;
    assert.equal(Math.floor(code / 4), row.variant);
    assert.deepEqual([(code & 1) - .5, .5 - (code >> 1 & 1), 0], [plane.attributes.position.getX(v), plane.attributes.position.getY(v), plane.attributes.position.getZ(v)]);
    assert.deepEqual([normal.getX(v), normal.getY(v), normal.getZ(v)], [0, 0, 1]);
    assert.deepEqual([0, 1, 2, 3].map(c => half(color.array[v * 4 + c])), [1, 1, 1, 1]);
    [cos, 0, -sin, 0, 0, height, 0, 0, sin, 0, cos, 0, position.getX(v), position.getY(v), position.getZ(v), 1].forEach((value, i) => assert.ok(Math.abs(value - want.elements[i]) < .02, `행렬의 ${i}번째 값`));
  }
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(row.x, row.y + 5, row.z - 20); camera.updateMatrixWorld();
  trees.update(camera, 0);
  const near = group.children.find(mesh => mesh.name === 'Near trees' && mesh.count);
  want.elements.forEach((value, i) => assert.ok(Math.abs(near.instanceMatrix.array[i] - value) < 1e-4));
});

test('closing one tile retains the tree vertices and indices shared with later tiles', () => {
  const wood = new THREE.BoxGeometry(), leaves = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const kit = { models: [{ wood, leaves }], target: null, barks: [material], leaves: [material] };
  const first = new THREE.Group(), second = new THREE.Group();
  makeTrees(first, null, [], kit);
  const [, trunk] = first.children, position = wood.attributes.position, index = wood.index;
  keepOnGpuOnly(first);
  position.onUploadCallback();
  index.onUploadCallback();
  assert.ok(position.array && index.array);
  trunk.geometry.dispose();
  assert.equal(trunk.geometry.attributes.position, undefined);
  assert.equal(trunk.geometry.index, null);
  makeTrees(second, null, [], kit);
  const [, next] = second.children;
  assert.equal(next.geometry.attributes.position, position);
  assert.equal(next.geometry.index, index);
  assert.doesNotThrow(() => next.computeBoundingSphere());
});
