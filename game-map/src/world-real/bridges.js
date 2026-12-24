import { drain } from './steps.js';
import * as THREE from 'three';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { bridgeRails, deckThickness, openRails, railTop } from '../mapped/bridge-details.js';
import { addRailContacts } from './bridge-contacts.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

const railCell = 120;
/** 긴 다리의 난간 살은 수천 개다. 120m 칸마다 묶음을 나눠 시야 밖의 칸은 그리지 않는다. */
function boxesBetween(group, positions, material, name) {
  if (!positions.length)return;
  if (group.addCutBoxes) return group.addCutBoxes(positions, material);
  const geometry = new THREE.BoxGeometry(1,1,1), cells = new Map();
  for (const position of positions) {
    const [a, b] = position, key = Math.floor((a[0] + b[0]) / 2 / railCell) + ',' + Math.floor((a[2] + b[2]) / 2 / railCell);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(position);
  }
  for (const own of cells.values()) boxRow(group, geometry, own, material, name);
}
function boxRow(group, geometry, positions, material, name) {
  const mesh=new THREE.InstancedMesh(geometry,material,positions.length);
  const unit=new THREE.Vector3(1,0,0);
  const helper=new THREE.Object3D();
  positions.forEach(([a,b,width,height],index)=>{
    const diff=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    helper.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    helper.quaternion.setFromUnitVectors(unit,diff.clone().normalize());
    helper.scale.set(diff.length(),height,width);helper.updateMatrix();
    mesh.setMatrixAt(index,helper.matrix);
  });
  mesh.name=name;
  if(ownership.on)mesh.userData.rails=true;
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
}

/** A row of flat stones a stride apart, their tops just above the water. */
function steppingStones({ endpoints: [[ax, az], [bx, bz]], widthM }, waterY) {
  const length = Math.hypot(bx - ax, bz - az), count = Math.floor(length / .95), wide = widthM * .42, [dx, dz] = [(bx - ax) / length, (bz - az) / length];
  return Array.from({ length: count }, (_, index) => {
    const at = (index + .5) * length / count, [x, z] = [ax + dx * at, az + dz * at];
    return [[x - dz * wide / 2, waterY, z + dx * wide / 2], [x + dz * wide / 2, waterY, z - dx * wide / 2], .62, .74 + index % 3 * .05];
  });
}

/** Raised footways along the rails of a road bridge. */
function footway(batch, deck, { start, end, normal }, y) {
  const inside = [1, -1].find(sign => containsPoint(deck, [0, 1].map(axis => (start[axis] + end[axis]) / 2 + normal[axis] * sign * 2)));
  if (!inside || deck.widthM < 8) return;
  const wide = Math.min(2.8, deck.widthM * .16);
  const at = ([x, z], depth, lift) => [x + normal[0] * inside * depth, y + lift, z + normal[1] * inside * depth];
  const [a, b, c, d] = [at(start, 0, .17), at(end, 0, .17), at(end, wide, .17), at(start, wide, .17)];
  const [e, f] = [at(end, wide, 0), at(start, wide, 0)];
  for (const triangle of [[a, b, c], [a, c, d], [d, c, e], [d, e, f]]) batch.triangle(...triangle);
}

export const assembleBridges = (...args) => drain(bridgeSteps(...args));

export function* bridgeSteps(group, bridges, water, mats, waterY = 0, own = () => false, lines = []) {
  const roads = new GeometryBatch(), paths = new GeometryBatch(), footways = new GeometryBatch(), sides = new GeometryBatch(), rails = [], curbs = [], stones = [];
  for (const item of bridges) {
    yield;
    ownership.id = item.id;
    if (item.stones) {
      stones.push(...steppingStones(item, waterY));
      continue;
    }
    const y = item.deckY, road = item.widthM >= (item.source === 'bridges' ? 8 : 6);
    sides.walls(item, y - deckThickness, y);
    const at = ([x, z], height) => [x, y + height, z];
    const railRuns = openRails(item, bridgeRails(item, water), lines);
    (road ? roads : paths).floor(item, () => y);
    if (road && item.crossesWater) {
      // 투명한 접지 그림자는 절단할 때 쓰지 않는다. 원래 재질·도형·메시의 난수 순서만 유지한다.
      if (!group.addCutBatch) addRailContacts(group, item, railRuns);
      else if (railRuns.length) for (let i = 0; i < 12; i++) Math.random();
    }
    for (const run of railRuns) {
      const { start, end, posts } = run;
      if (road) footway(footways, item, run, y);
      // A photographed bridge brings its own rails.
      if (own(item, run)) continue;
      curbs.push([at(start, .045), at(end, .045), .38, .19]);
      rails.push([at(start, railTop - .055), at(end, railTop - .055), .18, .11]);
      rails.push([at(start, .56), at(end, .56), .12, .09]);
      for (const point of posts) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
  }
  yield;
  const add = (batch, material, name, options) => { const mesh = addBatch(group, batch, material, options); if (mesh) mesh.name = name; };
  add(roads, mats.deck, 'Bridge decks', { cast: true });
  add(paths, mats.bridge, 'Bridge paths', { cast: true });
  add(footways, mats.kerb, 'Bridge footways');
  add(sides, mats.bridge, 'Bridge sides', { cast: true });
  boxesBetween(group, curbs, mats.bridge, 'Bridge curbs');
  boxesBetween(group, stones, mats.bridge, 'Stepping stones');
  boxesBetween(group, rails, mats.darkMetal, 'Bridge rails');
}
