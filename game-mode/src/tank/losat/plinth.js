// 정본: [무장고](../../../../design/BATTLE-CANON.md#무장고)
// LOSAT 발사기의 받침: 낮은 포탑, 양쪽 멍에, 굴대, 사격 통제 상자와 안테나.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, gunMetalMat, makeBeveledBox } from '../materials.js';

function yokeCheek() {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0.08);
  s.lineTo(0.34, 0.08);
  s.lineTo(0.34, 0.24);
  s.lineTo(0.12, 0.94);
  s.lineTo(-0.30, 0.94);
  s.lineTo(-0.44, 0.30);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
    steps: 1
  });
  geo.translate(0, 0, -0.05);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function losatPlinth(head) {
  // Low armored turret plinth seated on the mount ring
  const baseBody = makeBeveledBox(1.10, 0.28, 0.96, armorMat, 0.05, 2, 2.0);
  baseBody.position.set(0, 0.14, -0.03);
  baseBody.castShadow = true;
  head.add(baseBody);

  const frontGlacis = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.14), appliqueMat);
  frontGlacis.position.set(0, 0.13, 0.45);
  frontGlacis.castShadow = true;
  head.add(frontGlacis);

  const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.10), darkSteelMat);
  rearTrim.position.set(0, 0.12, -0.51);
  head.add(rearTrim);

  // Twin armored elevation yoke cheeks
  const cheekGeo = yokeCheek();
  [-0.44, 0.44].forEach(cx => {
    const cheek = new THREE.Mesh(cheekGeo, armorMat);
    cheek.position.set(cx, 0, 0);
    cheek.castShadow = true;
    head.add(cheek);
  });

  // Trunnion bearings and rotary elevation drive hubs
  const leftTrunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.28, 12), darkSteelMat);
  leftTrunnion.rotation.z = Math.PI / 2;
  leftTrunnion.position.set(-0.44, 0.84, -0.10);
  head.add(leftTrunnion);

  const leftDriveCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 12), gunMetalMat);
  leftDriveCap.rotation.z = Math.PI / 2;
  leftDriveCap.position.set(-0.56, 0.84, -0.10);
  head.add(leftDriveCap);

  const rightTrunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.34, 12), darkSteelMat);
  rightTrunnion.rotation.z = Math.PI / 2;
  rightTrunnion.position.set(0.47, 0.84, -0.10);
  head.add(rightTrunnion);

  const rightCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 12), gunMetalMat);
  rightCollar.rotation.z = Math.PI / 2;
  rightCollar.position.set(0.52, 0.84, -0.10);
  head.add(rightCollar);

  // Left-flank armored fire-control power box and datalink mast
  const fcsBox = makeBeveledBox(0.26, 0.40, 0.56, appliqueMat, 0.035, 2, 1.8);
  fcsBox.position.set(-0.63, 0.36, -0.08);
  fcsBox.castShadow = true;
  head.add(fcsBox);

  const cableConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.36, 8), darkSteelMat);
  cableConduit.position.set(-0.56, 0.68, -0.10);
  head.add(cableConduit);

  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.10, 8), darkSteelMat);
  antBase.position.set(-0.66, 0.60, -0.24);
  head.add(antBase);

  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.38, 8), gunMetalMat);
  antMast.position.set(-0.66, 0.83, -0.24);
  head.add(antMast);
}
