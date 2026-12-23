// 정본: [탱크와 적을 그리는 방법](../../README.md#탱크와-적을-그리는-방법)
// 부포가 함께 쓰는 받침과 재질.
import * as THREE from '../compat/three.js';
import { darkSteelMat } from './materials.js';

export const radomeMat = new THREE.MeshStandardMaterial({ color: 0xd2d5d8, roughness: 0.38, metalness: 0.18 });
export const missileMat = new THREE.MeshStandardMaterial({ color: 0x454c46, roughness: 0.62, metalness: 0.55 });

export function makeMountBase() {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.16, 14), darkSteelMat);
  b.position.y = 0.08; b.castShadow = true; return b;
}
