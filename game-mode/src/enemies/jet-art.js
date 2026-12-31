import * as THREE from '../compat/three.js';
import { hpBgMat } from './assets.js';
import { buildUnit } from './factory/unit.js';
import { flyingSize, specOf } from './units/index.js';

export { bombCapacity } from './ordnance.js';

const jetDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b424a, roughness: 0.50, metalness: 0.62 });
const jetAbMat = new THREE.MeshBasicMaterial({ color: 0xff9a38, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
const jetShadowMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide });
const bombMat = new THREE.MeshStandardMaterial({ color: 0x3f4738, roughness: 0.68, metalness: 0.35 });
const bombNoseMat = new THREE.MeshStandardMaterial({ color: 0xd9b33a, roughness: 0.5, metalness: 0.3 });

export function buildFighterJetMesh(tier = 0, spec = specOf('jet')) {
  const unit = buildUnit('jet', spec, tier), { root, bodyPivot, pylonBombs } = unit, abCones = [];
  const shGrp = new THREE.Group();
  for (const [x, y, z, r] of unit.burners) { const ab = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, 3.8, 14), jetAbMat); ab.rotation.x = -Math.PI * 0.5; ab.position.set(x, y, z); bodyPivot.add(ab); abCones.push(ab); }
  const { L, S, W, wz, wr } = unit.shade; for (const [w, d, z] of [[W, L * 0.94, 0], [S * 0.94, wr, wz], [S * 0.5, L * 0.12, -L * 0.36]]) { const part = new THREE.Mesh(new THREE.PlaneGeometry(w, d), jetShadowMat); part.rotation.x = -Math.PI * 0.5; part.position.z = z; shGrp.add(part); }

  // HP bar
  const barW = 5.4;
  const hpGroup = new THREE.Group();
  hpGroup.position.y = 3.6;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(barW + 0.18, 0.44), hpBgMat);
  hpGroup.add(bg);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xff4d4d, side: THREE.DoubleSide });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(barW, 0.28), fillMat);
  fill.position.z = 0.02;
  hpGroup.add(fill);
  root.add(hpGroup);
  root.scale.setScalar(flyingSize.jet);
  hpGroup.scale.setScalar(1 / flyingSize.jet);

  return { root, bodyPivot, hpGroup, fill, fillMat, barW, abCones, pylonBombs, leadingEdges: unit.leadingEdges, shadowMesh: shGrp, spec };
}

// 폭탄은 한 번 만들어 두고 같은 지오메트리로 떨어뜨린다.
export const bombShape = (() => {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.3, 8), bombMat);
  body.rotation.x = Math.PI * 0.5;
  grp.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8), bombNoseMat);
  tip.rotation.x = Math.PI * 0.5; tip.position.z = 1.42;
  grp.add(tip);
  const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.55), jetDarkMat);
  fin1.position.z = -1.1; grp.add(fin1);
  const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.55), jetDarkMat);
  fin2.position.z = -1.1; grp.add(fin2);
  return grp;
})();
export const bombParts = bombShape.children;

