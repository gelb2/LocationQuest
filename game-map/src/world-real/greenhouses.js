import * as THREE from 'three';
import { frameOf } from '../mapped/frame.js';
import { staged } from './stage-paint.js';
import { farColour } from './wall-far.js';

/** Plastic greenhouses in the fields the map marks. Their rows and size are display estimates. */
export function assembleGreenhouses(group, buildings) {
  const items = buildings.filter(item => item.role === 'greenhouse');
  if (!items.length) return;
  const arch = new THREE.CylinderGeometry(1, 1, 2, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(arch, staged(new THREE.MeshStandardMaterial({ color: '#dfe7e2', roughness: .38, side: THREE.DoubleSide }), 'wall', farColour()), items.length);
  const model = new THREE.Object3D();
  items.forEach((item, index) => {
    const { x, z, u, long, wide } = frameOf(item.ring);
    model.position.set(x, item.baseY - .1, z);
    model.rotation.y = -Math.atan2(u[1], u[0]);
    model.scale.set(long, item.heightM, wide);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
  });
  mesh.name = 'Greenhouses';
  mesh.userData.ringed = true;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
