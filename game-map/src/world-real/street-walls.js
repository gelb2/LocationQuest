import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';

const step = 4;

/** Garden and retaining walls, and the stones along the low bank, where the city records their lines. */
export function assembleWalls(group, rows, ground, carriageway, { garden, concrete }, taken) {
  const batches = { garden_wall: new GeometryBatch(), retaining_wall: new GeometryBatch() }, rocks = [];
  for (const { id, role, path, heightM } of rows) {
    for (let index = 1; index < path.length; index++) {
      const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < .3) continue;
      if (role === 'revetment') {
        for (let at = .5; at < length; at += 1.25) {
          const seed = hashId(id + index + ':' + at), side = (seed % 100 / 100 - .5) * 1.7;
          const x = a[0] + (b[0] - a[0]) * at / length + (b[1] - a[1]) / length * side, z = a[1] + (b[1] - a[1]) * at / length - (b[0] - a[0]) / length * side;
          // They lie at the foot of the bank, not on a street above it.
          const y = ground(x, z);
          if (y - Math.min(ground(x - 2.5, z), ground(x + 2.5, z), ground(x, z - 2.5), ground(x, z + 2.5)) < 1.6) rocks.push([x, y, z, seed]);
        }
        continue;
      }
      // A wall recorded in the middle of a street is the barrier between its lanes.
      const barrier = carriageway((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), batch = batches[barrier ? 'retaining_wall' : role];
      if (!batch) continue;
      const count = Math.ceil(length / step), at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
      for (let piece = 0; piece < count; piece++) {
        const wall = wallFrame(at(piece / count), at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0);
        if (taken([x, z])) continue;
        // A retaining wall stands against the higher side of the ground it holds.
        const across = [-1.6, 1.6].map(reach => wall.at(wall.length / 2, 0, reach)).map(([px, , pz]) => ground(px, pz));
        const low = Math.min(...across, ground(x, z)), top = barrier ? low + .82 : role === 'garden_wall' ? low + 1.75 : Math.max(...across) + Math.min(1.1, heightM ?? .8);
        relief(batch, wall, 0, wall.length, low - .4, top, -.11, .11);
        relief(batch, wall, 0, wall.length, top, top + .09, -.17, .17);
      }
    }
  }
  for (const [role, material] of [['garden_wall', garden], ['retaining_wall', concrete]]) {
    const mesh = addBatch(group, batches[role], material, { cast: true });
    if (mesh) mesh.name = 'Street walls';
  }
  if (!rocks.length) return;
  const stone = new THREE.DodecahedronGeometry(.62, 0), mesh = new THREE.InstancedMesh(stone, new THREE.MeshStandardMaterial({ name: 'Bank stones', roughness: .92 }), rocks.length);
  const model = new THREE.Object3D(), tint = new THREE.Color();
  rocks.forEach(([x, y, z, seed], index) => {
    const size = .62 + (seed >>> 8) % 60 / 100;
    model.position.set(x, y + .05, z);
    model.rotation.set(seed % 7, seed % 11, seed % 5);
    model.scale.set(size * 1.25, size * .72, size);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
    mesh.setColorAt(index, tint.set(['#8d8b84', '#a19d92', '#77776f', '#918775'][seed % 4]));
  });
  mesh.name = 'Bank stones';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
