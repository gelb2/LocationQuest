// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 전투에서 화면에 하나도 들지 않는 묶음은 그리지 않는다.
import * as THREE from 'three';

export function crowdSight(crowds) {
  const frustum = new THREE.Frustum(), sightline = new THREE.Matrix4(), projection = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** 전투: 화면에 하나도 들지 않는 모형은 그리지 않는다. 이 층은 그림자 맵과 강 반사가 보지 않으므로 화면만 따진다. */
  return function inSight(camera, time) {
    projection.copy(camera.projectionMatrix);
    projection.elements[0] *= .8; projection.elements[5] *= .8;
    frustum.setFromProjectionMatrix(sightline.multiplyMatrices(projection, camera.matrixWorldInverse));
    for (const crowd of crowds) {
      if (crowd.steady) continue;
      const { mesh } = crowd;
      const { array } = mesh.instanceMatrix, { elements } = mesh.matrixWorld, ox = elements[12], oz = elements[14], bounds = mesh.geometry.boundingSphere;
      // 큰 명소는 가운데가 화면을 벗어나도 끝이 보인다.
      ball.radius = Math.max(14, bounds ? bounds.center.length() + bounds.radius + 1 : 0);
      let seen = false;
      for (let i = 0; i < crowd.drawn && !seen; i++) { ball.center.set(array[i * 16 + 12] + ox, array[i * 16 + 13], array[i * 16 + 14] + oz); seen = frustum.intersectsSphere(ball); }
      if (seen) crowd.seenAt = time;
      mesh.visible = seen || time - crowd.seenAt < 2;
    }
  };
}
