import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bakeVerticalAO, batchStaticParts, chiseled, lofted, seeded } from './world-real/mesh-utils.js';
import { Parts } from './world-real/parts.js';

test('mesh-utils: a seed gives the same numbers, the foot is shaded and Parts keeps the shade', () => {
  assert.deepEqual([1, 2, 3].map(seeded(7)), [1, 2, 3].map(seeded(7)));
  const block = chiseled(1, .4, .6, 3), shade = block.attributes.color.array;
  assert.ok(Math.min(...shade) < .6 && Math.max(...shade) === 1);
  const parts = new Parts().add(bakeVerticalAO(new THREE.BoxGeometry(1, 2, 1), .5, 1), [0, 0, 0], '#ffffff');
  assert.ok(Math.min(...parts.color) < .55, 'the dark foot reaches the parts colour');
});

test('mesh-utils: a lofted tube is closed around and still parts merge into one draw', () => {
  const tube = lofted(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 4, 0)), u => .5 - u * .2, 4, 8);
  assert.equal(tube.attributes.position.count, 5 * 9);
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  for (let i = 0; i < 3; i++) group.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), material), { position: new THREE.Vector3(i, 0, 0) }));
  batchStaticParts(group);
  assert.equal(group.children.length, 1);
});
