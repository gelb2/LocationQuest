// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 지도에 들고 나는 묶음이 지금의 해 그림자 지도에 걸치는지 본다. 멀리서 들고 나는 조각은 그림자 지도를 바꾸지 않는다.
import { Frustum, Matrix4, Sphere } from 'three';

const frustum = new Frustum(), view = new Matrix4(), ball = new Sphere();
let lamp, found = false;

/** 도형의 경계를 아직 모르는 것은 걸치는 것으로 친다. */
function look(mesh) {
  if (found || !mesh.isMesh || !mesh.castShadow || !mesh.layers.test(lamp.layers)) return;
  const bound = mesh.isInstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere;
  found = !bound || bound.radius < 0 || frustum.intersectsSphere(ball.copy(bound).applyMatrix4(mesh.matrixWorld));
}
/** `root` 안에 해의 카메라 `camera` 에 드는 그림자가 있는가. 월드 행렬은 부르는 쪽이 맞춰 둔다. 전투 중에는 새 객체를 만들지 않는다. */
export function castsInto(root, camera) {
  lamp = camera; found = false;
  frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  root.traverse(look);
  return found;
}
/** `root` 가 지도에 들거나 지도에서 빠진다. 해 `sun` 의 지금 그림자 지도에 드는 것이 있을 때만 지도를 다시 그린다. 지도를 나눠 그리는 동안(shadow-steps.js)에는 새 지도의 자리가 다르므로 늘 다시 그린다. */
export function recast(renderer, sun, root) {
  if (sun.userData.casting || castsInto(root, sun.shadow.camera)) renderer.shadowMap.needsUpdate = true;
}
