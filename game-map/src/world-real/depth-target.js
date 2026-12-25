// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import { Vector2 } from 'three';

const framebuffers = new WeakMap(), corner = new Vector2();
let usable;

/** 깊이만 읽는 타깃에 색 그림을 붙이지 않는다. three.js는 타깃마다 색 그림을 만들므로 프레임버퍼를 직접 만들어 넘긴다.
 * 그리기 전에 부르고, 크기나 형식을 바꾼 뒤에도 다시 부른다. 깊이만 붙인 프레임버퍼를 받지 않는 기기는 three.js가 색까지 만든다. */
export function depthOnly(renderer, target) {
  if (usable === false) return renderer.initRenderTarget(target);
  const { depthTexture } = target, { state } = renderer, gl = renderer.getContext(), framebuffer = gl.createFramebuffer();
  Object.assign(depthTexture.image, { width: target.width, height: target.height });
  depthTexture.needsUpdate = true;
  renderer.initTexture(depthTexture);
  state.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, renderer.properties.get(depthTexture).__webglTexture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  usable ??= gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  state.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!usable) {
    gl.deleteFramebuffer(framebuffer);
    return renderer.initRenderTarget(target);
  }
  renderer.setRenderTargetFramebuffer(target, framebuffer);
  framebuffers.set(target, framebuffer);
  target.addEventListener('dispose', function free() {
    target.removeEventListener('dispose', free);
    framebuffers.delete(target);
    gl.deleteFramebuffer(framebuffer);
    depthTexture.dispose();
  });
}

/** `from`의 깊이를 `to`의 (x, y) 자리에 옮긴다. three.js의 복사처럼 끝나면 붙은 타깃이 없다. */
export function copyDepth(renderer, from, to, x = 0, y = 0) {
  const source = framebuffers.get(from), drawn = framebuffers.get(to);
  if (!source || !drawn) return renderer.copyTextureToTexture(from.depthTexture, to.depthTexture, null, corner.set(x, y));
  const { state } = renderer, gl = renderer.getContext(), { width, height } = from;
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
  state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawn);
  gl.blitFramebuffer(0, 0, width, height, x, y, x + width, y + height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
}
