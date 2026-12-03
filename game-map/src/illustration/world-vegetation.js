import * as THREE from 'three';
import { material } from './material.js';
import { riverZ, seeded, trees, width } from '../layout.js';

export function buildRiverPlanting(scene, place) {
  const rng=seeded(11481);
  const leaves=['#435943','#687651','#556d49','#818056'];
  const twig=material('#6e6246',.89);
  const leafGeometry=new THREE.IcosahedronGeometry(1,2);
  const leafPositions=leafGeometry.attributes.position;
  for(let i=0;i<leafPositions.count;i++){
    const x=leafPositions.getX(i),y=leafPositions.getY(i),z=leafPositions.getZ(i);
    const scale=1+.17*Math.sin(x*12.5+y*5.2)*Math.cos(z*11.3-y*4.8)+.11*Math.sin((x-z)*7.2);
    leafPositions.setXYZ(i,x*scale,y*scale,z*scale);
  }
  leafGeometry.computeVertexNormals();
  const dummy=new THREE.Object3D();
  for(let k=0;k<4;k++){
    const cluster=trees.filter(t=>t.tint===k);
    const canopy=new THREE.InstancedMesh(leafGeometry,material(leaves[k],.87),cluster.length*8);
    const accents=new THREE.InstancedMesh(leafGeometry,material(leaves[(k+1)%4],.9),cluster.length*4);
    canopy.castShadow=true;canopy.receiveShadow=true;accents.castShadow=true;
    cluster.forEach((t,i)=>{
      const tall=t.tint===0?1.55:t.tint===3?.90:1.24;
      place(.29,t.size*tall,.29,t.x,t.size*tall*.5,t.z,twig);
      for(let j=0;j<12;j++){
        const s=t.size*(.26+rng()*.32);
        const level=j/11;
        const spread=t.tint===0?(1.53-level):1.24;
        dummy.position.set(t.x+(rng()-.5)*t.size*spread,t.size*(tall+level*.53),t.z+(rng()-.5)*t.size*spread);
        dummy.rotation.set(rng()*3,rng()*3,rng()*3);
        dummy.scale.set(s,s*.82,s*.92);dummy.updateMatrix();
        if(j<8)canopy.setMatrixAt(i*8+j,dummy.matrix);else accents.setMatrixAt(i*4+j-8,dummy.matrix);
      }
    });
    scene.add(canopy,accents);
  }
  const boulders=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),material('#777760',.93),74);
  boulders.receiveShadow=true;
  for(let i=0;i<74;i++){
    const x=rng()*305-153;
    dummy.position.set(x,-.39,riverZ(x)+(i%2===0?-1:1)*(width-.35-rng()*2.8));
    dummy.scale.set(.23+rng()*.84,.25+rng()*.78,.27+rng()*.66);
    dummy.rotation.set(rng()*3,rng()*4,rng()*3);dummy.updateMatrix();
    boulders.setMatrixAt(i,dummy.matrix);
  }
  scene.add(boulders);
}
