// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 이어받은 자리에서 자유모드의 화각과 한계로 옮기고, 골목에서 물러난 카메라를 땅에서 보던 모습에서 위에서 보는 모습으로 바꾼다.
import { MathUtils } from 'three';
import { pace } from './explore-zoom.js';

const { clamp, lerp, smootherstep } = MathUtils;

/** `lens()` 는 자유모드의 화각, `rising(share)` 는 위에서 보는 모습의 몫이 바뀔 때마다 부른다. */
export function handOver({ close, reduced, lens, rising }) {
  let from, began, part = 1, climbing = false;
  function put() {
    close.fov = lerp(from.fov, lens(), part);
    close.zoom = lerp(from.zoom, 1, part);
    close.updateProjectionMatrix();
    if (!climbing) return;
    if (part < 1) close.userData.mapShare = part; else delete close.userData.mapShare;
    rising?.(part);
    climbing = part < 1;
  }
  function start(taken) {
    from = { fov: close.fov, zoom: close.zoom, ...taken };
    began = undefined;
    part = reduced ? 1 : 0;
    put();
  }
  return {
    /** 전투나 비행에서 받은 화각과 한계(`far` m, `lean` 라디안)에서 시작한다. */
    take(taken) { climbing = false; start(taken); },
    /** 골목에서 물러나 위에서 보는 모습으로 바꾸기 시작한다. */
    climb(taken) { climbing = true; start(taken); },
    /** 다른 구도로 옮긴다. */
    stop() { from = undefined; part = 1; climbing = false; delete close.userData.mapShare; },
    /** 옮기는 동안 한 장씩 나아간다. 나아갔으면 참이다. */
    step(now) {
      if (part >= 1) return false;
      began ??= now;
      part = smootherstep(clamp((now - began) / pace.settle, 0, 1), 0, 1);
      put();
      return true;
    },
    /** 옮기는 중인지. */
    get busy() { return part < 1; },
    /** 이어받은 한계에서 자유모드의 한계(`rule`)로 옮겨 가는 값. */
    far: rule => part < 1 && from.far > rule ? lerp(from.far, rule, part) : rule,
    lean: rule => part < 1 && from.lean > rule ? lerp(from.lean, rule, part) : rule,
  };
}
