// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { sunLight } from './lighting.js';
import { mappedLighting } from './world-real/lighting.js';
import { landingShadow } from './world-real/shadow-steps.js';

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

test('하늘에서 내려온 전투는 첫 지도만 네 조각으로 나누고, 그 뒤로는 부술 때마다 한 장에 한 번만 그린다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0), descent = landingShadow(lighting.sun), { shadowMap } = renderer;
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 800 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 16 / 9, .5, 9500);
  camera.position.set(0, 14, 32); camera.lookAt(0, 2, 0); camera.updateMatrixWorld();
  assert.equal(descent.staged(true), false, '바로 연 전투는 나누지 않는다');
  descent.land();
  /** 0.2초마다 부수는 `frames` 장 가운데 서 있는 것의 그림자를 그린 장. */
  const drew = (frames, fighting) => {
    let whole = 0;
    for (let i = 0; i < frames; i++) {
      if (i % 8 === 0) shadowMap.needsUpdate = true;
      scene.updateMatrixWorld(); lighting.follow(camera, i % 2 === 0, descent.staged(fighting)); scene.updateMatrixWorld();
      let sent = 0; const { render } = shadowMap; Object.defineProperty(shadowMap, 'needsUpdate', { configurable: true, enumerable: true, get: () => due, set(value) { if (due && !value) sent++; due = value; } });
      render.call(shadowMap, [lighting.sun], scene, camera);
      if (sent) whole++;
    }
    return whole;
  };
  let due = shadowMap.needsUpdate;
  assert.equal(drew(8, true), 4, '첫 지도는 네 조각이다');
  drew(8, true);
  assert.equal(drew(80, true), 10, '그 뒤로는 0.2초에 한 장이다');
  assert.ok(drew(80, false) >= 36, '탐색은 전처럼 나눈다');
  descent.land();
  assert.ok(descent.staged(true), '다시 내려오면 첫 지도를 또 나눈다');
});
