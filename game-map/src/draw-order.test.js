// 정본: [가려진 면을 칠하지 않는다](../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshStandardMaterial } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';
import { solidOf } from './world-real/cover-split.js';
import { drawRank, farRank, groundRank, opaqueOrder } from './world-real/draw-order.js';
import { instanceDither, patchMaterial } from './world-real/lod.js';

const item = (material, more) => ({ groupOrder: 0, renderOrder: 0, materialVariant: 0, z: 0, id: 0, material, ...more });

test('화소를 버리는 재질은 버리지 않는 면 뒤에, 땅과 먼 땅은 그 뒤에 그린다', () => {
  const far = new MeshStandardMaterial(), ground = new MeshStandardMaterial(), leaves = new MeshStandardMaterial({ alphaTest: .4 }), crowd = new MeshStandardMaterial(), plain = new MeshStandardMaterial();
  far.userData.drawRank = farRank; ground.userData.drawRank = groundRank;
  instanceDither(crowd);
  const sorted = [far, ground, leaves, crowd, plain].map(material => item(material)).sort(opaqueOrder).map(each => each.material);
  assert.deepEqual(sorted, [plain, leaves, crowd, ground, far]);
});

test('옅어질 수 있는 건물은 뒤로, 버리는 명령을 뺀 쌍둥이는 앞으로 간다', () => {
  const material = new MeshStandardMaterial(), cover = cameraOcclusion(new MeshStandardMaterial());
  assert.equal(drawRank(material), 0);
  cover.prepare([material]);
  assert.equal(drawRank(material), 1, '셰이더를 고친 뒤 다시 정한다');
  assert.equal(drawRank(solidOf(material)), 0);
  assert.equal(drawRank(material), 1);
});

test('셰이더를 고쳐도 버리지 않으면 앞에 그대로 두고, 고치지 않은 재질의 차례는 다시 정하지 않는다', () => {
  const material = new MeshStandardMaterial();
  patchMaterial(material, 'reach', () => {});
  assert.equal(drawRank(material), 0);
  let asked = 0;
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => { asked++; return key(); };
  for (let i = 0; i < 5; i++) drawRank(material);
  assert.equal(asked, 0);
  material.needsUpdate = true;
  drawRank(material);
  assert.equal(asked, 1);
});

test('묶음과 물체의 정한 차례가 먼저이고, 나머지는 three.js 의 차례와 같다', () => {
  const cut = new MeshStandardMaterial({ alphaTest: .4 }), plain = new MeshStandardMaterial();
  assert.ok(opaqueOrder(item(cut, { renderOrder: -20 }), item(plain)) < 0);
  assert.ok(opaqueOrder(item(cut, { groupOrder: -1 }), item(plain)) < 0);
  assert.ok(opaqueOrder(item(plain, { z: 1 }), item(plain, { z: 2 })) < 0);
  assert.ok(opaqueOrder(item(plain, { z: 1, id: 1 }), item(plain, { z: 1, id: 2 })) < 0);
});
