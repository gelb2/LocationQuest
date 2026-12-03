import * as THREE from 'three';
import { material } from './material.js';
import { buildings } from '../layout.js';
import { shopSign } from '../surfaces.js';

export function buildMarketBlocks(sceneObjects, place, cement, { surfaces, stone, coping, fixtures, dark, glass, litGlass, timber, seam }) {
  for(const [i,b] of buildings.entries()){
    const facade=cement(b.color,.89);
    const grout=material('#514d42',.93);
    const lining=material(i%2===0?'#c5b499':'#9b9a82',.76);
    const soffit=material(i%2===0?'#77655b':'#675f56',.86);
    const perFloor=b.type==='tower'?4.9:4.4;
    place(b.w,b.h,b.d,b.x,b.h/2,b.z,facade);
    place(b.w+.5,.24,b.d+.5,b.x,b.h+.1,b.z,surfaces.roof);
    place(b.w+.30,.20,b.d+.35,b.x,b.h-.75,b.z,coping,{cast:false});
    place(b.w+.55,.18,b.d+.55,b.x,2.7,b.z,dark,{cast:false});
    if(b.type!=='market' && b.type!=='shed'){
      for(const x of [b.x-b.w*.45,b.x+b.w*.45]){
        place(.34,b.h-2.6,.35,x,b.h*.5+1.3,b.z+b.d/2+.14,lining,{cast:false});
      }
      if(i%3===0){
        place(b.w*.49,2.5,b.d*.7,b.x+b.w*.21,b.h+1.25,b.z-.1,soffit);
        place(b.w*.50,.16,b.d*.72,b.x+b.w*.21,b.h+2.54,b.z-.1,surfaces.roof);
      }
    }
    place(4.8,1.9,3.2,b.x-2,b.h+1,b.z+1,stone);
    if(i%2===0){
      place(.16,4,.16,b.x-2,b.h+2,b.z+1,fixtures);
      place(1.8,.105,.105,b.x-2,b.h+4,b.z+1,dark);
    }
    for(let y=4.7;y<b.h-1.9;y+=perFloor){
      const n=Math.floor(b.w/3.4);
      for(let c=0;c<n;c++){
        const x=b.x-b.w/2+2.4+c*3.2;
        if((c+i)%3!==0 && b.type==='maison'){
          place(2.35,.14,.91,x,y-1.05,b.z+b.d/2+.48,lining,{cast:false});
          place(2.35,.44,.07,x,y-.74,b.z+b.d/2+.91,fixtures,{cast:false});
        }
        place(2.04,1.92,.17,x,y,b.z+b.d/2+.06,grout,{cast:false});
        place(1.73,1.62,.12,x,y,b.z+b.d/2+.16,(c*7+Math.round(y)+i)%5<2?litGlass:glass,{cast:false});
        place(.08,1.62,.07,x,y,b.z+b.d/2+.24,lining,{cast:false});
        place(1.95,.12,.18,x,y-.86,b.z+b.d/2+.13,coping,{cast:false});
      }
      const sides=Math.floor(b.d/4);
      for(let c=0;c<sides;c++){
        const z=b.z-b.d/2+2.6+c*3.7;
        place(.12,1.48,1.45,b.x+b.w/2+.07,y,z,glass,{cast:false});
      }
    }
    if(b.type==='market'){
      const brand=['수변 식료품','시장 다방','청석 공방'][i];
      const awnings=[['#8d4935','#f2d19a'],['#376e66','#f5dda7'],['#887246','#fff0ba']][i];
      const storefront=material('#273e36',.68,.13);
      const sign=new THREE.MeshStandardMaterial({map:shopSign(brand,awnings),roughness:.77});
      const plate=new THREE.Mesh(new THREE.PlaneGeometry(b.w*.76,3.25),sign);
      plate.position.set(b.x,5.5,b.z+b.d/2+.135);sceneObjects.add(plate);
      const awn=material(awnings[0],.88);
      const linen=material('#e3cda3',.88);
      for(let n=0;n<9;n++){
        const x=b.x+(n-4)*b.w*.105;
        const shade=place(b.w*.107,.16,3.0,x,3.97,b.z+b.d/2+1.45,n%2===0?awn:linen);
        shade.rotation.x=-.12;
        place(b.w*.107,.52,.16,x,3.74,b.z+b.d/2+2.91,n%2===0?awn:linen);
      }
      for(let j=-2;j<=2;j++)place(2.08,2.9,.16,b.x+j*3.45,1.57,b.z+b.d/2+.13,storefront,{cast:false});
      for(let j=-2;j<=2;j+=2){
        place(1.4,.38,.9,b.x+j*3.8,.22,b.z+b.d/2+3.1,timber);
        place(1.08,.24,.71,b.x+j*3.8,.52,b.z+b.d/2+3.1,seam);
      }
    }
  }
}
