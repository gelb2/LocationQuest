// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 로딩에서 GPU를 준비하는 그림도 화면 밖을 거른다. three.js 는 카메라가 보지 않는 메시의 버퍼를 올리지 않고 그리지도 않으므로, 준비하는 카메라를 메시의 경계 앞에 세운다.
import { Box3, MathUtils, Sphere, Vector3 } from 'three';

const ahead = new Vector3(), edge = new Vector3(), reach = new Vector3(), one = new Sphere(), all = new Sphere(), box = new Box3();

/** three.js 가 화면 밖을 거를 때 재는 공을 세계 좌표로 `into` 에 적는다. 아직 재지 않은 공은 three.js 와 같은 방법으로 잰다. */
export function worldBall(mesh, into) {
  const { geometry } = mesh;
  if (mesh.isSprite) { into.center.set(0, 0, 0); into.radius = 1; }
  else if (mesh.boundingSphere === undefined) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    into.copy(geometry.boundingSphere);
  } else {
    if (!mesh.boundingSphere) {
      mesh.computeBoundingSphere();
      // 자리를 아직 한 번도 적지 않은 인스턴스는 행렬이 모두 0이라 잴 수 없다. 메시의 자리에 도형이 놓인 것으로 본다.
      if (!Number.isFinite(mesh.boundingSphere.center.x)) mesh.boundingSphere.copy(geometry.boundingSphere);
    }
    into.copy(mesh.boundingSphere);
  }
  return into.applyMatrix4(mesh.matrixWorld);
}

/** 준비하면서 잰 경계를 버리고 처음으로 되돌리는 함수를 준다. 준비 그림은 인스턴스를 하나만 그리므로, 그때 잰 공이 남으면 플레이에서 나머지가 잘린다. */
export function borrowBounds(mesh) {
  const { geometry, boundingSphere } = mesh, shape = geometry?.boundingSphere;
  return () => {
    if (boundingSphere === null) mesh.boundingSphere = null;
    if (shape === null) geometry.boundingSphere = null;
  };
}

/** 카메라를 옮겨 메시의 한가운데를 시선 위에 둔다. 보는 방향과 투영은 그대로다. 그 한가운데를 돌려주며, 다음에 부르면 바뀐다. */
export function lookAtMesh(camera, mesh) {
  const { near, far } = camera, { center } = worldBall(mesh, one);
  camera.getWorldDirection(ahead);
  camera.position.copy(center).addScaledVector(ahead, -Math.min(Math.max(10, near * 2), (near + far) / 2));
  camera.updateMatrix();
  camera.updateMatrixWorld(true);
  return center;
}

/** 원근 카메라를 물러나게 해 `meshes` 를 한 그림에 모두 담는다. 빈 묶음의 공은 반지름이 -1이라 가운데가 화면 끝에서 1m 넘게 안쪽이어야 그려진다. 그래서 반지름 1로 담는다. */
export function lookAtAll(camera, meshes) {
  box.makeEmpty();
  for (const mesh of meshes) {
    const { center, radius } = worldBall(mesh, one);
    reach.setScalar(Math.abs(radius));
    box.min.min(edge.subVectors(center, reach));
    box.max.max(edge.addVectors(center, reach));
  }
  const { center, radius } = box.getBoundingSphere(all), half = MathUtils.degToRad(camera.fov) / 2;
  const away = 1.1 * Math.max(1, radius) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)));
  camera.getWorldDirection(ahead);
  camera.position.copy(center).addScaledVector(ahead, -away);
  camera.far = 2 * away;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

/** 카메라는 그대로 두고, 돌리거나 키우지 않은 메시를 옮겨 도형의 한가운데를 카메라 앞에 둔다. */
export function standBefore(camera, mesh) {
  mesh.position.set(0, 0, 0);
  mesh.updateMatrixWorld();
  const { center } = worldBall(mesh, one);
  camera.updateMatrixWorld();
  camera.getWorldDirection(ahead);
  mesh.position.setFromMatrixPosition(camera.matrixWorld).addScaledVector(ahead, (camera.near + camera.far) / 2).sub(center);
  mesh.updateMatrixWorld();
}
