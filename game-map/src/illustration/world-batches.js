import * as THREE from 'three';

export function batchBlocks(sceneObjects, cube) {
  const batches=new Map();
  for(const item of sceneObjects.children.slice()){
    if(item.geometry!==cube)continue;
    const key=item.material.id+':'+Number(item.castShadow);
    const group=batches.get(key)??[];
    group.push(item);batches.set(key,group);
  }
  for(const group of batches.values()){
    const model=new THREE.InstancedMesh(cube,group[0].material,group.length);
    model.castShadow=group[0].castShadow;model.receiveShadow=true;
    group.forEach((item,index)=>{item.updateMatrix();model.setMatrixAt(index,item.matrix);item.removeFromParent();});
    sceneObjects.add(model);
  }
}
