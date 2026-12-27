// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 휠, 두 손가락, 단추로 다가가고 물러난다. 손가락이나 커서가 가리키는 곳은 화면의 그 자리에 남는다.
import { MathUtils, Vector3 } from 'three';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { pace, wheelFactor } from './explore-zoom.js';

const { clamp } = MathUtils;
/** 가리킨 곳이 보는 거리의 이 배보다 멀면 거기까지만 당긴다. 지평선 가까이를 가리켜도 한 번에 멀리 날아가지 않는다. */
const farAside = 2;

/** `surface(x, z)` 는 그 자리의 땅이나 지붕의 높이. `zooming(on)` 은 보는 곳을 옮기기 앞뒤에 부른다. `changed` 는 직교 카메라의 배율만 바뀌었을 때 부른다. */
export function approach({ canvas, orbit, reduced, surface, zooming, changed }) {
  const from = new Vector3(), way = new Vector3(), held = new Vector3(), shift = new Vector3();
  let left = 0, last;

  /** 화면의 `at` 이 가리키는 곳을 `held` 에 적는다. 다가갈 때는 거기 선 지붕이나 땅, 물러날 때는 보는 곳과 같은 높이의 자리다. */
  function point(at, inward) {
    const { object: camera, target } = orbit;
    held.copy(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    if (at) {
      const { left: x0, top: y0, width, height } = boxOf(canvas), x = (at.clientX - x0) / width * 2 - 1, y = 1 - (at.clientY - y0) / height * 2;
      if (camera.isPerspectiveCamera) way.set(x, y, .5).unproject(camera).sub(from.copy(camera.position)).normalize();
      else { from.set(x, y, -1).unproject(camera); camera.getWorldDirection(way); }
    } else {
      if (!inward || !camera.isPerspectiveCamera) return;
      camera.getWorldDirection(way);
      from.copy(camera.position);
    }
    const far = camera.position.distanceTo(target);
    let found = false, above = 0;
    if (inward && camera.isPerspectiveCamera) {
      // 고가 밑이나 처마 밑에 있는 눈은 그 지붕 밖으로 나온 다음부터 센다.
      for (let away = 0, outside = false; away < far * 6 && !found; away += clamp(away * .012, .5, 12)) {
        held.copy(from).addScaledVector(way, away);
        const below = held.y <= surface(held.x, held.z);
        found = below && outside;
        outside ||= !below;
        if (!found) above = away;
      }
      // 걸음 사이에서 지붕이나 땅을 만나는 자리를 좁힌다.
      if (found) for (let low = above, high = from.distanceTo(held), i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        held.copy(from).addScaledVector(way, middle);
        if (held.y <= surface(held.x, held.z)) high = middle; else low = middle;
      }
    } else if (way.y < -.02) {
      held.copy(from).addScaledVector(way, (target.y - from.y) / way.y);
      found = true;
    }
    if (!found) held.copy(target);
    const aside = held.distanceTo(target), most = farAside * (camera.isPerspectiveCamera ? far : (camera.right - camera.left) / camera.zoom);
    if (aside > most) held.lerpVectors(target, held, most / aside);
  }

  /** 가리킨 곳을 제자리에 두고 거리를 `factor` 로 나눈다. */
  function scale(factor) {
    const { object: camera, target } = orbit;
    let kept;
    if (camera.isPerspectiveCamera) {
      const far = way.subVectors(camera.position, target).length();
      // 이미 한계 밖이면 더 멀어지거나 가까워지지 않을 뿐 한계로 튀지 않는다.
      const next = factor > 1 ? Math.min(far, Math.max(orbit.minDistance, far / factor)) : Math.max(far, Math.min(orbit.maxDistance, far / factor));
      kept = next / far;
    } else {
      const zoom = clamp(camera.zoom * factor, orbit.minZoom, orbit.maxZoom);
      kept = camera.zoom / zoom;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    if (kept === 1) return false;
    shift.subVectors(held, target).multiplyScalar(1 - kept);
    target.add(shift);
    if (camera.isPerspectiveCamera) camera.position.copy(target).addScaledVector(way, kept);
    else camera.position.add(shift);
    zooming(true);
    orbit.update();
    zooming(false);
    changed();
    return true;
  }

  function by(factor, at, soon = reduced) {
    if (!(factor > 0) || factor === 1) return;
    // 방향을 바꾸면 남은 만큼을 버린다.
    if (left && left > 0 !== factor > 1) left = 0;
    point(at, factor > 1);
    if (soon) { left = 0; scale(factor); } else left += Math.log(factor);
  }
  const wheel = event => {
    if (!orbit.enabled) return;
    event.preventDefault();
    // OrbitControls 가 같은 휠로 한 번 더 확대하지 않게 한다. 가운데 단추로 끄는 확대만 거기에 남긴다.
    event.stopImmediatePropagation();
    by(wheelFactor(event), event);
  };
  canvas.addEventListener('wheel', wheel, { passive: false });
  return {
    by,
    /** 남은 만큼을 한 장씩 따라간다. */
    step(now) {
      const seconds = Math.min(.1, (now - (last ?? now - 16)) / 1000);
      last = now;
      if (!left) return;
      const part = Math.abs(left) < .002 ? left : left * (1 - Math.exp(-seconds / pace.follow));
      left -= part;
      if (!scale(Math.exp(part))) left = 0;
    },
    /** 다른 구도로 옮기면 남은 만큼을 버린다. */
    stop() { left = 0; },
    dispose() { canvas.removeEventListener('wheel', wheel, { passive: false }); },
  };
}
