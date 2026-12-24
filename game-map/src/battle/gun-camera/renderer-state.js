// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 본 화면이 쓰던 렌더러 상태를 적어 두었다가 그대로 돌려놓는다.
import * as T from 'three';

export function rendererState(renderer) {
  const viewport = new T.Vector4(), scissor = new T.Vector4();
  let targetBefore, faceBefore, levelBefore, scissorBefore, clearBefore, redrawBefore, shadowAutoBefore;
  let calls, triangles, points, lines;
  function save() {
    targetBefore = renderer.getRenderTarget();
    faceBefore = renderer.getActiveCubeFace(); levelBefore = renderer.getActiveMipmapLevel();
    renderer.getViewport(viewport); renderer.getScissor(scissor);
    scissorBefore = renderer.getScissorTest();
    clearBefore = renderer.autoClear;
    redrawBefore = renderer.shadowMap.needsUpdate;
    shadowAutoBefore = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    const info = renderer.info.render;
    calls = info.calls; triangles = info.triangles; points = info.points; lines = info.lines;
  }
  function restore() {
    renderer.setRenderTarget(null);
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorBefore);
    renderer.setRenderTarget(targetBefore, faceBefore, levelBefore);
    renderer.autoClear = clearBefore;
    renderer.shadowMap.needsUpdate = redrawBefore;
    renderer.shadowMap.autoUpdate = shadowAutoBefore;
    const info = renderer.info.render;
    info.calls = calls; info.triangles = triangles; info.points = points; info.lines = lines;
  }
  return { save, restore };
}
