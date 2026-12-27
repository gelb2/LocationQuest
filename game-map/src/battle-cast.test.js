// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { castManyLayer, unitLayer } from './shared/unit-layers.js';
import { castShoes, thinCast } from './battle/merge.js';

test('그림자 도형에서 한 텍셀보다 좁은 부품만 빠지고 외곽은 그대로다', () => {
  const hull = new T.BoxGeometry(3, 1, 7), rail = new T.CylinderGeometry(.03, .03, 2, 8).translate(0, 1.4, 0), barrel = new T.CylinderGeometry(.09, .09, 5, 12).translate(0, .3, 5);
  const shape = mergeGeometries([hull, rail, barrel]), { count } = shape.index, bounds = new T.Box3().setFromBufferAttribute(shape.attributes.position);
  thinCast(shape);
  assert.equal(count - shape.index.count, rail.index.count);
  const used = new T.Box3(), at = new T.Vector3();
  for (const i of shape.index.array) used.expandByPoint(at.fromBufferAttribute(shape.attributes.position, i));
  assert.equal(used.max.z, bounds.max.z);
  const left = shape.index;
  assert.equal(thinCast(shape).index, left);
});

test('궤도판의 그림자는 판과 같은 자리를 따라가는 상자이고, 본 화면의 판은 그대로다', () => {
  const pod = new T.Group(), geometry = new T.TorusKnotGeometry(.2, .05), shoes = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 5);
  shoes.castShadow = true;
  shoes.layers.set(unitLayer);
  pod.add(shoes);
  const shade = castShoes(shoes);
  assert.equal(shade.parent, pod);
  assert.equal(shade.instanceMatrix, shoes.instanceMatrix);
  assert.equal(shade.geometry.index.count / 3, 12);
  shade.geometry.computeBoundingBox();
  assert.ok(shade.geometry.boundingBox.getSize(new T.Vector3()).distanceTo(geometry.boundingBox.getSize(new T.Vector3())) < 1e-6);
  assert.equal(shade.layers.mask, 1 << castManyLayer);
  assert.equal(shoes.castShadow, false);
  assert.equal(shoes.geometry, geometry);
});
