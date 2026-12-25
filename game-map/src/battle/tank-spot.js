// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 투입할 자리에 전차를 놓고 카메라를 그 뒤에 둔다.
import * as THREE from 'three';
import { behind } from './camera-motion.js';

const heading = new THREE.Vector3();

/** `aim()` 은 옮긴 값으로 카메라를 놓는다. 돌려준 함수는 `spot` 이 있으면 전차를 옮기고, `pose` 가 있으면 내려온 각도를 잇는다. */
export const tankSpot = ({ field, late, tank, aim }) => (spot, pose) => {
  if (spot) {
    // 고가를 고르는 기준 높이다. 앞 회차의 높이가 남으면 고가 밑의 길에서 투입해도 고가 위에 놓인다. 강 위의 길은 다리뿐이다.
    tank.position.y = field.water(...spot.at) === 1 ? 1e5 : field.land(...spot.at);
    field.placeTank(spot);
    late.steeringPolicy.reset();
    late.camTarget.copy(late.tgtLook).add(tank.position);
    field.redeployRoads();
    field.navigation.replan(false);
  }
  if (pose) {
    heading.set(...pose.offset).normalize();
    late.camPitch = Math.max(.36, Math.min(1.15, Math.asin(heading.y)));
    late.tgtPitch = .36;
  }
  late.camYaw = late.tgtYaw = behind(tank.rotation.y);
  aim();
};
