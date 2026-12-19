import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { scene } from '../scene.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { addJongnoTower, addKyoboTower, addNamsanTower, addRefBuilding, addSamsungTower, refBuildings } from './buildings.js';


// --- PLACE SEOUL LANDMARKS (NAMSAN SUMMIT + JONGNO + GANGNAM) ---
// 광주 시험장(?field=gwangju)은 지도 자료의 건물을 세우므로 서울 시안 건물을 놓지 않는다.
if (!field.id) {
  addNamsanTower(-74, -76);
  addJongnoTower(40, -48);
  addKyoboTower(54, 34);
  addSamsungTower(-44, 32);

  // --- PLACE DETAILED SEOUL URBAN BUILDINGS (GROUNDED TO TERRAIN ELEVATION) ---
  [
    [-18.5,  -4.0, 10.0, 10.5,  9.0, 'brick'],
    [ 21.0,  -6.5,  9.2,  8.0,  8.4, 'officetel'],
    [-17.5,  24.0,  9.5, 11.8,  8.6, 'limestone'],
    [ 18.5,  25.0, 10.0, 13.5,  9.0, 'curtain'],
    [-34.0, -28.0, 14.0, 18.5, 12.0, 'limestone'],
    [ 36.0, -18.0, 14.0, 21.0, 12.0, 'curtain'],
    [ 74.0, -16.0, 16.0, 26.0, 14.0, 'curtain'],
    [-64.0,  10.0, 16.0, 24.0, 14.0, 'officetel'],
    [ 76.0,  52.0, 16.0, 22.0, 14.0, 'limestone'],
    [-56.0,  64.0, 14.0, 16.5, 12.0, 'brick'],
    [ 24.0,  76.0, 18.0, 25.0, 14.0, 'curtain'],
    [-26.0, -70.0, 16.0, 20.0, 14.0, 'officetel'],
    [ 60.0, -70.0, 16.0, 22.0, 14.0, 'limestone'],
    [  0.0, 102.0, 24.0, 30.0, 18.0, 'silver']
  ].forEach(b => addRefBuilding(...b));
}
scene.add(refBuildings);

let meshCount = 0, triCount = 0;
export const origMaterials = new Map();
const registerInspectable = root => {
  root.traverse(o => {
    if (o.isMesh && !o.userData.isHitProxy) {
      meshCount++;
      origMaterials.set(o, o.material);
      const geo = o.geometry;
      const baseTris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      triCount += o.isInstancedMesh ? baseTris * o.count : baseTris;
    }
  });
};
registerInspectable(tankRoot);
weaponModules.forEach(registerInspectable);
document.getElementById('stats').textContent =
  `조립 메쉬 ${meshCount}개 (모듈 부포 4종 포함) · 삼각형 ${Math.round(triCount).toLocaleString()}개`;
