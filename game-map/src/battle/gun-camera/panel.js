// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 화면에 놓인 건카메라 칸의 자리.
import * as T from 'three';
import { boxOf } from '../../../../game-mode/src/landscape.js';

export function panel(renderer) {
  const canvas = renderer.domElement, size = new T.Vector2(), pictured = new T.Vector4();
  let across = 0, up = 0;
  let anchor = document.getElementById('battle-cam'), own = !anchor;
  if (own) {
    anchor = document.createElement('div');
    anchor.id = 'battle-cam';
    anchor.setAttribute('aria-hidden', 'true');
    anchor.style.cssText = 'position:fixed;right:24px;top:204px;width:168px;height:168px;pointer-events:none';
    document.body.append(anchor);
  }
  const phone = matchMedia('(pointer:coarse) and (max-width:767px)');
  const viewport = new T.Vector4();
  function place() {
    if (own) {
      const size = phone.matches ? '84px' : '168px';
      if (anchor.style.width !== size) anchor.style.width = anchor.style.height = size;
    }
    const { left, top, width, height } = boxOf(anchor);
    const stage = boxOf(canvas), side = Math.min(width, height);
    across = stage.width; up = stage.height;
    viewport.set(left - stage.left, stage.bottom - top - side, side, side);
  }
  const observer = new ResizeObserver(place);
  observer.observe(anchor); observer.observe(canvas);
  // FPS 표시를 켜면 크기는 그대로 자리만 내려간다. 세로줄의 높이가 바뀔 때 다시 잰다.
  if (anchor.parentElement) observer.observe(anchor.parentElement);
  window.addEventListener('resize', place);
  phone.addEventListener('change', place);
  return {
    viewport,
    /** 화면의 자리를 그림의 자리로 바꾼다. 그림은 화면에 놓인 크기보다 클 수 있다(pictureOf). */
    onPicture() {
      renderer.getSize(size);
      const x = size.x / across, y = size.y / up;
      return pictured.set(viewport.x * x, viewport.y * y, viewport.z * x, viewport.w * y);
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener('resize', place);
      phone.removeEventListener('change', place);
      if (own) anchor.remove();
    },
  };
}
