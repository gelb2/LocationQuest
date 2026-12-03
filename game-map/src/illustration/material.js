import * as THREE from 'three';

export function material(color, roughness = .73, metalness = .02) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
