// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 목표를 지도 안에 붙들고, 눈을 지붕과 땅 위로 올린다.
import * as THREE from 'three';
import { besideReach } from './roof-sight.js';

/** 지도를 끌 때 목표가 벗어나지 않게 한다. `board` 는 판으로 만든 지도, `free` 는 구역 밖으로 이어지는 지도다. */
export function holdTarget({ orbit, overview, board, free, ground, lower, upper }) {
  const clamped = new THREE.Vector3();
  return () => {
    // A map of tiles goes on past the region it opened with. Only the height of the aim is held there.
    if (board && orbit.object === overview) {
      // A finite board can disappear entirely after a pan. Keep an inset
      // that shrinks with the visible area so the edges remain reachable.
      const half = board.base.w;
      const limit = half - Math.min(half * .6, Math.min(overview.top, overview.right) / (2 * overview.zoom));
      const dx = orbit.target.x - board.center.x, dz = orbit.target.z - board.center.z;
      clamped.set(THREE.MathUtils.clamp(dx, -limit, limit) - dx, 0, THREE.MathUtils.clamp(dz, -limit, limit) - dz);
    } else if (board) clamped.set(0, 0, 0);
    else if (free) {
      const floor = ground(orbit.target.x, orbit.target.z);
      clamped.set(0, Math.min(Math.max(orbit.target.y, floor - 3), floor + 260) - orbit.target.y, 0);
    } else clamped.copy(orbit.target).clamp(lower, upper).sub(orbit.target);
    orbit.target.add(clamped);
    orbit.object.position.add(clamped);
  };
}

/** 가까이 볼 때 눈이 지붕에 가리거나 땅에 묻히지 않게 한다. */
export function clearEye({ orbit, close, ground, hidden }) {
  return () => {
    const { position } = close;
    const reach = position.clone().sub(orbit.target);
    for (let lift = 0; lift < 26 && hidden(position, orbit.target); lift += 1) position.y += 1;
    if (hidden(position, orbit.target)) {
      for (let part = 1; part > .25; part -= .05) {
        position.copy(orbit.target).addScaledVector(reach, part);
        if (!hidden(position, orbit.target)) break;
      }
    }
    position.y = Math.max(position.y, ground(position.x, position.z) + (position.distanceTo(orbit.target) < besideReach ? 1.5 : 3));
  };
}
