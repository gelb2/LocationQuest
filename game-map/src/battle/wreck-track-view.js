// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
import { Material } from 'three';

/** 본 화면의 궤도판만 골라 기존 메시와 판의 순서를 지킨다. 건카메라보다 먼저 원래 목록을 돌려준다. */
export function wreckTrackView({ planes }, { bounds, belt, corner, matrix }) {
  const crossing = [], backups = new WeakMap(), shortened = [];

  function outside() {
    const { min, max } = bounds;
    for (const plane of crossing) {
      const { x, y, z } = plane.normal;
      corner.set(x < 0 ? min.x : max.x, y < 0 ? min.y : max.y, z < 0 ? min.z : max.z);
      if (plane.distanceToPoint(corner) < 0) return true;
    }
    return false;
  }

  function trim(shoes, camera) {
    const { boundingSphere, instanceMatrix, geometry, material, count } = shoes;
    // 그림자나 다른 인스턴스 속성을 쓰는 메시는 원래 목록을 쓴다.
    if (!count || !boundingSphere || shoes.castShadow || shoes.instanceColor || shoes.morphTexture ||
        !material.isMeshStandardMaterial || material.transparent || material.displacementMap ||
        material.onBeforeCompile !== Material.prototype.onBeforeCompile) return;
    belt.copy(boundingSphere).applyMatrix4(shoes.matrixWorld);
    // GPU의 단정밀도 행렬을 거친 판도 평면 경계에서 남긴다.
    const pad = Math.max(.05, Math.max(camera.position.length(), belt.center.length() + belt.radius) * 2 ** -18);
    crossing.length = 0;
    for (const plane of planes) {
      const distance = plane.distanceToPoint(belt.center);
      if (distance < -belt.radius - pad) return; // 전체 고리는 기존 시야 판정이 뺀다.
      if (distance <= belt.radius + pad) crossing.push(plane);
    }
    if (!crossing.length) return;
    for (const name in geometry.morphAttributes) if (geometry.morphAttributes[name]) return;
    if (!geometry.boundingBox) {
      if (!geometry.attributes.position?.array) return;
      geometry.computeBoundingBox();
    }
    const local = geometry.boundingBox, { array } = instanceMatrix;
    if (local.isEmpty()) return;

    let kept = 0, change;
    for (let i = 0; i < count; i++) {
      const start = i * 16;
      matrix.fromArray(array, start).premultiply(shoes.matrixWorld);
      bounds.copy(local).applyMatrix4(matrix).expandByScalar(pad);
      if (outside()) {
        if (!change) { change = { shoes, instanceMatrix, count }; shortened.push(change); }
        continue;
      }
      if (kept !== i) {
        if (!change.backup) {
          let backup = backups.get(shoes);
          if (!backup || backup.length !== array.length) backups.set(shoes, backup = new Float32Array(array.length));
          backup.set(array);
          change.backup = backup;
        }
        array.copyWithin(kept * 16, start, start + 16);
      }
      kept++;
    }
    if (!change) return;
    shoes.count = kept;
    if (change.backup) instanceMatrix.needsUpdate = true;
  }

  function restore() {
    for (const { shoes, instanceMatrix, count, backup } of shortened) {
      shoes.count = count;
      if (backup) { instanceMatrix.array.set(backup); instanceMatrix.needsUpdate = true; }
    }
    shortened.length = 0;
  }

  return { trim, restore };
}
