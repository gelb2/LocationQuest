import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { leafPictures, twigPictures } from './world-real/tree-model.js';
import { crownBakeMaterial, makeTrees } from './world-real/vegetation.js';

function bakeShader(bare) {
  // 실제 색과 윤곽 그림을 만드는 경로를 쓰되 Node에서는 붓질만 생략한다.
  const saved = globalThis.document;
  const brush = {
    fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {},
    bezierCurveTo() {}, fill() {}, stroke() {}, lineTo() {}, drawImage() {},
  };
  let textures;
  try {
    globalThis.document = { createElement: () => ({ getContext: () => brush }) };
    textures = bare ? twigPictures() : leafPictures();
  } finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
  const material = crownBakeMaterial(textures, bare);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.basic;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(material.alphaTest, .42);
  assert.equal(material.map, textures.map);
  assert.equal(material.alphaMap, textures.alphaMap);
  assert.ok(material.map.isCanvasTexture && material.alphaMap.isCanvasTexture);
  assert.equal(material.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(material.alphaMap.colorSpace, THREE.NoColorSpace);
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
  assert.match(leaf.vertexShader, /mix\(\.42, 1\.41, smoothstep\(-\.4, \.8, clumpUp\)\)/);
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

test('세 높이와 여덟 방위에서 잎의 색과 윤곽을 같은 편향으로 한 번씩 읽는다', () => {
  const { fragmentShader: shader } = bakeShader(false);
  assert.match(shader, /uniform float bakeLeaves;/);
  assert.doesNotMatch(shader, /viewMatrix|#include <(alpha)?map_fragment>/);
  assert.equal(shader.match(/texture2D\(map,/g).length, 1);
  assert.equal(shader.match(/texture2D\(alphaMap,/g).length, 1);
  assert.match(shader, /#ifdef USE_MAP\s+vec4 sampleLeaf = texture2D\(map, vMapUv, -0\.85 \* bakeLeaves\);\s+diffuseColor \*= sampleLeaf;\s+#endif/);
  assert.match(shader, /#ifdef USE_ALPHAMAP\s+diffuseColor\.a \*= texture2D\(alphaMap, vAlphaMapUv, -0\.85 \* bakeLeaves\)\.g;/);
  assert.ok(shader.indexOf('diffuseColor *= sampleLeaf') < shader.indexOf('texture2D(alphaMap'));
});

test('잎은 알파 0.58부터 남기고 겨울 맨가지는 0.42부터 원래 밝기로 남긴다', () => {
  const leaf = bakeShader(false), twig = bakeShader(true);
  const [cut, low, high, start, end] = leaf.fragmentShader.match(
    /if \(diffuseColor\.a < ([\d.]+) \* bakeLeaves\) discard;\s+diffuseColor\.g \*= mix\(1\., mix\(([\d.]+), ([\d.]+), smoothstep\(([\d.]+), ([\d.]+), diffuseColor\.a\)\), bakeLeaves\);\s+#endif\s+#include <alphatest_fragment>/,
  ).slice(1).map(Number);
  assert.deepEqual([cut, low, high, start, end], [.58, .38, 1.5, .57, .97]);
  const gain = ({ uniforms }, alpha) => {
    const leaves = uniforms.bakeLeaves.value;
    if (alpha < cut * leaves || alpha < .42) return 0;
    return THREE.MathUtils.lerp(1, THREE.MathUtils.lerp(low, high, THREE.MathUtils.smoothstep(alpha, start, end)), leaves);
  };
  assert.equal(gain(leaf, .5799), 0);
  assert.ok(gain(leaf, .58) > .38 && gain(leaf, .58) < .39);
  assert.ok(Math.abs(gain(leaf, .77) - .94) < 1e-6);
  assert.equal(gain(leaf, .97), 1.5);
  assert.equal(gain(twig, .4199), 0);
  for (const alpha of [.42, .57, .58, .77, 1]) assert.equal(gain(twig, alpha), 1);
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
    assert.doesNotMatch(shader.vertexShader + shader.fragmentShader, /bakeLeaves|clumpLight|sampleLeaf/);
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
