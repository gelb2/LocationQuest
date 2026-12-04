import * as THREE from 'three';
import { material } from './material.js';
import { lights, benches } from '../layout.js';
import { shopSign } from '../surfaces.js';

export function buildPublicFixtures(sceneObjects, place, { stone, surfaces, fixtures, timber, lampMat, shadeTop }) {
  const plank=material('#86664c',.86);
  for(const [x,z] of [[66,79],[73,80]])place(13.6,.21,1.5,x,.12,z,stone,{cast:false});
  const shadeRoof=place(13.2,.24,8.9,67,4.7,80,surfaces.roof);
  shadeRoof.rotation.z=-.06;
  for(const x of [61.1,72.9]){
    for(const z of [76.2,83.7])place(.29,4.8,.29,x,2.4,z,fixtures);
    place(.30,.35,7.85,x,4.32,80,plank);
  }
  for(let x=61.4;x<73;x+=1.5)place(.13,.27,8.73,x,4.57,80,plank);
  for(let i=0;i<5;i++)place(1.5,.52,.6,63.7+i*1.75,.48,82.7,plank);
  for(let k=0;k<5;k++){
    const x=-118.5+k*3.4, z=-56.8+(k%2)*1.2;
    place(2.12,.18,1.3,x,1.0,z,timber);
    place(2.16,.16,1.36,x,.7,z,stone);
    for(const side of [-1,1]){
      place(.12,1,.14,x+side*.88,.51,z-.47,fixtures);
      place(.12,1,.14,x+side*.88,.51,z+.47,fixtures);
    }
    for(let box=-1;box<=1;box++){
      const crate=place(.48,.26,.35,x+box*.54,1.2,z-.12,box===1?shadeTop:plank);
      crate.rotation.y=(k+box)*.15;
    }
  }
  for(const [x,z] of [[-116,34],[-66,34],[15,37],[99,59]]){
    place(3.35,.15,1.17,x,.12,z,stone);
    place(.92,.85,.59,x+.95,.51,z,timber);
    place(.99,.16,.66,x+.95,.98,z,fixtures);
  }
  const kiosk=place(2.7,2.1,.13,-102,2.35,-45,fixtures);
  kiosk.rotation.y=.12;
  place(.18,3.6,.18,-103,1.8,-45,fixtures);
  place(.18,3.6,.18,-101,1.8,-45,fixtures);
  const markerLabel=new THREE.Mesh(new THREE.PlaneGeometry(2.5,1.85),
    new THREE.MeshStandardMaterial({map:shopSign('시장 입구',['#264f49','#ead4a1']),roughness:.8}));
  markerLabel.position.set(-102,2.35,-44.908);markerLabel.rotation.y=.12;sceneObjects.add(markerLabel);
  for(const [x,z] of lights){
    place(.15,4.2,.15,x,2.1,z,fixtures);
    place(.9,.11,.13,x+.38,4.2,z,fixtures);
    place(.56,.21,.34,x+.61,4.12,z,lampMat);
  }
  for(const [x,z] of benches){
    for(const dx of [-.72,.72])place(.12,.68,.68,x+dx,.34,z,fixtures);
    for(const dz of [-.22,0,.22]){
      place(1.95,.11,.17,x,.70,z+dz,timber);
      place(1.95,.13,.095,x,1.1+dz*.7,z-.33,timber);
    }
  }
}
