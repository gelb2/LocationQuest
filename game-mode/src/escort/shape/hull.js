// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// HT-01 의 차체: 경사 장갑, 앞 램과 전조등, 연료통, 기관실. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 치수를 그대로 쓴다.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, makeBeveledBox, makeSideExtruded, trussMat } from '../../tank/materials.js';

export function escortHull(chassis) {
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
}
