// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { Box3, Frustum, Matrix4, Sphere } from 'three';

export function ruinView(tank, intersects) {
  const sight = new Frustum(), projection = new Matrix4(), box = new Box3(), sphere = new Sphere();
  let aimed = false;
  function protectedAt(x, z) { return (x - tank.x) ** 2 + (z - tank.z) ** 2 <= 400 ** 2; }
  function framed(b) {
    // 전투 카메라는 먼 산까지 담는다. 공용 지도가 그리지 않는 벽 때문에
    // 몇 km 전에 떠난 조각이 전차 앞 도로의 자리를 차지하지 않게 한다.
    if (!intersects(b.box)) return false;
    box.min.set(b.box[0], b.baseY - 1, b.box[1]);
    box.max.set(b.box[2], b.baseY + b.h, b.box[3]);
    return sight.intersectsBox(box);
  }
  function protectedBuilding(b) { return protectedAt(b.x, b.z) || framed(b); }
  /** 지금 화면에 드는 건물. 카메라를 아직 모르면 거짓이다. */
  function seesBuilding(b) { return aimed && framed(b); }
  function aim(steady) {
    aimed = true;
    projection.copy(steady.projectionMatrix);
    projection.elements[0] *= .8; projection.elements[5] *= .8;
    sight.setFromProjectionMatrix(projection.multiply(steady.matrixWorldInverse));
  }
  return {
    aim, protectedAt, protectedBuilding, seesBuilding,
    get aimed() { return aimed; },
    inSight: ball => !aimed || sight.intersectsSphere(ball),
    visibleChunk(mesh) {
      sphere.center.copy(mesh.position);
      sphere.radius = Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z) * 2;
      return sight.intersectsSphere(sphere);
    },
    keepTile(tile) {
      for (const b of tile.houses ?? []) if ((b.group || b.rubbleMesh) && protectedBuilding(b)) return true;
      return false;
    },
  };
}
