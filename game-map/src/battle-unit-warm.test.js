// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { unitShadows } from './battle/shadow.js';
import { unitWarm } from './battle/unit-warm.js';

test('사전 그리기는 실제 인스턴스와 첫 트리스를 제출하고 실패한 뒤에도 상태를 되돌린다', () => {
  const screen = new T.WebGLRenderTarget(1280, 800, { samples: 4 });
  const geometry = new T.BoxGeometry(), material = new T.MeshStandardMaterial();
  const unit = new T.InstancedMesh(geometry, material, 7);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), draw = () => {};
  const renderer = {
    target: screen, shadowMap: { render: draw }, info: { render: { calls: 4 } },
    getRenderTarget() { return this.target; },
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget(target) { this.target = target; },
    render(scene) {
      assert.equal(scene.children[0], unit);
      assert.equal(unit.count, 1);
      assert.equal(unit.instanceMatrix.count, 7);
      assert.deepEqual(geometry.drawRange, { start: 6, count: 3 });
      assert.deepEqual([this.target.width, this.target.height, this.target.samples], [8, 8, 4]);
      this.info.render.calls = 1;
      throw new Error('그리기 실패');
    },
  };
  const warm = unitWarm(renderer, scene, screen, camera);
  assert.throws(() => warm.draw([{ object: unit, geometry, material, start: 6 }]), /그리기 실패/);
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });
  assert.equal(unit.count, 7);
  assert.equal(unit.frustumCulled, true);
  assert.equal(renderer.info.render.calls, 4);
  assert.equal(renderer.target, screen);
  assert.equal(renderer.shadowMap.render, draw);
  warm.dispose();
});

test('그림자 사전 그리기는 일반 메쉬와 인스턴스에 맞는 깊이 재질을 쓴다', () => {
  const renderer = { shadowMap: { render() {} } }, sun = new T.DirectionalLight();
  const picture = new T.WebGLRenderTarget(4, 4);
  const shadows = unitShadows(renderer, sun, new T.Group());
  const warm = shadows.warm(picture);
  const plain = warm.material(new T.Mesh());
  const many = warm.material(new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 1));
  assert.ok(plain.isMeshDepthMaterial && many.isMeshDepthMaterial);
  assert.notEqual(plain, many);
  warm.dispose();
  shadows.dispose();
  picture.dispose();
});
