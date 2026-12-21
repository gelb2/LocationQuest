import * as THREE from 'three';
import { indoors } from '../lighting.js';
import { detailLayer } from './detail-range.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { partsMaterial } from './parts.js';
import { assembleLotte } from './lotte-tower.js';
import { namsanTowerMeshes, towerSite } from './street-buildings/namsan-tower.js';
import own63 from './han-63.json' with { type:'json' };

export function farLandmarks(frame, [east, north], detail) {
  const group = new THREE.Group(), namsan = new THREE.Group(), lotte = new THREE.Group(), yeouido = new THREE.Group();
  const tx = towerSite[0] - east, tz = north - towerSite[1], base = 254;
  const tower = namsanTowerMeshes(namsan, { x: tx, z: tz, base }, () => base, detail);
  const point = frame.point(127.102679, 37.512554);
  const glass = partsMaterial('Far Lotte World Tower', detail, [0, -1000, 0]);
  assembleLotte(lotte, { point, floor: 11.35, isTower: true, name: 'Lotte World Tower' }, () => 11.35, glass);
  // The model has its own distant facade. Its separate near window mesh stays with the detailed tile.
  const nearGlass = lotte.children.find(mesh => mesh.isInstancedMesh);
  nearGlass?.dispose();
  nearGlass?.removeFromParent();

  // VWorld gis_buildings/11560000073990, as Seoul tile -17_4 records its outline and height.
  const [x, z] = frame.middle('-17_4'), { baseY, heightM } = own63;
  const shape = { ring: own63.ring.map(([dx, dz]) => [x + dx, z + dz]), holes: [] };
  const roof = new GeometryBatch(), walls = new GeometryBatch();
  roof.floor(shape, () => baseY + heightM);
  walls.walls(shape, baseY, baseY + heightM);
  addBatch(yeouido, roof, new THREE.MeshStandardMaterial({ color: '#b69b71', roughness: .72 }));
  addBatch(yeouido, walls, new THREE.MeshStandardMaterial({ color: '#c5a267', roughness: .32, metalness: .34, emissive: '#80572e', emissiveIntensity: .24 }));
  yeouido.name = '63 Building';
  group.add(namsan, lotte, yeouido);
  group.traverse(object => {
    object.layers.set(detailLayer);
    object.castShadow = object.receiveShadow = false;
  });
  const models = [[namsan, tx, tz, 25], [lotte, ...point, 45], [yeouido, x + own63.point[0], z + own63.point[1], 20]];
  return {
    group, models,
    update(target, inner, outer, cells, corner, size, shown) {
      for (const [model, x, z] of models) {
        const away = Math.hypot(x - target.x, z - target.z);
        const col = Math.floor((x - corner[0]) / size), row = Math.floor((z - corner[1]) / size);
        model.visible = shown && away < outer && !(away < inner && col >= 0 && col < 5 && row >= 0 && row < 5 && (cells >> (row * 5 + col) & 1));
      }
    },
    light(profile) {
      tower.material.userData.dusk.value = indoors(profile, .45);
      glass.userData.dusk.value = indoors(profile);
    },
    dispose() {
      const materials = new Set();
      group.traverse(({ geometry, material }) => {
        geometry?.dispose();
        if (material) materials.add(material);
      });
      for (const material of materials) material.dispose();
    },
  };
}
