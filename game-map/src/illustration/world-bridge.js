import * as THREE from 'three';
import { bridge } from '../layout.js';
import { sampleBridgeDeck } from '../bridge-surface.js';

export function assembleFootbridge(scene, bridgeAsset, concrete, metal) {
  const gltfMaps=maps=>Object.fromEntries(Object.entries(maps).map(([slot,texture])=>{
    const map=texture.clone();
    map.flipY=false;
    map.needsUpdate=true;
    return [slot,map];
  }));
  const bridgeConcrete=gltfMaps(concrete);
  const bridgeMetal=gltfMaps(metal);
  let mixer;
  const bridgeMesh=bridgeAsset.scene;
  bridgeMesh.position.set(bridge.x,0,bridge.z);
  bridgeMesh.traverse(node=>{
    if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}
    if(/Weathered concrete|Concrete deck/.test(node.material?.name)){
      Object.assign(node.material,bridgeConcrete);
      node.material.aoMapIntensity=.52;
      node.material.normalScale.set(.54,.54);
    }
    if(node.material?.name==='River patinated steel'){
      Object.assign(node.material,bridgeMetal);
      node.material.color.set('#62b2a1');
      node.material.normalScale.set(.32,.32);
      node.material.roughness=.76;
    }
  });
  scene.add(bridgeMesh);
  const deckHeight=sampleBridgeDeck(bridgeMesh);
  if(bridgeAsset.animations.length){
    mixer=new THREE.AnimationMixer(bridgeMesh);
    mixer.clipAction(bridgeAsset.animations[0]).play();
  }
  return { bridgeMesh, deckHeight, mixer };
}
