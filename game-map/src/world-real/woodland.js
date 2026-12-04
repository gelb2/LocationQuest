import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { coverAt } from './surroundings.js';
import { crownShape, treeSurfaces } from './tree-materials.js';

const pitch = 10.5, chunk = 260;
const tones = ['#5f7a45', '#4f6c3c', '#728648', '#586f40', '#7f8c4c'];
const planted = new WeakMap();

const boxed = reach => shape => {
  const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
  return { shape, west: Math.min(...xs) - reach, east: Math.max(...xs) + reach, north: Math.min(...zs) - reach, south: Math.max(...zs) + reach };
};
const near = ({ west, east, north, south }, x, z) => x > west && x < east && z > north && z < south;
const touches = (item, x, z, reach) => near(item, x, z)
  && [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([dx, dz]) => containsPoint(item.shape, [x + dx, z + dz]));

/** Trees stand where the satellite land cover records them, clear of buildings, streets and the river. Places stay in view. */
export function woodland(data) {
  if (planted.has(data)) return planted.get(data);
  const { cover, buildings: distant } = data.elevation.surroundings;
  const { origin: [west, north], pitch: cell, cols, rows } = cover, covered = coverAt(cover);
  const buildings = data.structures.buildings.map(boxed(20));
  const roads = [...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces, ...data.street.parkingLots].map(boxed(6));
  const river = data.elevation.surroundings.water.map(([ring, ...holes]) => ({ ring, holes }));
  const wet = [...data.surface.water, ...data.surface.riverZone, ...river].map(boxed(9));
  const fields = data.surface.green.filter(shape => shape.role === 'pitch').map(boxed(5));
  const places = data.places.landmarks.filter(place => place.point && !place.live);
  const trees = [];
  for (let z = north + pitch; z < north + (rows - 1) * cell - pitch; z += pitch) {
    for (let x = west + pitch; x < west + (cols - 1) * cell - pitch; x += pitch) {
      const seed = hashId('wood:' + Math.round(x) + ':' + Math.round(z));
      const px = x + (seed % 100 / 100 - .5) * 8, pz = z + ((seed >>> 8) % 100 / 100 - .5) * 8;
      const chance = (seed >>> 16) % 100;
      if (buildings.some(item => near(item, px, pz))) continue;
      if (wet.some(item => touches(item, px, pz, 8)) || fields.some(item => near(item, px, pz))) continue;
      if (roads.some(item => touches(item, px, pz, 5))) continue;
      const kind = covered(px, pz);
      if (kind !== '0' && (kind !== '1' && kind !== '2' || chance > 5)) continue;
      if (distant.some(([bx, bz, length, width]) => Math.abs(px - bx) < length / 2 + 6 && Math.abs(pz - bz) < Math.max(length, width) / 2 + 6)) continue;
      const gap = Math.min(...places.map(({ point }) => Math.hypot(px - point[0], pz - point[1])));
      const density = 92;
      if (gap < 22 || chance > (gap < 75 ? density * .3 : density)) continue;
      trees.push({ x: px, z: pz, seed });
    }
  }
  planted.set(data, trees);
  return trees;
}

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
