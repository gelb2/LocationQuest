import * as THREE from 'three';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../scene.js';

export function createSpawnView() {
  const view = new THREE.Frustum(), matrix = new THREE.Matrix4(), ball = new THREE.Sphere(), sight = new THREE.Vector3();
  function updateView() { view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  let aheadX = 0, aheadZ = 1, spread = 1;
  /** 12m 조각이 화면의 좌우 폭 안에 드는지. 조각의 반지름과 적의 크기만큼 여유를 둔다. */
  function seen(x, z) {
    const dx = x - camera.position.x, dz = z - camera.position.z;
    return Math.abs(dx * aheadZ - dz * aheadX) - (dx * aheadX + dz * aheadZ) * spread < 14 * Math.hypot(1, spread);
  }
  /** 자리를 찾지 않는 프레임에, 다음 시야선이 지날 땅을 미리 재 둔다. 시야선은 화면 안의 자리에만 잰다. */
  function readyLand() {
    const { elements } = camera.matrixWorldInverse, long = Math.hypot(elements[2], elements[10]) || 1;
    aheadX = -elements[2] / long; aheadZ = -elements[10] / long; spread = 1 / camera.projectionMatrix.elements[0];
    field.readyLand?.(tankRoot.position, Math.atan2(aheadX, aheadZ), seen);
  }
  function outside(x, y, z, radius, hidden = false) {
    ball.center.set(x, y, z); ball.radius = radius;
    if (!view.intersectsSphere(ball)) return true;
    if (!hidden) return false;
    sight.copy(ball.center).sub(camera.position);
    const reach = sight.length();
    return field.march(camera.position, sight.multiplyScalar(1 / reach), reach - radius, 3, 1) < Infinity;
  }
  return { updateView, readyLand, outside };
}
