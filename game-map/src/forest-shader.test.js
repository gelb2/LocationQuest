import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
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
