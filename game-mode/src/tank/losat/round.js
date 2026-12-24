// 정본: [무장고](../../../../design/BATTLE-CANON.md#무장고)
// 날아가는 LOSAT 탄.
import * as THREE from '../../compat/three.js';
import { appliqueMat, darkSteelMat, glowAmberMat, gunMetalMat } from '../materials.js';
import { missileMat } from '../modules-shared.js';

function finShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.75, 0.06);
  s.lineTo(-0.44, 0.06);
  s.lineTo(-0.61, 0.21);
  s.lineTo(-0.77, 0.21);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: false,
    steps: 1
  });
  geo.translate(0, 0, -0.008);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function makeLOSATRound() {
  const grp = new THREE.Group();

  // Sharp tungsten kinetic penetrator tip (+z forward)
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.048, 0.24, 12), gunMetalMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.73;
  grp.add(tip);

  // Tapered penetrator nosecone fairing
  const ogive = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.09, 0.24, 12), darkSteelMat);
  ogive.rotation.x = Math.PI / 2;
  ogive.position.z = 0.50;
  grp.add(ogive);

  // Forward attitude-control thruster band
  const fwdBand = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.10, 12), appliqueMat);
  fwdBand.rotation.x = Math.PI / 2;
  fwdBand.position.z = 0.34;
  grp.add(fwdBand);

  // Main hypervelocity rocket motor fuselage
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.98, 14), missileMat);
  body.rotation.x = Math.PI / 2;
  body.position.z = -0.18;
  body.castShadow = true;
  grp.add(body);

  const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.06, 12), darkSteelMat);
  midBand.rotation.x = Math.PI / 2;
  midBand.position.z = -0.18;
  grp.add(midBand);

  // Tapered boat-tail and exhaust nozzle
  const boatTail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.076, 0.12, 12), darkSteelMat);
  boatTail.rotation.x = Math.PI / 2;
  boatTail.position.z = -0.72;
  grp.add(boatTail);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.082, 0.09, 12), gunMetalMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = -0.805;
  grp.add(nozzle);

  const exhaustGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.02, 10), glowAmberMat);
  exhaustGlow.rotation.x = Math.PI / 2;
  exhaustGlow.position.z = -0.845;
  grp.add(exhaustGlow);

  // 4 cruciform swept tail stabilizer fins
  const finGeo = finShape();
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, darkSteelMat);
    fin.rotation.z = (i * Math.PI) / 2;
    grp.add(fin);
  }

  return grp;
}
