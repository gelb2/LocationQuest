// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 부포 자리, 지붕 기관총, 125mm 주포. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 치수를 그대로 쓴다.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, glowRedMat, gunMetalMat, hydraulicMat, makeBeveledBox, makeSideExtruded } from '../../tank/materials.js';

// 부포를 얹은 자리 고리의 불투명도. 시안에서 빈 자리는 0.78 이다.
const SLOT_FILLED = 0.28;
/** 부포를 얹는 둥근 자리. */
export function escortSlot(eTurretYaw) {
  const eSlotPos = new THREE.Vector3(-0.88, 1.67, -2.52);
  const eSlotRing = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.54, 24),
    new THREE.MeshBasicMaterial({ color: 0xe88a3c, transparent: true, opacity: SLOT_FILLED, side: THREE.DoubleSide })
  );
  eSlotRing.rotation.x = -Math.PI / 2;
  eSlotRing.position.set(eSlotPos.x, eSlotPos.y + 0.025, eSlotPos.z);
  eTurretYaw.add(eSlotRing);
  const eSlotPeg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.06, 12), darkSteelMat);
  eSlotPeg.position.copy(eSlotPos);
  eTurretYaw.add(eSlotPeg);
  const eSlotMount = new THREE.Group();
  eSlotMount.position.copy(eSlotPos);
  eSlotMount.scale.setScalar(0.78);
  eTurretYaw.add(eSlotMount);
  return { slotMount: eSlotMount, slotRing: eSlotRing };
}
/** 지붕의 12.7mm 기관총. */
export function escortMachineGun(eTurretYaw) {
  const auxMgBase = new THREE.Group();
  auxMgBase.position.set(-0.88, 1.56, -0.26);
  const mgPed = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.16, 14), darkSteelMat);
  mgPed.position.y = 0.08; auxMgBase.add(mgPed);

  const auxMgHead = new THREE.Group();
  auxMgHead.position.y = 0.16;
  auxMgBase.add(auxMgHead);
  const mgYoke = makeBeveledBox(0.42, 0.34, 0.38, armorMat, 0.035, 2, 1.8);
  mgYoke.position.y = 0.20; auxMgHead.add(mgYoke);
  const mgReceiver = makeBeveledBox(0.22, 0.22, 0.72, darkSteelMat, 0.025, 2, 1.6);
  mgReceiver.position.set(0, 0.42, 0.12); auxMgHead.add(mgReceiver);
  // Side armored 12.7mm ammo box
  const mgAmmo = makeBeveledBox(0.22, 0.28, 0.34, appliqueMat, 0.025, 2, 1.6);
  mgAmmo.position.set(-0.24, 0.38, 0.06); auxMgHead.add(mgAmmo);
  // Electro-optical micro sight
  const mgOpt = makeBeveledBox(0.18, 0.18, 0.26, darkSteelMat, 0.02, 2, 1.4);
  mgOpt.position.set(0.22, 0.48, 0.16); auxMgHead.add(mgOpt);
  const mgLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), glowRedMat);
  mgLens.position.set(0.22, 0.48, 0.30); auxMgHead.add(mgLens);
  // Heavy barrel + perforated shroud + conical flash hider
  const mgBarrelGrp = new THREE.Group();
  const mgShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.56, 10), darkSteelMat);
  mgShroud.rotation.x = Math.PI / 2; mgShroud.position.set(0, 0.43, 0.68); mgBarrelGrp.add(mgShroud);
  const mgBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 1.15, 10), gunMetalMat);
  mgBbl.rotation.x = Math.PI / 2; mgBbl.position.set(0, 0.43, 1.32); mgBbl.castShadow = true; mgBarrelGrp.add(mgBbl);
  const mgFlashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.16, 10), darkSteelMat);
  mgFlashHider.rotation.x = Math.PI / 2; mgFlashHider.position.set(0, 0.43, 1.94); mgBarrelGrp.add(mgFlashHider);
  auxMgHead.add(mgBarrelGrp);
  eTurretYaw.add(auxMgBase);
  return { auxMgHead, mgBarrelGrp };
}
/** 125mm 주포. 고각과 반동으로 따로 움직인다. */
export function escortMainGun(eTurretYaw) {
  const eGunPitch = new THREE.Group();
  eGunPitch.position.set(0, 0.84, 1.88);
  eTurretYaw.add(eGunPitch);

  const eMantDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.16, 16), darkSteelMat);
  eMantDrum.rotation.z = Math.PI / 2; eMantDrum.castShadow = true; eGunPitch.add(eMantDrum);
  const eMantlet = makeBeveledBox(2.08, 0.90, 0.94, darkSteelMat, 0.075, 2, 2.4);
  eMantlet.position.z = 0.12; eGunPitch.add(eMantlet);

  const eBarrelGrp = new THREE.Group();
  eBarrelGrp.position.set(0, 0, 0.25);

  // Sloped individual mantlet shroud
  const eShroudProf = [[-0.65, -0.34], [0.58, -0.32], [0.76, -0.14], [0.76, 0.18], [0.54, 0.36], [-0.65, 0.36]];
  const eShroud = makeSideExtruded(eShroudProf, 0.72, armorMat, 0.045, 2.4);
  eShroud.position.z = 0.62; eBarrelGrp.add(eShroud);

  // Exposed upper & lower hydraulic recoil cylinders
  [-0.30, 0.30].forEach(ry => {
    const rc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.65, 8), hydraulicMat);
    rc.rotation.x = Math.PI / 2; rc.position.set(0, ry, 1.15);
    eBarrelGrp.add(rc);
  });

  const eBaseSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.32, 14), gunMetalMat);
  eBaseSleeve.rotation.x = Math.PI / 2; eBaseSleeve.position.z = 1.54; eBaseSleeve.castShadow = true;
  eBarrelGrp.add(eBaseSleeve);

  const eTube = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.205, 3.26, 14), gunMetalMat);
  eTube.rotation.x = Math.PI / 2; eTube.position.z = 3.68; eTube.castShadow = true;
  eBarrelGrp.add(eTube);

  const eEvac = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.80, 14), darkSteelMat);
  eEvac.rotation.x = Math.PI / 2; eEvac.position.z = 3.00; eBarrelGrp.add(eEvac);

  const eMuzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.20, 14), darkSteelMat);
  eMuzzleCollar.rotation.x = Math.PI / 2; eMuzzleCollar.position.z = 5.22; eBarrelGrp.add(eMuzzleCollar);

  const eBore = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.12, 12), new THREE.MeshBasicMaterial({ color: 0x070708 }));
  eBore.rotation.x = Math.PI / 2; eBore.position.z = 5.32; eBarrelGrp.add(eBore);

  const eFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  eFlash.scale.set(1.0, 1.0, 2.0); eFlash.position.z = 5.62; eBarrelGrp.add(eFlash);

  eGunPitch.add(eBarrelGrp);
  return { gunPitch: eGunPitch, barrelGrp: eBarrelGrp, flash: eFlash };
}
