import * as THREE from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { buildingStyle, treeForm } from '../mapped/spatial.js';
import { bridgeRails } from '../mapped/bridge-details.js';
import { facadeSkirt, railTop } from '../mapped/object-reflections.js';
import { crownShape, treeSurfaces } from './tree-materials.js';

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

export function assembleVegetation(group, trees) {
  const materials = treeSurfaces();
  const crowns = new THREE.InstancedMesh(crownShape(), materials.crown, trees.length * 3);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .24, 1, 6),
    materials.trunk, trees.length);
  const transform=new THREE.Object3D();
  const greens=['#457755','#577d53','#759155','#74835d'];
  for (const [index,tree] of trees.entries()){
    const [x,z]=tree.point, info=treeForm(tree), y=tree.baseY;
    transform.rotation.set(0,0,0);
    transform.position.set(x,y+info.height*.31,z);transform.scale.set(1,info.height*.61,1);transform.updateMatrix();
    trunks.setMatrixAt(index,transform.matrix);
    for(let piece=0;piece<3;piece++){
      transform.position.set(x+(piece===1?-info.radius*.55:piece===2?info.radius*.57:0),
        y+info.height*(piece===0?.77:.63),z+(piece===2?info.radius*.35:0));
      transform.scale.set(info.radius*(piece===0?1:.72),info.height*.25,info.radius*.82);
      transform.rotation.set(piece*.22,info.variant+piece*.45,Math.sin(index)*.21);transform.updateMatrix();
      crowns.setMatrixAt(index*3+piece,transform.matrix);
      crowns.setColorAt(index*3+piece,new THREE.Color(greens[info.variant]).multiplyScalar(piece===0?1.12:.86));
    }
  }
  crowns.instanceMatrix.needsUpdate=trunks.instanceMatrix.needsUpdate=true;
  crowns.castShadow=trunks.castShadow=true;crowns.receiveShadow=trunks.receiveShadow=true;
  group.add(crowns,trunks);
}
