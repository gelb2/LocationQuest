// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 궤도판은 매 장 고리를 따라 옮겨 가므로, 고리 전체를 감싼 공을 만들 때 한 번 넣는다. 어디까지 굴러가도 판은 이 공을 벗어나지 않아 다시 재지 않는다.
import * as THREE from '../compat/three.js';

/** `shoes` 는 궤도판의 InstancedMesh, `belts` 는 고리의 목록 { x, z, width, path } 다. `path` 는 고리의 꺾이는 점 [z, y] 이고 판은 그 사이를 곧게 지난다.
 * `width` 는 판을 좌우로 늘인 배율, `size` 는 위아래와 앞뒤의 배율이다. */
export function boundTrack(shoes, belts, size = 1) {
  const { position } = shoes.geometry.attributes, box = new THREE.Box3(), at = new THREE.Vector3(), ball = shoes.boundingSphere = new THREE.Sphere();
  // 판은 좌우를 축으로 돌므로, 판의 가운데에서 좌우로 닿는 거리와 그 둘레로 닿는 거리를 따로 잰다.
  let side = 0, round = 0;
  for (let i = 0; i < position.count; i++) {
    side = Math.max(side, Math.abs(position.getX(i)));
    round = Math.max(round, Math.hypot(position.getY(i), position.getZ(i)) * size);
  }
  for (const { x, z = 0, path } of belts) for (const [along, y] of path) box.expandByPoint(at.set(x, y, z + along));
  box.getCenter(ball.center);
  const { center } = ball;
  for (const { x, z = 0, width = 1, path } of belts) for (const [along, y] of path)
    ball.radius = Math.max(ball.radius, Math.hypot(Math.abs(x - center.x) + side * width, Math.hypot(y - center.y, z + along - center.z) + round));
}
