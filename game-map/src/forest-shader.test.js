import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { crownBakeMaterial, makeTrees } from './world-real/vegetation.js';

function bakeShader(bare) {
  const textures = { map: new THREE.Texture(), alphaMap: new THREE.Texture() };
  const material = crownBakeMaterial(textures, bare);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.basic;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(material.alphaTest, .42);
  assert.equal(material.alphaMap, textures.alphaMap);
  const key = material.customProgramCacheKey();
  material.dispose();
  textures.map.dispose();
  textures.alphaMap.dispose();
  return { ...shader, key };
}

test('먼 나무의 잎은 모형의 위아래에 따라 밝기가 달라지고 겨울 맨가지는 그대로다', () => {
  const leaf = bakeShader(false), twig = bakeShader(true);
  assert.equal(leaf.key, twig.key);
  assert.equal(leaf.vertexShader, twig.vertexShader);
  assert.equal(leaf.fragmentShader, twig.fragmentShader);
  assert.equal(leaf.uniforms.bakeLeaves.value, 1);
  assert.equal(twig.uniforms.bakeLeaves.value, 0);
  assert.match(leaf.vertexShader, /#include <color_vertex>[\s\S]*vColor\.g \*= mix\(1\., clumpLight, bakeLeaves\)/);
  assert.match(leaf.vertexShader, /mix\(\.78, 1\.14, smoothstep\(-\.4, \.8, clumpUp\)\)/);
  assert.match(leaf.fragmentShader, /gl_FragColor\.rgb = vec3\(sqrt\(gl_FragColor\.g\), 0\., 0\.\)/);
  // 실제 모형의 배율을 적용한 법선과 비교한다. 잎을 찍는 방위는 밝기에 들어가지 않는다.
  const [, scale] = leaf.vertexShader.match(/clumpUp = normalize\(normal \* vec3\(1\., ([\d.]+), 1\.\)\)\.y/);
  const flat = Number(scale), normal = new THREE.Vector3(1, .7, -.3).normalize();
  const up = normal.clone().multiply(new THREE.Vector3(1, flat, 1)).normalize().y;
  for (let side = 0; side < 8; side++) {
    const model = new THREE.Matrix4().makeRotationY(side * Math.PI / 4).scale(new THREE.Vector3(.42, 1, .42));
    const expected = normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(model)).y;
    assert.ok(Math.abs(up - expected) < 1e-6);
  }
});

test('여덟 방위 모두 위에서 찍는 한 줄만 잎의 밉을 바꾸고 색과 맨가지는 유지한다', () => {
  const { fragmentShader: shader, uniforms } = bakeShader(false), twig = bakeShader(true);
  const [, bias, limit] = shader.match(/leafBias = (-\.\d+) \* bakeLeaves \* step\(([\d.]+), viewMatrix\[1\]\.z\)/);
  assert.match(shader, /uniform float bakeLeaves;/);
  assert.equal(shader.match(/texture2D\(alphaMap,/g).length, 1);
  assert.doesNotMatch(shader, /#include <alphamap_fragment>/);
  assert.match(shader, /#include <map_fragment>[\s\S]*texture2D\(alphaMap, vAlphaMapUv, leafBias\)\.g;[\s\S]*#include <alphatest_fragment>/);
  const camera = new THREE.OrthographicCamera(), target = new THREE.Vector3(0, .5, 0);
  for (const rise of [.08, .52, .88]) for (let side = 0; side < 8; side++) {
    const angle = side * Math.PI / 4, radius = Math.sqrt(1 - rise * rise) * 8;
    camera.position.set(Math.sin(angle) * radius, .5 + rise * 8, Math.cos(angle) * radius);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const vertical = camera.matrixWorldInverse.elements[6];
    assert.ok(Math.abs(vertical - rise) < 1e-6);
    const offset = u => vertical >= Number(limit) ? u.bakeLeaves.value * Number(bias) : 0;
    assert.equal(offset(uniforms), rise === .88 ? -.35 : 0);
    assert.ok(offset(twig.uniforms) === 0);
  }
});

test('distant tree and shadow programs emit valid decimal literals at the near transition', () => {
  const group = new THREE.Group();
  makeTrees(group, null, [], { models: [], target: null });
  const [trees] = group.children;
  for (const material of [trees.material, trees.customDepthMaterial]) {
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /nearTrees.w - \d+\.\d+/);
    assert.doesNotMatch(shader.vertexShader, /\d+\.\d+\./);
    assert.doesNotMatch(shader.vertexShader + shader.fragmentShader, /bakeLeaves|clumpLight|leafBias/);
    material.dispose();
  }
  trees.geometry.dispose();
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
