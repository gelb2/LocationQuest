// 정본: [지도 전투](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 굴러간 거리만큼 바퀴와 궤도 띠, 궤도 신발을 돌린다.
import { evalPolyLoop, trackBandMaps } from './materials.js';
import { TRACK_PITCH, shoeDummy, trackShoeInstances, trackShoeMesh, wheelMeshes } from './hull.js';
import { steeringPolicy } from './steering.js';

const shoeAt = { z: 0, y: 0, rx: 0 };
let laidL, laidR;

export function turnTracks(drive, dt) {
  wheelMeshes.forEach(w => {
    const v = w.side > 0 ? drive.vL : drive.vR;
    w.mesh.rotation.x += (v * dt) / w.radius;
  });
  // Scroll continuous steel track-band textures independently for left & right sides
  const uvOffL = steeringPolicy.trackDistL / TRACK_PITCH;
  const uvOffR = steeringPolicy.trackDistR / TRACK_PITCH;
  trackBandMaps.mapL.offset.y = uvOffL; trackBandMaps.nrmL.offset.y = uvOffL;
  trackBandMaps.mapR.offset.y = uvOffR; trackBandMaps.nrmR.offset.y = uvOffR;

  // 궤도판의 행렬은 구른 거리가 바뀐 때만 적는다. 지도의 전투는 셰이더가 판을 놓으므로(player-near.js) 이 메시를 그리지 않는다.
  if (trackShoeMesh.unseen || laidL === steeringPolicy.trackDistL && laidR === steeringPolicy.trackDistR) return;
  laidL = steeringPolicy.trackDistL; laidR = steeringPolicy.trackDistR;
  // Update all sculpted 3D track shoes in a single InstancedMesh buffer
  for (let i = 0; i < trackShoeInstances.length; i++) {
    const c = trackShoeInstances[i];
    const dist = c.side > 0 ? steeringPolicy.trackDistL : steeringPolicy.trackDistR;
    const pt = evalPolyLoop(c.segs, c.totalLen, c.phase - dist / c.totalLen, shoeAt);
    shoeDummy.position.set(c.px, pt.y, c.pz + pt.z);
    shoeDummy.rotation.set(pt.rx, 0, 0);
    shoeDummy.scale.set(c.widthX, 1, 1);
    shoeDummy.updateMatrix();
    trackShoeMesh.setMatrixAt(i, shoeDummy.matrix);
  }
  trackShoeMesh.instanceMatrix.needsUpdate = true;
}
