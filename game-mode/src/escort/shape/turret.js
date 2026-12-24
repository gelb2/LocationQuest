// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 포탑: 몸체, 뺨 장갑, 뒤 탄약함과 배출구. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 치수를 그대로 쓴다.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, makeBeveledBox, makePlanExtruded, makeSideExtruded } from '../../tank/materials.js';

/** 포탑을 차체에 얹는다. 나머지 포탑 부품은 돌려준 turretYaw 에 단다. */
export function escortTurret(chassis) {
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
  return { turretYaw: eTurretYaw, ejHatchPivot };
}
