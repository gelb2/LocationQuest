import * as THREE from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { buildingStyle } from '../mapped/spatial.js';
import { bridgeRails } from '../mapped/bridge-details.js';
import { facadeSkirt, railTop } from '../mapped/object-reflections.js';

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

export function assembleStructures(group, data, mats) {
  const roofs=mats.roofs.map(()=>new GeometryBatch());
  const walls=mats.facades.map(()=>new GeometryBatch());
  for(const item of data.structures.buildings){
    const style=buildingStyle(item), roofY=item.baseY+item.heightM;
    roofs[style].floor(item,()=>roofY);
    walls[style].walls(item,item.baseY-facadeSkirt,roofY,true);
  }
  roofs.forEach((batch,i)=>addBatch(group,batch,mats.roofs[i],{cast:true}));
  walls.forEach((batch,i)=>addBatch(group,batch,mats.facades[i],{cast:true}));
  const decks = new GeometryBatch(), sides = new GeometryBatch(), rails = [], curbs = [];
  for(const item of data.mobility.bridges){
    const y=item.deckY;
    decks.floor(item,()=>y);
    sides.walls(item,y-.82,y);
    const at = ([x, z], height) => [x, y + height, z];
    for (const { start, end, posts } of bridgeRails(item, data.surface.water)) {
      curbs.push([at(start, .045), at(end, .045), .38, .19]);
      rails.push([at(start, railTop - .055), at(end, railTop - .055), .18, .11]);
      rails.push([at(start, .56), at(end, .56), .12, .09]);
      for (const point of posts) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
  }
  addBatch(group, decks, mats.deck, { cast: true });
  addBatch(group, sides, mats.bridge, { cast: true });
  boxesBetween(group, curbs, mats.bridge);
  boxesBetween(group, rails, mats.darkMetal);
}
