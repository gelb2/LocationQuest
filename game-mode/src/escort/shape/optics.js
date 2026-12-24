// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 포탑 오른쪽 관측창과 붉은 교란등, 지붕의 전차장 큐폴라·연막탄·레이더·안테나. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 치수를 그대로 쓴다.
import * as THREE from '../../compat/three.js';
import { makeRedHaloTex, shtoraLensMat } from '../../tank/hull.js';
import { appliqueMat, armorMat, darkSteelMat, glowRedMat, gunMetalMat, makeBeveledBox } from '../../tank/materials.js';

/** 관측창과 붉은 교란등. */
export function escortObserver(eTurretYaw) {
  const eObsBay = new THREE.Group();
  eObsBay.position.set(2.02, 1.12, 0.72);
  eObsBay.rotation.y = -0.10;
  const eObsCore = makeBeveledBox(0.72, 0.66, 1.28, appliqueMat, 0.05, 2, 2.4);
  eObsBay.add(eObsCore);
  const eObsHood = makeBeveledBox(0.84, 0.14, 1.44, armorMat, 0.03, 2, 2.4);
  eObsHood.position.set(0.03, 0.37, 0.04); eObsBay.add(eObsHood);
  const eObsShutter = makeBeveledBox(0.10, 0.42, 1.06, armorMat, 0.02, 2, 2.0);
  eObsShutter.position.set(0.36, 0.02, -0.02); eObsBay.add(eObsShutter);

  // Circular Crimson Fresnel Shtora IR Dazzler Emitter
  const eShtora = new THREE.Group();
  eShtora.position.set(0.06, 0.02, 0.70);
  const eShBox = makeBeveledBox(0.56, 0.56, 0.16, appliqueMat, 0.035, 2, 2.0);
  eShtora.add(eShBox);
  const eShVisor = makeBeveledBox(0.60, 0.07, 0.28, armorMat, 0.02, 2, 2.0);
  eShVisor.position.set(0, 0.29, 0.10); eShVisor.rotation.x = 0.08; eShtora.add(eShVisor);
  const eShShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.18, 22), darkSteelMat);
  eShShroud.rotation.x = Math.PI / 2; eShShroud.position.z = 0.10; eShtora.add(eShShroud);
  const eShBezel = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.032, 10, 22), gunMetalMat);
  eShBezel.position.z = 0.18; eShtora.add(eShBezel);
  const eShLens = new THREE.Mesh(new THREE.SphereGeometry(0.205, 20, 12), shtoraLensMat);
  eShLens.scale.set(1.0, 1.0, 0.26); eShLens.position.z = 0.15; eShtora.add(eShLens);
  const eGuardRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.009, 6, 18), darkSteelMat);
  eGuardRing.position.z = 0.208; eShtora.add(eGuardRing);
  [0, Math.PI / 2].forEach(ang => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6), darkSteelMat);
    w.rotation.z = ang; w.position.z = 0.208; eShtora.add(w);
  });
  const eHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeRedHaloTex(), transparent: true, opacity: 0.52,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  eHalo.scale.set(1.20, 1.20, 1.0); eHalo.position.z = 0.25; eShtora.add(eHalo);

  eObsBay.add(eShtora);
  eTurretYaw.add(eObsBay);
  return { halo: eHalo };
}
/** 지붕의 큐폴라, 연막탄 발사관, 레이더, 안테나. */
export function escortRoof(eTurretYaw) {
  const eCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 0.30, 18), armorMat);
  eCupola.position.set(0.76, 1.66, -0.68); eCupola.castShadow = true; eTurretYaw.add(eCupola);
  const eCupolaLid = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.54, 0.08, 18), darkSteelMat);
  eCupolaLid.position.set(0.76, 1.84, -0.68); eTurretYaw.add(eCupolaLid);

  for (let s = 0; s < 3; s++) {
    const smk = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.44, 8), gunMetalMat);
    smk.position.set(-1.98 - s * 0.07, 1.32, 1.12 - s * 0.18);
    smk.rotation.set(0.52, -0.26, 0.44);
    eTurretYaw.add(smk);
  }

  // Rear-right compact rotary radar array
  const eRadarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.36, 12), darkSteelMat);
  eRadarMast.position.set(1.24, 1.80, -2.55); eTurretYaw.add(eRadarMast);
  const eRadarRig = new THREE.Group();
  eRadarRig.position.set(1.24, 2.08, -2.55);
  eRadarRig.add(makeBeveledBox(1.18, 0.42, 0.24, darkSteelMat, 0.04, 2, 2.0));
  const eRadarFace = makeBeveledBox(0.96, 0.30, 0.05, appliqueMat, 0.015, 2, 2.0);
  eRadarFace.position.z = 0.13; eRadarRig.add(eRadarFace);
  const eBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.10, 8), glowRedMat);
  eBeacon.position.set(0.44, 0.25, 0); eRadarRig.add(eBeacon);
  eTurretYaw.add(eRadarRig);

  // Twin whip antennas on rear-left bustle
  [[-1.82, -3.08, 2.7], [-1.56, -3.18, 2.0]].forEach(([ax, az, ah]) => {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.036, ah, 6), darkSteelMat);
    ant.position.set(ax, 1.54 + ah / 2, az); eTurretYaw.add(ant);
  });
  return { radarRig: eRadarRig };
}
