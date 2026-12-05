import * as THREE from 'three';
import { seeded } from './layout.js';

export function imageTexture(size, paint, color=true) {
  const canvas=document.createElement('canvas');
  canvas.width=size;canvas.height=size;
  const context=canvas.getContext('2d',{ alpha:false });
  paint(context,size);
  const texture=new THREE.CanvasTexture(canvas);
  if(color)texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function buildSurfaces(renderer) {
  const create=(mode, seed)=>{
    const random=seeded(seed);
    const base=imageTexture(128,(ctx,size)=>{
      ctx.fillStyle=({gravel:'#9c8a6b',stone:'#858776',roof:'#60756d',road:'#6b6a5e'})[mode];
      ctx.fillRect(0,0,size,size);
      for(let i=0;i<2900;i++){
        ctx.fillStyle=random()>.45?'#ece4a733':'#283d363a';
        ctx.fillRect(random()*size,random()*size,1+random()*3,1+random()*2);
      }
      if(mode==='stone'){
        for(let y=0;y<size;y+=10){
          ctx.fillStyle='#474e465d';ctx.fillRect(0,y,size,1);
          for(let x=(y%20)/2;x<size;x+=15)ctx.fillRect(x,y,1,10);
        }
      }
      if(mode==='roof'){
        for(let x=0;x<size;x+=5){ctx.fillStyle='#c5c39a4f';ctx.fillRect(x,0,1,size);}
      }
    });
    base.wrapS=THREE.RepeatWrapping;base.wrapT=THREE.RepeatWrapping;
    base.repeat.set(8,8);
    base.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return base;
  };
  const make=(mode,color,roughness,seed)=>new THREE.MeshStandardMaterial({
    color,roughness,map:create(mode,seed),metalness:mode==='roof'?.34:0,
  });
  return {
    gravel:make('gravel','#e0d0b0',.93,199),
    retaining:make('stone','#aba893',.84,73899),
    roof:make('roof','#b8b9a0',.61,1999),
    tarmac:make('road','#a5a499',.92,1564),
  };
}

export function shopSign(name,palette) {
  return imageTexture(256,(ctx,n)=>{
    ctx.fillStyle=palette[0];ctx.fillRect(0,0,n,n);
    ctx.fillStyle=palette[1];ctx.fillRect(0,n-23,n,23);
    ctx.font='900 52px "Apple SD Gothic Neo",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(name,n/2,n*.44,n*.9);
    ctx.fillStyle=palette[1];ctx.font='700 26px "Apple SD Gothic Neo",sans-serif';ctx.fillText('수변 상점',n/2,n*.70);
    ctx.fillRect(15,20,n-30,3);
  });
}

export async function surfaceMaps(renderer, name, roles, repeat=[1,1]) {
  // Pictures are decoded before they are needed, on a thread of their own.
  const loader=new THREE.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const names={map:'diff',normalMap:'nor_gl',roughnessMap:'rough',aoMap:'ao'};
  const loaded=await Promise.allSettled(roles.map(role=>
    loader.loadAsync(import.meta.env.BASE_URL+'assets/surfaces/'+name+'-'+names[role]+'.webp'),
  ));
  const missing=loaded.find(result=>result.status==='rejected');
  if(missing){
    for(const result of loaded)if(result.status==='fulfilled')result.value.close();
    throw new Error('수변 재질을 열 수 없습니다.',{cause:missing.reason});
  }
  return Object.fromEntries(loaded.map(({value:image},i)=>{
    const role=roles[i], texture=new THREE.Texture(image);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    if(role==='map')texture.colorSpace=THREE.SRGBColorSpace;
    texture.flipY=false;
    texture.needsUpdate=true;
    return [role,texture];
  }));
}
