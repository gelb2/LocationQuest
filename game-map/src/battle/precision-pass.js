// 정본: [정밀공습](../../../design/BATTLE-CANON.md#정밀공습)
import { Quaternion, Vector3 } from 'three';
import { jetPath, jetPose } from '../../../game-mode/src/enemies/jet-path.js';

const up = new Vector3(0, 1, 0);

/** 기본 시점의 위쪽은 거의 수평이다. 통과가 보이지 않을 때만 첫 시점 앞의 빈 공간에
 * 같은 급강하를 원근 축소해 놓는다. 한 번 정한 비행은 카메라가 돌아도 따라가지 않는다. */
export function flyby(frame) {
  const center = new Vector3(), spot = new Vector3(), right = new Vector3(), forward = new Vector3();
  const yaw = new Quaternion(), inverse = new Quaternion(), pose = {}, nearby = [];
  let line, floor, scale = 1;

  function reset() {
    scale = 1;
    frame.position.set(0, 0, 0);
    frame.quaternion.identity();
    frame.scale.setScalar(1);
  }
  function original(camera) {
    let inside = 0;
    for (let p = jetPath.start; p <= jetPath.end; p += 10) {
      const y = jetPose(p, floor, 1, pose).y;
      spot.set(line.x + line.dx * p, y, line.z + line.dz * p).project(camera);
      const seen = Math.abs(spot.x) < .9 && Math.abs(spot.y) < .9 && Math.abs(spot.z) < 1;
      inside = seen ? inside + 1 : 0;
      if (inside >= 2) return true;
    }
    return false;
  }
  // 전 경로에서 지면과 지붕을 확인한다. 동체와 불꽃의 반경에 표본 사이의 거리도 더한다.
  function clear(field, dx, dz, size) {
    const radius = 22 * size, ground = field.floor ?? field.land;
    for (let p = jetPath.start; p <= jetPath.end; p += 10) {
      const x = center.x + p * dx * size, z = center.z + p * dz * size;
      const y = center.y + (jetPose(p, floor, 1, pose).y - floor) * size;
      if (ground(x, z) >= y - radius) return false;
      const houses = field.near(x, z, Math.max(4, radius), nearby);
      for (let i = 0; i < houses.length; i++) {
        const b = houses[i];
        if (b.state !== 'intact' || b.baseY + b.h < y - radius || b.baseY > y + radius) continue;
        if (field.gap(b, x, z) <= radius) return false;
      }
    }
    return true;
  }
  function open(path, height, field, tank, camera) {
    reset();
    line = path; floor = height;
    if (!camera?.isPerspectiveCamera || !field.near || original(camera)) return;
    const eye = camera.position, view = camera.matrixWorld;
    // 수평 진행 방향의 좌우와 앞뒤를 보존하되 정면일 때도 날개와 옆모습이 보이게 한다.
    right.setFromMatrixColumn(view, 0);
    forward.crossVectors(up, right);
    const along = Math.max(-.5, Math.min(.5, forward.x * line.dx + forward.z * line.dz));
    const side = (right.x * line.dx + right.z * line.dz < 0 ? -1 : 1) * Math.sqrt(1 - along * along);
    const dx = right.x * side + forward.x * along, dz = right.z * side + forward.z * along;
    yaw.setFromAxisAngle(up, Math.atan2(dx, dz) - Math.atan2(line.dx, line.dz));
    // 화면 높이의 1/4 정도로 지나간다. 경로가 막혔으면 더 가까운 빈 곳을 살피고
    // 어느 쪽도 비지 않으면 원래 위치에서 기존 시야·가림 판정을 받는다.
    const lens = camera.projectionMatrix.elements[5];
    for (let depth = Math.min(100, eye.distanceTo(tank) * .75); depth >= 5; depth *= .64) {
      const size = depth / 102;
      center.set(0, .44 * depth / lens, -depth).applyMatrix4(view);
      if (!clear(field, dx, dz, size)) continue;
      spot.subVectors(center, eye).normalize();
      if (field.march(eye, spot, center.distanceTo(eye), 1, .5) !== Infinity) continue;
      scale = size;
      break;
    }
  }
  /** 동체와 시각 효과의 시작점에 똑같이 적용한다. 원래 위치·자세와 소리의 자리는 건드리지 않는다. */
  function project(at) {
    if (scale !== 1) at.set(at.x - line.x, at.y - floor, at.z - line.z).applyQuaternion(yaw).multiplyScalar(scale).add(center);
    return at;
  }
  function place(root, at) {
    if (scale === 1) return;
    const bob = frame.position.y;
    inverse.copy(root.quaternion).invert();
    frame.position.subVectors(at, root.position).applyQuaternion(inverse);
    frame.quaternion.copy(inverse).multiply(yaw).multiply(root.quaternion);
    frame.scale.setScalar(scale);
    frame.translateY(bob * scale);
  }
  return { open, project, place, reset, get scale() { return scale; } };
}
