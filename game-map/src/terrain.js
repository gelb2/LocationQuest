import * as THREE from 'three';
import { river, riverZ, seeded, width } from './layout.js';

const limit=455;
const rim=285;
const samples=84;
const detail=42;
const maxBlendHeight=108;
const stageEdge=154;

export const landscapeRiver=[
  [-limit,river[0][1]-16],[-270,river[0][1]-8],
  ...river,
  [270,river.at(-1)[1]+22],[limit,river.at(-1)[1]+31],
];

function landscapeRiverZ(x) {
  if(x>=river[0][0] && x<=river.at(-1)[0])return riverZ(x);
  const east=landscapeRiver.findIndex(([at])=>at>=x);
  if(east<1)return landscapeRiver[0][1];
  const [a,y]=landscapeRiver[east-1];
  const [b,z]=landscapeRiver[east];
  return y+(z-y)*(x-a)/(b-a);
}

export function makeTerrain(side,material) {
  const positions=[],uv=[],color=[],indices=[];
  const columns=[...new Set([
    ...Array.from({length:samples+1},(_,i)=>(i/samples*2-1)*limit),
    ...landscapeRiver.map(([x])=>x),
  ])].sort((a,b)=>a-b);
  const noise=seeded(side===1?720014:194200);
  const variation=new THREE.Color();
  for(let row=0;row<=detail;row++){
    const depth=row/detail;
    for(const [col,x] of columns.entries()){
      const riverCenter=landscapeRiverZ(x);
      const z=riverCenter+side*(width+3+rim*depth);
      const cut=Math.min(1,Math.max(0,(Math.abs(x)-stageEdge)/78));
      const fade=Math.min(1,Math.max(0,(Math.abs(z)-95)/(side===1?140:87)));
      const uplift=Math.max(0,Math.sin(x*.018+1.7)*.44+Math.cos(x*.036-z*.013)*.20+.59);
      const ridge=Math.max(0,Math.sin(x*.083+z*.035)*Math.cos(z*.107-x*.033));
      const grain=(noise()-.48)*1.7;
      const elevation=fade*fade*(maxBlendHeight*uplift+ridge*10+grain)*depth+(cut*fade)*14;
      positions.push(x,elevation,z);
      uv.push(x/28,z/28);
      const contrast=Math.min(.78,Math.max(.20,.74-uplift*.19*fade+ridge*.085*fade+grain*.045));
      variation.setRGB(contrast*.9,contrast,contrast*.83);
      color.push(variation.r,variation.g,variation.b);
      if(row && col){
        const end=row*columns.length+col,left=end-1,above=end-columns.length,corner=above-1;
        if(side===1)indices.push(corner,left,above,left,end,above);
        else indices.push(corner,above,left,left,above,end);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.receiveShadow=true;
  return mesh;
}

export function makeRiverSurface() {
  const stations=[landscapeRiver[0]];
  for(const [index,[x,z]] of landscapeRiver.slice(1).entries()){
    const [a,b]=landscapeRiver[index];
    const steps=Math.ceil(Math.hypot(x-a,z-b)/3.5);
    for(let step=1;step<=steps;step++)stations.push([a+(x-a)*step/steps,b+(z-b)*step/steps]);
  }
  const across=12;
  const positions=[],uv=[],indices=[];
  for(const [row,[x,z]] of stations.entries()){
    for(let column=0;column<=across;column++){
      const bank=column/across;
      positions.push(x,0,z+(2*bank-1)*width);
      uv.push(row/(stations.length-1),bank);
      if(row===0||column===0)continue;
      const end=row*(across+1)+column;
      const previous=end-across-1;
      indices.push(previous-1,previous,end-1,previous,end,end-1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  return geometry;
}
