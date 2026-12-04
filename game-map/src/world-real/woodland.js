import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodland } from '../mapped/woodland.js';
import { crownShape, treeSurfaces } from './tree-materials.js';

const chunk = 260;
const tones = ['#5f7a45', '#4f6c3c', '#728648', '#586f40', '#7f8c4c'];
function treeGeometry(compact) {
  const crown = compact ? new THREE.IcosahedronGeometry(1, 0) : crownShape(), trunk = new THREE.CylinderGeometry(.05, .08, .5, 5, 1, true).toNonIndexed();
  // Rounded normals keep the few faces of a crown from showing.
  const { position, normal } = crown.attributes, outward = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) normal.setXYZ(i, ...outward.fromBufferAttribute(position, i).normalize());
  crown.scale(.5, .42, .5).translate(0, .62, 0);
  trunk.translate(0, .2, 0);
  for (const [geometry, shade] of [[crown, [1, 1, 1]], [trunk, [.9, .66, .6]]]) {
    const count = geometry.attributes.position.count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => shade).flat(), 3));
  }
  return mergeGeometries([crown, trunk]);
}

export function assembleWoodland(group, data, ground, compact) {
  const trees = woodland(data), chunks = new Map();
  for (const tree of trees) {
    const key = Math.floor(tree.x / chunk) + ':' + Math.floor(tree.z / chunk);
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(tree);
  }
  const geometry = treeGeometry(compact), material = treeSurfaces().crown;
  material.vertexColors = true;
  const transform = new THREE.Object3D(), tint = new THREE.Color();
  for (const rows of chunks.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
    rows.forEach(({ x, z, seed }, index) => {
      const height = 8 + (seed >>> 5) % 50 / 10, spread = 8.5 + (seed >>> 11) % 45 / 10;
      transform.position.set(x, ground(x, z) - .3, z);
      transform.rotation.y = seed % 628 / 100;
      transform.scale.set(spread, height, spread * (.85 + seed % 7 * .05));
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      mesh.setColorAt(index, tint.set(tones[seed % tones.length]));
    });
    mesh.name = 'Woodland';
    mesh.castShadow = !compact;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
