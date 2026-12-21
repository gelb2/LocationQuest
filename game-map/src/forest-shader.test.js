import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { makeTrees } from './world-real/vegetation.js';

test('distant tree and shadow programs emit valid decimal literals at the near transition', () => {
  const group = new THREE.Group();
  makeTrees(group, null, [], { models: [], target: null });
  const [trees] = group.children;
  for (const material of [trees.material, trees.customDepthMaterial]) {
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /nearTrees.z - \d+\.\d+/);
    assert.doesNotMatch(shader.vertexShader, /\d+\.\d+\./);
    material.dispose();
  }
  trees.geometry.dispose();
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
