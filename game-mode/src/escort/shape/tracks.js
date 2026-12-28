// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 궤도 두 줄: 옆판, 띠, 바퀴, 흙받이, 궤도판. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 치수를 그대로 쓴다.
import * as THREE from '../../compat/three.js';
import { buildContinuousTrackBandGeo, buildFilletedLoop, makeTrackShoeGeo } from '../../tank/hull.js';
import { boundTrack } from '../../tank/track-bound.js';
import { appliqueMat, armorMat, darkSteelMat, gunMetalMat, makeBeveledBox, makeSideExtruded, trackBandMatL, trackBandMatR, treadMat } from '../../tank/materials.js';

/** 궤도를 차체에 달고 궤도판의 고리와 자리를 돌려준다. */
export function escortTracks(chassis) {
  const escortWheels = [];
  const escortShoes = [];
  const E_PITCH = 0.34;
  const trackProf = [
    [-3.25, 0.22], [3.15, 0.22], [3.62, 0.78], [3.10, 1.24],
    [-3.05, 1.28], [-3.68, 0.78]
  ];
  const loopPts = trackProf.map(([z, y]) => [z * 1.02, y > 0.45 ? y + 0.06 : 0.11]);
  const { dense, segs, totalLen } = buildFilletedLoop(loopPts, 0.20, 4);
  const bandGeo = buildContinuousTrackBandGeo(dense, 0.76, 0.075, E_PITCH);
  const shoeCount = Math.max(36, Math.round(totalLen / E_PITCH));

  [-1, 1].forEach(side => {
    const pod = new THREE.Group();
    pod.position.set(side * 1.62, 0, 0);

    // Inner & outer track side plates
    const outerFrame = makeSideExtruded(trackProf, 0.16, darkSteelMat, 0.03, 2.4);
    outerFrame.position.x = side * 0.40;
    pod.add(outerFrame);
    const innerFrame = makeSideExtruded(trackProf, 0.14, darkSteelMat, 0.03, 2.4);
    innerFrame.position.x = -side * 0.38;
    pod.add(innerFrame);

    // Continuous track band
    const band = new THREE.Mesh(bandGeo, side > 0 ? trackBandMatL : trackBandMatR);
    band.userData.band = side;
    band.castShadow = true; band.receiveShadow = true;
    pod.add(band);

    // 6 pairs of road wheels + front idler + rear drive sprocket + 3 return rollers
    for (let i = 0; i < 6; i++) {
      const wz = -2.65 + i * 1.06;
      const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.78, 14), darkSteelMat);
      rw.rotation.z = Math.PI / 2; rw.position.set(0, 0.44, wz); rw.castShadow = true;
      pod.add(rw);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.84, 10), appliqueMat);
      hub.rotation.z = Math.PI / 2; hub.position.set(0, 0.44, wz);
      pod.add(hub);
      escortWheels.push({ mesh: rw, side, radius: 0.36 });
    }
    // Front idler
    const idler = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.76, 14), gunMetalMat);
    idler.rotation.z = Math.PI / 2; idler.position.set(0, 0.78, 3.24);
    pod.add(idler); escortWheels.push({ mesh: idler, side, radius: 0.38 });
    // Rear drive sprocket with armored reduction housing
    const sprock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.80, 14), appliqueMat);
    sprock.rotation.z = Math.PI / 2; sprock.position.set(0, 0.78, -3.28);
    pod.add(sprock); escortWheels.push({ mesh: sprock, side, radius: 0.42 });
    const gearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12), darkSteelMat);
    gearCap.rotation.z = Math.PI / 2; gearCap.position.set(side * 0.46, 0.78, -3.28);
    pod.add(gearCap);

    // Upper armored track fender + 5 segmented bolted applique side skirts
    const fender = makeBeveledBox(0.96, 0.18, 7.25, armorMat, 0.04, 2, 2.8);
    fender.position.set(side * 0.04, 1.40, -0.02);
    pod.add(fender);

    for (let k = 0; k < 5; k++) {
      const skirtSlab = makeBeveledBox(0.14, 0.68, 1.28, appliqueMat, 0.03, 2, 2.4);
      skirtSlab.position.set(side * 0.50, 1.06, -2.65 + k * 1.34);
      skirtSlab.rotation.z = side * 0.07;
      pod.add(skirtSlab);
    }

    // Front & rear mudguard flaps
    const fFlap = makeBeveledBox(0.92, 0.36, 0.14, darkSteelMat, 0.025, 2, 2.0);
    fFlap.position.set(side * 0.04, 1.24, 3.64); fFlap.rotation.x = -0.32;
    pod.add(fFlap);

    for (let i = 0; i < shoeCount; i++) {
      escortShoes.push({ px: side * 1.62, pz: 0, widthX: 0.78, phase: i / shoeCount, segs, totalLen, side });
    }
    chassis.add(pod);
  });

  // Instanced 3D track shoes for both tracks (1 draw call)
  const shoeMesh = new THREE.InstancedMesh(makeTrackShoeGeo(), treadMat, escortShoes.length);
  shoeMesh.castShadow = true; shoeMesh.receiveShadow = true;
  boundTrack(shoeMesh, [-1, 1].map(side => ({ x: side * 1.62, width: 0.78, path: segs.map(({ a }) => a) })), 0.78);
  chassis.add(shoeMesh);
  for (const { mesh, side, radius } of escortWheels) mesh.userData.wheel = { side, radius };
  return { shoeMesh, shoes: escortShoes, segs, totalLen };
}
