// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { sunLight } from './lighting.js';
import { mappedLighting } from './world-real/lighting.js';

/** 그림자 맵을 그리는 순서만 따르는 렌더러. */
function recorder() {
  const shadowMap = { needsUpdate: false, autoUpdate: false, render(lights) {
    if (!shadowMap.needsUpdate) return;
    for (const light of lights) light.shadow.updateMatrices(light);
    shadowMap.needsUpdate = false;
  } };
  // 깊이만 붙인 프레임버퍼를 만들고 옮기는 부름은 받기만 한다.
  const gl = { FRAMEBUFFER_COMPLETE: 1, createFramebuffer: () => ({}), deleteFramebuffer() {}, framebufferTexture2D() {}, drawBuffers() {}, readBuffer() {}, checkFramebufferStatus: () => 1, blitFramebuffer() {} };
  return { shadowMap, capabilities: {}, extensions: { has: () => false }, getContext: () => gl, state: { bindFramebuffer() {} }, properties: { get: () => ({}) }, initTexture() {},
    setRenderTargetFramebuffer() {}, initRenderTarget() {}, copyTextureToTexture() {}, getRenderTarget: () => null, setRenderTarget() {} };
}

test('넓은 그림자를 나눠 그리는 동안 전차 그림자를 얹는 카메라는 쓰고 있는 그림자 맵과 맞는다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0);
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 1150 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 16 / 9, .5, 9500), { shadow } = lighting.sun;
  const look = away => { camera.position.set(0, 2 + Math.sin(.36) * away, Math.cos(.36) * away); camera.lookAt(0, 2, 0); camera.updateMatrixWorld(); };
  const frame = staged => { scene.updateMatrixWorld(); lighting.follow(camera, true, staged); scene.updateMatrixWorld(); renderer.shadowMap.render([lighting.sun], scene, camera); };
  const read = new Vector3(), put = new Vector3(), reaches = new Set();
  look(34);
  frame(false);
  for (const away of [34, 120, 60, 185, 34]) {
    look(away);
    for (let step = 0; step < 12; step++) {
      frame(true);
      reaches.add(shadow.camera.right);
      for (const at of [[3, 2, 0], [-40, 0, 25]]) {
        read.set(...at).applyMatrix4(shadow.matrix);
        put.set(...at).applyMatrix4(shadow.camera.matrixWorldInverse).applyMatrix4(shadow.camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
        assert.ok(read.distanceTo(put) < 1e-6, `${away}m ${step}번째 장면: ${read.distanceTo(put).toFixed(4)}`);
      }
    }
  }
  assert.ok(reaches.size >= 3);
});
