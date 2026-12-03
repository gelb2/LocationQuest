import * as THREE from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { bridgeRails, deckThickness, railTop } from '../mapped/bridge-details.js';
import { addRailContacts } from './bridge-contacts.js';

function boxesBetween(group, positions, material) {
  if (!positions.length)return;
  const geometry = new THREE.BoxGeometry(1,1,1);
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
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
}

export function assembleBridges(group, bridges, water, mats, approach) {
  const decks = new GeometryBatch(), sides = new GeometryBatch(), rails = [], curbs = [];
  for(const item of bridges){
    const y=item.deckY;
    const hasApproach = item.id === approach?.bridgeId;
    const outline = hasApproach ? { ...item, ring: approach.deckRing } : item;
    decks.floor(outline,()=>y);
    sides.walls(outline,y-deckThickness,y);
    const at = ([x, z], height) => [x, y + height, z];
    const railRuns = bridgeRails(item, water);
    for (const { start, end, posts } of railRuns) {
      curbs.push([at(start, .045), at(end, .045), .38, .19]);
      rails.push([at(start, railTop - .055), at(end, railTop - .055), .18, .11]);
      rails.push([at(start, .56), at(end, .56), .12, .09]);
      for (const point of posts) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
    if (hasApproach) addRailContacts(group, outline, railRuns);
  }
  addBatch(group, decks, mats.deck, { cast: true });
  addBatch(group, sides, mats.bridge, { cast: true });
  boxesBetween(group, curbs, mats.bridge);
  boxesBetween(group, rails, mats.darkMetal);
}
