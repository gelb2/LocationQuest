// 정본: [무장고](../../../../design/BATTLE-CANON.md#무장고)
// 발사관 네 칸을 묶는 틀: 십자 등뼈, 죔쇠, 옆 레일, 위아래 판.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, makeBeveledBox } from '../materials.js';

export function losatFrame(pitchGrp) {
  // Central cruciform structural spine locking all 4 rectangular cells
  const spineH = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 2.20), darkSteelMat);
  spineH.position.set(0, 0, 0.28);
  pitchGrp.add(spineH);

  const spineV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 2.20), darkSteelMat);
  spineV.position.set(0, 0, 0.28);
  pitchGrp.add(spineV);

  // Heavy beveled armored cradle clamp bands
  [-0.18, 0.74].forEach(cz => {
    const cradle = makeBeveledBox(0.72, 0.72, 0.20, appliqueMat, 0.04, 2, 1.8);
    cradle.position.set(0, 0, cz);
    cradle.castShadow = true;
    pitchGrp.add(cradle);
  });

  // Side trunnion tie-rails, top armor shield, and bottom stiffening plate
  [-0.35, 0.35].forEach(rx => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 1.12), darkSteelMat);
    rail.position.set(rx, 0, 0.28);
    pitchGrp.add(rail);
  });

  const topShield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.065, 1.16), armorMat);
  topShield.position.set(0, 0.355, 0.28);
  topShield.castShadow = true;
  pitchGrp.add(topShield);

  const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.86), armorMat);
  topRib.position.set(0, 0.395, 0.28);
  pitchGrp.add(topRib);

  const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 1.12), darkSteelMat);
  bottomPlate.position.set(0, -0.34, 0.28);
  pitchGrp.add(bottomPlate);
}
