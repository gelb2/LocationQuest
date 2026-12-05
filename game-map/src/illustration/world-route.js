// 정본: [3D 에셋의 지형과 모델 제작](../../../design/ASSET-BUILD-CANON.md#지형과-모델-제작)
import * as THREE from 'three';
import { points, routeEnd, routePosition, trail } from '../layout.js';

export function buildWalkingRoute(scene, deckHeight) {
  const dummy = new THREE.Object3D();
  const route=[];
  for(let distance=2;distance<routeEnd;distance+=3.6){
    const [x,z]=routePosition(distance);
    const [nextX,nextZ]=routePosition(distance+1.34);
    const height=deckHeight(x,z)+.022;
    route.push([x,height,z,Math.atan2(nextX-x,nextZ-z)]);
  }
  const routeColor=new THREE.MeshBasicMaterial({color:'#f5c664',toneMapped:false});
  const routeTicks=new THREE.InstancedMesh(new THREE.BoxGeometry(.17,.024,1.1),routeColor,route.length);
  route.forEach(([x,y,z,yaw],index)=>{
    dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(1);
    dummy.updateMatrix();routeTicks.setMatrixAt(index,dummy.matrix);
  });
  scene.add(routeTicks);
  const pinMeshes=[];
  const pinRoot=new THREE.Group();scene.add(pinRoot);
  points.forEach(({at},index)=>{
    const [x,z]=trail[at];
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(2.33,2.33,.38),new THREE.MeshBasicMaterial({color:'#e7ce78',toneMapped:false}));
    mesh.position.set(x,deckHeight(x,z)+3.8,z);
    mesh.rotation.z=Math.PI/4;
    mesh.userData.pointIndex=index;
    pinMeshes.push(mesh);pinRoot.add(mesh);
  });
  return pinMeshes;
}
