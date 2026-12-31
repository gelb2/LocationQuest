// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 칸과 물건이 카메라의 시야에 드는지 견준다. 매 장이 아니라 카메라가 조금 움직일 때마다 고르는 묶음이 함께 쓴다.
import * as THREE from 'three';
import { buildingCoverTurn } from '../shared/building-cover.js';
import { fadeSeconds } from '../shared/draw-rules.js';

/** 카메라가 이만큼(m, 라디안) 움직이면 다시 고른다. 고를 때 시야를 꼭 이만큼 넓혀 두므로 그 사이에 빠지는 것이 없다. */
export const moved = 5, turned = .14;
/** 직교 카메라는 돌 때 넓힐 각이 없어 거의 돌자마자 다시 고른다. */
const turnedFlat = .02;

/** 다시 고를 때가 됐는지 답한다: 눈이 `moved` 만큼 옮겼거나, 카메라가 `turn` 만큼 돌았거나, 시야각이 2% 달라졌다. `eye` 는 마지막으로 고른 눈의 자리다. */
export function sightWatch(turn = turned) {
  const eye = new THREE.Vector3(Infinity, 0, 0), facing = new THREE.Vector3(), heading = new THREE.Vector3(), zoomed = [0, 0];
  return {
    eye, heading,
    stale(camera, from) {
      const { elements } = camera.projectionMatrix;
      camera.getWorldDirection(facing);
      return !(from.distanceTo(eye) < moved) || facing.angleTo(heading) >= (camera.isPerspectiveCamera ? turn : turnedFlat) || Math.abs(elements[0] / zoomed[0] - 1) > .02 || Math.abs(elements[5] / zoomed[1] - 1) > .02;
    },
    /** 이 카메라로 고른다. 한 번에 멀리 옮겼으면(자리 이동, 시점 바꿈) 참이다. 그때는 앞의 단계를 잇지 않는다. */
    take(camera, from) {
      const far = !(from.distanceTo(eye) <= moved * 4), { elements } = camera.projectionMatrix;
      eye.copy(from);
      camera.getWorldDirection(heading);
      zoomed[0] = elements[0]; zoomed[1] = elements[5];
      return far;
    },
    forget() { eye.set(Infinity, 0, 0); },
  };
}

/** `turn` 과 `step` 은 다시 고르기 전까지 카메라가 돌고 옮기는 만큼이다(라디안, m). 매 장 다시 고르는 묶음은 0을 준다. */
export function cellSight(turn = turned, step = moved) {
  const frustum = new THREE.Frustum(), widened = new THREE.Matrix4(), planes = new Float64Array(24);
  return {
    /** 카메라의 시야를 다시 고르기 전까지 움직이는 만큼 넓혀 여섯 면으로 적는다. */
    aim(camera) {
      const { elements } = widened.copy(camera.projectionMatrix);
      if (camera.isPerspectiveCamera) for (const at of [0, 5]) elements[at] = 1 / Math.tan(Math.min(1.45, Math.atan(1 / elements[at]) + turn));
      frustum.setFromProjectionMatrix(widened.multiply(camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      frustum.planes.forEach(({ normal, constant }, i) => { planes[i * 4] = normal.x; planes[i * 4 + 1] = normal.y; planes[i * 4 + 2] = normal.z; planes[i * 4 + 3] = constant + step; });
    },
    /** 상자(낮은 쪽 x·y·z, 높은 쪽 x·y·z)가 넓힌 시야의 밖이면 0, 걸치면 1, 다 들면 2 다. */
    box(hull) {
      let answer = 2;
      for (let p = 0; p < 24; p += 4) {
        const x = planes[p], y = planes[p + 1], z = planes[p + 2], w = planes[p + 3];
        if (x * (x > 0 ? hull[3] : hull[0]) + y * (y > 0 ? hull[4] : hull[1]) + z * (z > 0 ? hull[5] : hull[2]) + w < 0) return 0;
        if (x * (x > 0 ? hull[0] : hull[3]) + y * (y > 0 ? hull[1] : hull[4]) + z * (z > 0 ? hull[2] : hull[5]) + w < 0) answer = 1;
      }
      return answer;
    },
    ball(x, y, z, radius) {
      for (let p = 0; p < 24; p += 4) if (planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] < -radius) return false;
      return true;
    },
  };
}

/** 고른 칸들의 가림이 그 뒤에 달라졌는지 본다. `covered(view, cell)` 은 칸이 건물에 가렸는지 답한다(shared/building-cover.js의 coveredByBuildings). */
export function coverWatch(covered) {
  const around = [];
  let turn = -1, filled = -Infinity;
  return {
    /** 새로 고르기 시작한다. */
    start(time) { around.length = 0; turn = buildingCoverTurn(); filled = time; },
    /** 고르는 칸 하나가 가렸는지 답하고 적어 둔다. */
    hides(view, cell) { around.push(cell); return cell.hidden = covered(view, cell); },
    /** 가렸던 칸이 드러났거나, 가려진 칸이 생긴 지 점묘 시간만큼 지났는가. */
    stale(view, time) {
      const now = buildingCoverTurn();
      if (now === turn) return false;
      let less = false;
      for (const cell of around) {
        const hidden = covered(view, cell);
        if (cell.hidden && !hidden) return true;
        if (hidden && !cell.hidden) less = true;
      }
      if (less) return time - filled >= fadeSeconds;
      turn = now;
      return false;
    },
  };
}

/** 점에서 상자까지의 거리의 제곱. */
export function awayFrom({ x, y, z }, hull) {
  const dx = Math.max(hull[0] - x, 0, x - hull[3]), dy = Math.max(hull[1] - y, 0, y - hull[4]), dz = Math.max(hull[2] - z, 0, z - hull[5]);
  return dx * dx + dy * dy + dz * dz;
}
