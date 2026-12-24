// 정본: [무장고](../../../../design/BATTLE-CANON.md#무장고)
// 오른쪽의 열상 조준경과 레이저 지시기.
import * as THREE from '../../compat/three.js';
import { appliqueMat, darkSteelMat, glowAmberMat, glowTealMat, gunMetalMat, makeBeveledBox } from '../materials.js';

export function losatSight(pitchGrp) {
  // Right-flank electro-optical FLIR and laser target designator pod
  const optMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.22), darkSteelMat);
  optMount.position.set(0.58, 0, 0);
  pitchGrp.add(optMount);

  const optPod = makeBeveledBox(0.34, 0.38, 0.56, darkSteelMat, 0.04, 2, 1.8);
  optPod.position.set(0.73, 0.02, 0.18);
  optPod.castShadow = true;
  pitchGrp.add(optPod);

  const optVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.18), appliqueMat);
  optVisor.position.set(0.73, 0.195, 0.49);
  pitchGrp.add(optVisor);

  [0.585, 0.875].forEach(vx => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.26, 0.14), appliqueMat);
    cheek.position.set(vx, 0.065, 0.49);
    pitchGrp.add(cheek);
  });

  const optRearCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.08), gunMetalMat);
  optRearCap.position.set(0.73, 0.02, -0.12);
  pitchGrp.add(optRearCap);

  const flirFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.04), gunMetalMat);
  flirFrame.position.set(0.73, 0.09, 0.465);
  pitchGrp.add(flirFrame);

  const flirLens = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.03), glowAmberMat);
  flirLens.position.set(0.73, 0.09, 0.48);
  pitchGrp.add(flirLens);

  const laserBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.10, 10), gunMetalMat);
  laserBarrel.rotation.x = Math.PI / 2;
  laserBarrel.position.set(0.67, -0.06, 0.47);
  pitchGrp.add(laserBarrel);

  const laserLens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), glowTealMat);
  laserLens.rotation.x = Math.PI / 2;
  laserLens.position.set(0.67, -0.06, 0.515);
  pitchGrp.add(laserLens);

  const trackBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.09, 10), gunMetalMat);
  trackBarrel.rotation.x = Math.PI / 2;
  trackBarrel.position.set(0.79, -0.06, 0.47);
  pitchGrp.add(trackBarrel);

  const trackLens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 8), darkSteelMat);
  trackLens.rotation.x = Math.PI / 2;
  trackLens.position.set(0.79, -0.06, 0.51);
  pitchGrp.add(trackLens);
}
