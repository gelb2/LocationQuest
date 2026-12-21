import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, MeshStandardMaterial, Texture } from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { makeTrees } from './world-real/vegetation.js';

test('먼저 열린 조각의 업로드와 해제 뒤에도 새 조각에서 같은 나무를 그린다', () => {
  const wood = new BoxGeometry(), leaves = new BoxGeometry();
  const bark = new MeshStandardMaterial(), leaf = new MeshStandardMaterial(), texture = new Texture();
  const kit = { models: [{ wood, leaves }], barks: [bark], leaves: [leaf], target: texture };
  const rows = [{ x: 0, y: 0, z: 0, spread: 1, height: 2, turn: 0, variant: 0, tint: '#ffffff' }];
  const planted = new Group(), next = new Group();
  const older = makeTrees(planted, undefined, rows, kit);
  keepOnGpuOnly(planted);
  const original = planted.getObjectByName('Near tree trunks').geometry;
  original.attributes.position.onUploadCallback();
  const newer = makeTrees(next, undefined, rows, kit);
  const tree = next.getObjectByName('Near tree trunks');
  tree.count = 1;

  tree.computeBoundingSphere();

  assert.ok(wood.attributes.position.array);
  assert.equal(tree.geometry.attributes.position, wood.attributes.position);
  original.dispose();
  assert.equal(original.attributes.position, undefined);
  assert.equal(tree.geometry.attributes.position, wood.attributes.position);
  older.dispose();
  newer.dispose();
  wood.dispose();
  leaves.dispose();
  bark.dispose();
  leaf.dispose();
  texture.dispose();
});
