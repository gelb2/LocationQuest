// 정본: [지도 전투](../../design/BATTLE-CANON.md#카메라와-화면)
// 한 걸음의 시점: 해와 카메라가 전차를 따라간다. 조준이 이 카메라로 광선을 쏘므로 조준보다 먼저 옮긴다.
import * as THREE from './compat/three.js';
import { field } from './field/hook.js';
import { late } from './late.js';
import { camera, sun } from './scene.js';
import { tankRoot } from './tank/hull.js';
import { sunOffset } from './ui/panel.js';

const lookAt = new THREE.Vector3();

export function followTank(dt) {
  sun.position.copy(tankRoot.position).add(sunOffset);
  sun.target.position.copy(tankRoot.position);
  sun.target.updateMatrixWorld();

  late.camYaw += (late.tgtYaw - late.camYaw) * Math.min(1, dt * 8);
  late.camPitch += (late.tgtPitch - late.camPitch) * Math.min(1, dt * 8);
  late.camDist += (late.tgtDist - late.camDist) * Math.min(1, dt * 8);
  const desiredLook = lookAt.copy(late.tgtLook).add(tankRoot.position);
  late.camTarget.lerp(desiredLook, Math.min(1, dt * 8));

  // Update camera transform before raycasting so 3D aim & reticles have zero 1-frame lag
  late.camShake *= Math.pow(0.015, dt);
  const sx = (Math.random() - 0.5) * late.camShake;
  const sy = (Math.random() - 0.5) * late.camShake;
  if (field.placeCamera) {
    const kick = field.kick(dt);
    field.placeCamera(camera, kick.side * Math.cos(late.camYaw), kick.up, dt);
  } else {
    const { camTarget, camDist, camYaw, camPitch } = late;
    const horizontal = Math.cos(camPitch) * camDist;
    camera.position.set(camTarget.x + Math.sin(camYaw) * horizontal + sx, camTarget.y + Math.sin(camPitch) * camDist + sy, camTarget.z + Math.cos(camYaw) * horizontal);
  }
  camera.lookAt(late.camTarget);
  camera.updateMatrixWorld();
}
