// 호위전차 HT-01 의 모양. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 buildHT01EscortTank 를 그대로 옮겼다.
// 재질은 우리 전차의 것을 함께 쓴다. 시안의 점광 두 개는 넣지 않는다. 빛은 발광 재질과 붉은 후광이 낸다.
import * as THREE from '../compat/three.js';
import { buildContinuousTrackBandGeo, buildFilletedLoop, makeRedHaloTex, makeTrackShoeGeo, shtoraLensMat } from '../tank/hull.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, gunMetalMat, hydraulicMat, makeBeveledBox, makePlanExtruded, makeSideExtruded, trackBandMatL, trackBandMatR, treadMat, trussMat } from '../tank/materials.js';
import { createWeaponModule } from '../tank/modules.js';
import { MAIN_SALVO } from '../weapons/catalog.js';

// 부포를 얹은 자리 고리의 불투명도. 시안에서 빈 자리는 0.78 이다.
const SLOT_FILLED = 0.28;
/** 따로 움직이는 무리. 전투 화면은 이 차례로 자세를 읽는다(game-map/src/battle/escort-draw.js). */
export const escortMoves = ['chassis', 'turretYaw', 'gunPitch', 'barrelGrp', 'auxMgHead', 'mgBarrelGrp', 'radarRig', 'ejHatchPivot'];

function shapeEscortTank() {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const escortWheels = [];
  const escortShoes = [];
  const E_PITCH = 0.34;

  // --- A. DUAL HEAVY TRACK ASSEMBLIES (LEFT & RIGHT) ---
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
  shoeMesh.castShadow = true; shoeMesh.receiveShadow = true; shoeMesh.frustumCulled = false;
  chassis.add(shoeMesh);

  // --- B. SLOPED ARMORED HULL CHASSIS ---
  const hullProf = [
    [-3.55, 0.64], [3.05, 0.64], [3.88, 1.18], [2.75, 1.72],
    [-3.10, 1.76], [-3.78, 1.30]
  ];
  const hullCore = makeSideExtruded(hullProf, 2.75, armorMat, 0.09, 3.0);
  chassis.add(hullCore);

  // Sloped upper glacis applique composite plate + driver vision periscope
  const glacis = makeBeveledBox(2.48, 0.20, 1.55, appliqueMat, 0.045, 2, 2.6);
  glacis.position.set(0, 1.50, 3.12); glacis.rotation.x = 0.42;
  chassis.add(glacis);
  const driverHood = makeBeveledBox(0.76, 0.24, 0.62, darkSteelMat, 0.035, 2, 2.0);
  driverHood.position.set(0, 1.78, 2.38); chassis.add(driverHood);
  const driverSlit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.06), glowAmberMat);
  driverSlit.position.set(0, 1.80, 2.69); chassis.add(driverSlit);

  // Front chin ram, tow shackles & twin red optical headlights
  const frontRam = makeBeveledBox(2.25, 0.44, 0.72, darkSteelMat, 0.05, 2, 2.4);
  frontRam.position.set(0, 0.96, 3.68); chassis.add(frontRam);
  [-1.08, 1.08].forEach(lx => {
    const hlBox = makeBeveledBox(0.48, 0.24, 0.34, darkSteelMat, 0.03, 2, 1.8);
    hlBox.position.set(lx, 1.48, 3.48); chassis.add(hlBox);
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.06), glowRedMat);
    hlLens.position.set(lx, 1.48, 3.66); chassis.add(hlLens);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 12), trussMat);
    hook.position.set(lx * 0.72, 0.86, 4.02); chassis.add(hook);
  });

  // Left fender auxiliary fuel drums & right fender cooling louvers (asymmetric HT-family cue)
  [-1.15, -2.35].forEach(fz => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.98, 12), darkSteelMat);
    drum.rotation.x = Math.PI / 2; drum.position.set(-1.76, 1.70, fz); drum.castShadow = true;
    chassis.add(drum);
  });
  for (let i = 0; i < 5; i++) {
    const fin = makeBeveledBox(0.30, 0.08, 0.32, darkSteelMat, 0.018, 1, 1.8);
    fin.position.set(1.88, 1.56, -2.55 + i * 0.48); fin.rotation.z = 0.34;
    chassis.add(fin);
  }

  // Rear raised engine deck + twin angled exhaust pipes + amber heat vents
  const engDeck = makeBeveledBox(2.65, 0.36, 2.15, appliqueMat, 0.06, 2, 2.8);
  engDeck.position.set(0, 1.86, -2.42); chassis.add(engDeck);
  [-0.86, 0.86].forEach(ex => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.95, 10), darkSteelMat);
    stack.position.set(ex, 2.16, -3.52); stack.rotation.x = -0.34; stack.castShadow = true;
    chassis.add(stack);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.78), glowAmberMat);
    vent.position.set(ex, 2.05, -2.38); chassis.add(vent);
  });

  // --- C. WIDE HEAVY-PROPORTION ASYMMETRIC SINGLE TURRET (Full Track-Width Silhouette) ---
  const eTurretYaw = new THREE.Group();
  eTurretYaw.position.set(0, 1.78, 0.22);
  chassis.add(eTurretYaw);

  const tRing = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.76, 0.28, 24), darkSteelMat);
  tRing.position.y = 0.12; eTurretYaw.add(tRing);

  // Broad chamfered main turret hull matching dual-track outer width (~4.3m total with cheeks)
  const tProf = [
    [-2.35, 0.24], [1.95, 0.24], [2.32, 0.78], [1.55, 1.38],
    [-1.15, 1.44], [-2.55, 1.30], [-2.70, 0.68]
  ];
  const tMain = makeSideExtruded(tProf, 3.25, armorMat, 0.09, 2.8);
  eTurretYaw.add(tMain);

  // Broad stepped upper roof armor plate + grab rails
  const tRoof = makeBeveledBox(2.86, 0.20, 2.78, appliqueMat, 0.06, 2, 2.6);
  tRoof.position.set(0, 1.46, -0.22); eTurretYaw.add(tRoof);

  // Wide sloped side cheeks + 3 staggered bolted ERA/applique slabs flush with outer track width (x ~= ±2.18)
  [-1, 1].forEach(side => {
    const cheek = makeBeveledBox(0.62, 0.96, 2.70, armorMat, 0.065, 2, 2.6);
    cheek.position.set(side * 1.82, 0.80, 0.12);
    cheek.rotation.y = -side * 0.12;
    cheek.rotation.z = side * 0.18;
    eTurretYaw.add(cheek);

    for (let k = 0; k < 3; k++) {
      const slab = makeBeveledBox(0.24, 0.66 - k * 0.04, 0.74, appliqueMat, 0.035, 2, 2.2);
      slab.position.set(side * (2.12 - k * 0.06), 0.82, 0.96 - k * 0.82);
      slab.rotation.y = -side * 0.14;
      slab.rotation.z = side * 0.18;
      eTurretYaw.add(slab);
    }
  });

  // Wide Hammerhead Rear Bustle matching outer track stance + Shell Ejection Hatch
  const bustlePlan = [
    [-1.88, -0.84], [1.88, -0.84], [2.16, -0.46], [2.16, 0.66],
    [1.90, 0.86], [-1.90, 0.86], [-2.16, 0.66], [-2.16, -0.46]
  ];
  const bustle = makePlanExtruded(bustlePlan, 1.02, armorMat, 0.08, 2.8);
  bustle.position.set(0, 1.02, -2.55);
  eTurretYaw.add(bustle);

  const bustleCap = makeBeveledBox(3.18, 0.22, 1.28, appliqueMat, 0.05, 2, 2.6);
  bustleCap.position.set(0, 1.56, -2.55); eTurretYaw.add(bustleCap);

  // Rear shell ejection port + hinged hatch
  const ejHatchPivot = new THREE.Group();
  ejHatchPivot.position.set(0, 1.22, -3.42);
  const ejDoor = makeBeveledBox(0.84, 0.46, 0.09, appliqueMat, 0.02, 2, 2.0);
  ejDoor.position.set(0, -0.23, -0.02);
  ejHatchPivot.add(ejDoor);
  eTurretYaw.add(ejHatchPivot);

  // --- RIGHT TURRET FLANK: SEALED ARMORED EO/IR CASEMATE + RED SHTORA LENS (FLUSH WITH WIDE CHEEK) ---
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

  // Commander cupola (right roof) + 3-tube smoke launchers (front-left cheek) + rear-right mini radar + whip antennas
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

  // --- STANDARD CIRCULAR HARDPOINT SLOT ON TURRET ROOF (FOR REUSED MODULAR SUB-TURRETS) ---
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

  // --- ROOF-MOUNTED AUXILIARY MACHINE GUN (12.7mm RWS ON TURRET ROOF — PERMANENT) ---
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

  // --- D. SINGLE 125MM HEAVY MAIN GUN (PITCH PIVOT + RECOIL) ---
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

  Object.assign(root.userData, { segs, totalLen });
  const named = { chassis, turretYaw: eTurretYaw, gunPitch: eGunPitch, barrelGrp: eBarrelGrp, flash: eFlash, auxMgHead, mgBarrelGrp, radarRig: eRadarRig, ejHatchPivot, halo: eHalo, slotMount: eSlotMount, slotRing: eSlotRing, shoeMesh };
  for (const [name, part] of Object.entries(named)) part.name = name;
  for (const { mesh, side, radius } of escortWheels) mesh.userData.wheel = { side, radius };
  return { root, shoes: escortShoes };
}

let mold;
const dummy = new THREE.Object3D();
/** 본을 버린다. 전투 화면은 모양을 합친 뒤 본의 도형을 들고 있을 필요가 없다. */
export function forgetEscortMold() { mold = undefined; }

/** HT-01 한 대. `slotWeaponId` 는 포탑 뒤 자리에 얹을 부포(agl·kashtan·cram·hmg·flamer)이고, 비우면 빈 자리다. 여러 대가 도형과 재질을 나눠 쓴다. */
export function buildEscortTankMesh(slotWeaponId) {
  mold ??= shapeEscortTank();
  const root = mold.root.clone(true), { segs, totalLen } = mold.root.userData, { shoes } = mold, tank = { root }, wheels = [];
  root.name = 'HT-01'; root.userData = {};
  root.traverse(part => {
    if (part.name && part !== root) tank[part.name] = part;
    if (part.userData.wheel) wheels.push({ mesh: part, ...part.userData.wheel });
  });
  // 포구 섬광은 한 대씩 따로 밝아진다.
  tank.flash.material = tank.flash.material.clone();
  tank.slotRing.material = tank.slotRing.material.clone();
  let slotMod = null;
  if (slotWeaponId) { slotMod = createWeaponModule(slotWeaponId); tank.slotMount.add(slotMod); }
  else tank.slotRing.material.opacity = 0.78;
  /** 궤도판을 시안의 식으로 놓는다. 값은 고리 한 바퀴를 1 로 센 거리다. */
  const updateShoes = (offL, offR) => {
    for (let i = 0; i < shoes.length; i++) {
      const it = shoes[i];
      const u = ((it.phase + (it.side > 0 ? offL : offR)) % 1 + 1) % 1;
      const dist = u * it.totalLen;
      let seg = it.segs[0];
      for (let j = 0; j < it.segs.length; j++) {
        if (dist >= it.segs[j].start && dist <= it.segs[j].start + it.segs[j].len) { seg = it.segs[j]; break; }
      }
      const t = (dist - seg.start) / (seg.len || 1);
      const z = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
      const y = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
      dummy.position.set(it.px, y, it.pz + z);
      dummy.rotation.set(-seg.ang, 0, 0);
      dummy.scale.set(it.widthX, 0.78, 0.78);
      dummy.updateMatrix();
      tank.shoeMesh.setMatrixAt(i, dummy.matrix);
    }
    tank.shoeMesh.instanceMatrix.needsUpdate = true;
  };
  updateShoes(0, 0);
  return Object.assign(tank, {
    slotMod, slotKind: slotWeaponId ?? 'empty', recoil: 0, mgRecoil: 0, flashLife: 0, hatchTimer: 0, hatchAng: 0,
    wheels, shoes, segs, totalLen, updateShoes,
    /** 왼쪽과 오른쪽 궤도가 구른 거리(m). `roll` 은 앞으로 갈 때 + 다. */
    tracks: { left: 0, right: 0 },
    roll(left, right) {
      const { tracks } = this;
      tracks.left += left; tracks.right += right;
      this.updateShoes(-tracks.left / totalLen, -tracks.right / totalLen);
    },
  });
}

/** 시안의 매 프레임 움직임 가운데 조준과 무관한 것: 레이더, 후광, 기관총의 반동, 탄피 해치. 포신의 반동은 우리 전차 주포의 값이다. */
export function idleEscortTank(tank, dt, pulse) {
  tank.radarRig.rotation.y += dt * 1.55;
  tank.halo.material.opacity = 0.38 + (pulse - 1.26) * 0.36;
  if (tank.recoil > 0) {
    tank.recoil = Math.max(0, tank.recoil - dt * MAIN_SALVO.recoilPerSecond);
    tank.barrelGrp.position.z = 0.25 - tank.recoil * MAIN_SALVO.recoilM;
  }
  if (tank.mgRecoil > 0) {
    tank.mgRecoil = Math.max(0, tank.mgRecoil - dt * 10.0);
    tank.mgBarrelGrp.position.z = -tank.mgRecoil * 0.14;
  }
  if (tank.flashLife > 0) {
    tank.flashLife = Math.max(0, tank.flashLife - dt * 4.5);
    tank.flash.material.opacity = tank.flashLife * 0.9;
  }
  if (tank.hatchTimer > 0) tank.hatchTimer = Math.max(0, tank.hatchTimer - dt);
  tank.hatchAng += ((tank.hatchTimer > 0 ? 1.75 : 0) - tank.hatchAng) * Math.min(1, dt * 12.0);
  tank.ejHatchPivot.rotation.x = tank.hatchAng;
}
