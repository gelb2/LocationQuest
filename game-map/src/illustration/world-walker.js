import * as THREE from 'three';
import { material } from './material.js';

export function buildWalker(scene, { fixtures, timber, shadeTop }) {
  const actor=new THREE.Group();
  const bodyMat=material('#a95d32',.83);
  const collarMat=material('#622e22',.82);
  const cuffMat=material('#c78751',.88);
  const bootMat=material('#46352b',.93);
  const pantsMat=material('#313e44');
  const skinMat=material('#c7956c');
  const body=(geo,mat,x,y,z)=>{
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;actor.add(mesh);return mesh;
  };
  body(new THREE.CapsuleGeometry(.46,.63,4,8),bodyMat,0,1.43,0);
  body(new THREE.SphereGeometry(.33,10,8),skinMat,0,2.27,0);
  const arms=[];
  const legs=[];
  for(const side of [-1,1]){
    const shoulder=new THREE.Group();
    shoulder.position.set(side*.42,1.76,.012);
    const sleeve=body(new THREE.CapsuleGeometry(.113,.43,4,8),cuffMat,0,-.24,0);
    const hand=body(new THREE.SphereGeometry(.096,8,6),skinMat,0,-.49,.017);
    shoulder.add(sleeve,hand);actor.add(shoulder);arms.push(shoulder);
    const hip=new THREE.Group();
    hip.position.set(side*.173,.89,0);
    const leg=body(new THREE.CapsuleGeometry(.132,.53,4,8),pantsMat,0,-.35,0);
    const boot=body(new THREE.BoxGeometry(.25,.17,.40),bootMat,0,-.793,.076);
    hip.add(leg,boot);actor.add(hip);legs.push(hip);
  }
  body(new THREE.TorusGeometry(.252,.06,6,14),collarMat,0,1.91,0).rotateX(Math.PI/2);
  body(new THREE.SphereGeometry(.327,12,8,0,Math.PI*2,0,Math.PI*.55),collarMat,0,2.31,0);
  body(new THREE.BoxGeometry(.62,.71,.36),fixtures,0,1.48,-.36);
  body(new THREE.BoxGeometry(.52,.18,.044),timber,0,1.56,-.553);
  body(new THREE.BoxGeometry(.31,.1,.048),shadeTop,0,1.65,-.556);
  body(new THREE.BoxGeometry(.14,.41,.044),collarMat,0,1.38,-.56);
  scene.add(actor);
  let stride = 0;
  return {
    position(at, height, previous, step) {
      actor.position.set(at[0], height, at[1]);
      if(step>.01){
        actor.rotation.y=Math.atan2(at[0]-previous[0],at[1]-previous[1]);
        stride+=step;
        const swing=Math.sin(stride*1.5);
        for(const [index,leg] of legs.entries()){
          leg.rotation.x=swing*(index===0?.49:-.49);
          arms[index].rotation.x=-leg.rotation.x*.72;
        }
      }else{
        for(const joint of [...legs,...arms])joint.rotation.x*=.84;
      }
    },
  };
}
