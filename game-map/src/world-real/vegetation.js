import * as THREE from 'three';
import { hashId, treeForm } from '../mapped/spatial.js';
import { crownShape, treeSurfaces } from './tree-materials.js';
import { makeCanopyCards } from './canopy-cards.js';

const greens = ['#718c56', '#587447', '#89964f', '#647851'];
const axis = new THREE.Vector3(0, 1, 0);

export function treeAssembly(tree) {
  const form = treeForm(tree);
  const seed = hashId(tree.id);
  const [x, z] = tree.point;
  const base = new THREE.Vector3(x, tree.baseY, z);
  const height = form.height;
  const spread = form.radius * [.83, .98, 1.09, .81][form.variant];
  const trunk = base.clone().add(new THREE.Vector3(0, height * .63, 0));
  const top = base.clone().add(new THREE.Vector3(.06 * spread, height * .82, -.06 * spread));
  const branches = Array.from({ length: 3 }, (_, index) => {
    const angle = (seed % 643) * .01 + index * 2.39996;
    const lift = .60 + ((seed >>> (index * 5)) % 11) * .019;
    const width = .46 + ((seed >>> (index * 5 + 2)) % 10) * .042;
    const root = base.clone().add(new THREE.Vector3(0, height * (.35 + index * .049), 0));
    const tip = base.clone().add(new THREE.Vector3(
      Math.cos(angle) * spread * width, height * lift, Math.sin(angle) * spread * width,
    ));
    return { root, tip, angle };
  });
  return { ...form, seed, base, trunk, top, spread, branches };
}

export function assembleVegetation(group, trees, compact) {
  if (!trees.length) return null;
  const materials = treeSurfaces();
  const crowns = new THREE.InstancedMesh(crownShape(), materials.crown, trees.length * 4);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.58, 1, 1, 7),
    materials.trunk, trees.length * 4);
  const leafCount = compact ? 4 : 7;
  const cards = makeCanopyCards(trees.length * leafCount);
  const transform = new THREE.Object3D();
  const vector = new THREE.Vector3();
  const tint = new THREE.Color(), leafTint = new THREE.Color('#cfdda3');

  function timber(index, root, tip, width) {
    vector.subVectors(tip, root);
    transform.position.copy(root).lerp(tip, .5);
    transform.scale.set(width, vector.length(), width);
    transform.quaternion.setFromUnitVectors(axis, vector.normalize());
    transform.updateMatrix();
    trunks.setMatrixAt(index, transform.matrix);
  }

  for (const [index, tree] of trees.entries()) {
    const { base, trunk, top, height, spread, branches, variant, seed } = treeAssembly(tree);
    timber(index * 4, base, trunk, height * .025);
    branches.forEach(({ root, tip }, piece) => timber(index * 4 + piece + 1, root, tip, height * .011));
    for (const [piece, center] of [top, ...branches.map(branch => branch.tip)].entries()) {
      const shape = piece === 0 ? 1 : .65 + ((seed >>> (piece * 3)) % 10) * .025;
      const tall = [.27, .23, .19, .31][variant];
      transform.position.copy(center);
      transform.scale.set(spread * shape, height * tall * shape, spread * shape * .8);
      transform.rotation.set(piece * .13, (seed % 360) * .018 + piece * .73, Math.sin(seed + piece) * .27);
      transform.updateMatrix();
      crowns.setMatrixAt(index * 4 + piece, transform.matrix);
      crowns.setColorAt(index * 4 + piece, tint.set(greens[variant]).multiplyScalar(piece === 0 ? 1 : .78));
    }
    for (let piece = 0; piece < leafCount; piece++) {
      const { tip, angle } = branches[piece % branches.length];
      const radius = spread * (piece < 3 ? .63 : .81);
      const turn = angle + (piece < 3 ? .2 : -.58);
      transform.position.copy(piece === 6 ? top : tip);
      transform.position.x += Math.cos(turn) * radius;
      transform.position.z += Math.sin(turn) * radius;
      transform.position.y += height * (.036 + ((seed >>> (piece * 3)) % 9) * .015);
      transform.rotation.set(-.5 + piece * .20, turn + piece * .21, angle * .50);
      transform.scale.set(radius * 2.25, radius * 1.76, 1);
      transform.updateMatrix();
      cards.setMatrixAt(index * leafCount + piece, transform.matrix);
      cards.setColorAt(index * leafCount + piece, tint.set(greens[variant]).lerp(leafTint, .62));
    }
  }
  crowns.castShadow = trunks.castShadow = true;
  crowns.receiveShadow = trunks.receiveShadow = true;
  cards.visible = false;
  group.add(crowns, trunks, cards);
  return cards;
}
