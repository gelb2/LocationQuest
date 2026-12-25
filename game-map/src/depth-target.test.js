// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

/** 부른 차례를 적는 WebGL과 렌더러. `whole`이 거짓이면 깊이만 붙인 프레임버퍼를 받지 않는다. */
function fake(whole) {
  const calls = [], bound = {};
  const gl = {
    FRAMEBUFFER: 'both', READ_FRAMEBUFFER: 'read', DRAW_FRAMEBUFFER: 'draw', FRAMEBUFFER_COMPLETE: 1, NONE: 0, DEPTH_BUFFER_BIT: 'depth', NEAREST: 'nearest',
    createFramebuffer: () => ({}), deleteFramebuffer: each => calls.push(['delete', each]), framebufferTexture2D: (...all) => calls.push(['attach', all[3]]),
    drawBuffers: list => calls.push(['draws', ...list]), readBuffer() {}, checkFramebufferStatus: () => whole ? 1 : 2,
    blitFramebuffer: (...all) => calls.push(['blit', bound.read, bound.draw, ...all.slice(4, 8)]),
  };
  const renderer = {
    calls, handed: new Map(), getContext: () => gl, state: { bindFramebuffer(at, each) { bound[at] = each; } }, properties: { get: texture => ({ __webglTexture: texture }) },
    initTexture: texture => calls.push(['upload', texture.image.width]), initRenderTarget: target => calls.push(['colour', target]),
    setRenderTargetFramebuffer(target, each) { this.handed.set(target, each); }, copyTextureToTexture: (...all) => calls.push(['copy', ...all]),
  };
  return renderer;
}
function target(size) {
  const made = new THREE.WebGLRenderTarget(size, size);
  made.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
  return made;
}
// 받는지는 페이지마다 한 번만 묻는다. 시험마다 모듈을 새로 연다.
const open = name => import('./world-real/depth-target.js?' + name);

test('깊이만 붙인 프레임버퍼를 넘기고, 깊이를 정한 자리에 옮기고, 타깃을 놓으면 함께 지운다', async () => {
  const { depthOnly, copyDepth } = await open('whole'), renderer = fake(true), small = target(4), large = target(8);
  for (const each of [small, large]) depthOnly(renderer, each);
  assert.deepEqual(renderer.calls, [['upload', 4], ['attach', small.depthTexture], ['draws', 0], ['upload', 8], ['attach', large.depthTexture], ['draws', 0]], '타깃 크기의 깊이만 올린다');
  copyDepth(renderer, small, large, 4, 0);
  assert.deepEqual(renderer.calls.at(-1), ['blit', renderer.handed.get(small), renderer.handed.get(large), 4, 0, 8, 4]);
  let freed = 0;
  small.depthTexture.addEventListener('dispose', () => { freed++; });
  small.dispose(); small.dispose();
  assert.equal(freed, 1);
  assert.deepEqual(renderer.calls.at(-1), ['delete', renderer.handed.get(small)]);
});

test('깊이만 붙인 프레임버퍼를 받지 않는 기기는 three.js가 만든 타깃과 복사를 쓴다', async () => {
  const { depthOnly, copyDepth } = await open('refused'), renderer = fake(false), from = target(4), to = target(4);
  for (const each of [from, to]) depthOnly(renderer, each);
  assert.deepEqual(renderer.calls.filter(([name]) => name === 'colour').map(([, each]) => each), [from, to]);
  assert.equal(renderer.handed.size, 0);
  copyDepth(renderer, from, to);
  assert.deepEqual(renderer.calls.at(-1).slice(0, 3), ['copy', from.depthTexture, to.depthTexture]);
});
