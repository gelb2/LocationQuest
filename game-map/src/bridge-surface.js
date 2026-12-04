import { Raycaster, Vector3 } from 'three';
import { bridge, bridgeHeight } from './layout.js';

export function sampleBridgeDeck(model) {
  const deck=[];
  model.traverse(object=>{
    if(object.isMesh&&object.material.name.startsWith('Concrete deck '))deck.push(object);
  });
  if(deck.length===0)throw new Error('보행교 상판을 열 수 없습니다.');
  model.updateWorldMatrix(true,true);
  const start=bridge.z-bridge.length/2;
  const end=bridge.z+bridge.length/2;
  const spacing=.25;
  const ray=new Raycaster(new Vector3(bridge.x,20,0),new Vector3(0,-1,0));
  const samples=[];
  for(let z=start;z<=end;z+=spacing){
    ray.ray.origin.z=z;
    const [hit]=ray.intersectObjects(deck);
    samples.push(hit?.point.y??bridgeHeight(bridge.x,z));
  }
  return (x,z)=>{
    if(Math.abs(x-bridge.x)>.01||z<start||z>end)return bridgeHeight(x,z);
    const offset=(z-start)/spacing;
    const lower=Math.floor(offset);
    const low=samples[lower],high=samples[lower+1]??low;
    return low+(high-low)*(offset-lower);
  };
}
