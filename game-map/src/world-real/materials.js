import * as THREE from 'three';
import { imageTexture, surfaceMaps } from '../surfaces.js';
import { districtPalette, hashId } from '../mapped/spatial.js';
import { terrainControlTexture } from './terrain-mask.js';
import { detailTexture } from './surface-texture.js';
import { receiveContact } from './contact-receiver.js';
import { composeTerrain } from './terrain-shader.js';

function canvasTile(paint) {
  const texture=imageTexture(128,paint);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
}
function facadeTile(palette,index,night=false){
  return canvasTile((ctx,size)=>{
    ctx.fillStyle=night?'#111419':palette.facade;ctx.fillRect(0,0,size,size);
    if(!night)for(let i=0;i<850;i++){
      const h=hashId(String(index)+','+i);ctx.fillStyle=h%3===0?'#efdfb031':'#322d261d';
      ctx.fillRect(h%128,(h>>>14)%128,h%3+1,1);
    }
    for(let row=0;row<3;row++){
      const y=row*42+6;
      if(!night){ctx.fillStyle=palette.trim;ctx.fillRect(0,y+23,128,3);}
      for(let col=0;col<5;col++){
        const x=col*25+4;
        if(night){
          if((row+col+index)%4!==0)continue;
          ctx.fillStyle='#d1a266';ctx.fillRect(x+2,y+2,14,18);
        }else{
          ctx.fillStyle='#262f30';ctx.fillRect(x,y,18,22);
          ctx.fillStyle='#5c7978';ctx.fillRect(x+2,y+2,14,16);
          ctx.fillStyle='#93a79b';ctx.fillRect(x+3,y+3,12,3);
          ctx.fillStyle='#343f3d';ctx.fillRect(x+8,y+2,2,17);
        }
      }
    }
  });
}

const material=options=>new THREE.MeshStandardMaterial(options);
export async function mappedMaterials(renderer, data, compact) {
  const results=await Promise.allSettled([
    surfaceMaps(renderer,'land',['map','normalMap'],[1,1]),
    surfaceMaps(renderer,'concrete',['map','normalMap','roughnessMap'],[1,1]),
    surfaceMaps(renderer,'grass',['map','normalMap','roughnessMap'],[1,1]),
  ]);
  if (results.some(result=>result.status==='rejected')) {
    for(const result of results)if(result.status==='fulfilled')for(const texture of Object.values(result.value))texture.dispose();
    throw new Error('경안천 표면 재질을 열 수 없습니다.');
  }
  const [land,concrete,turf]=results.map(result=>result.value);
  const roofs = districtPalette.map(palette=>material({ color:palette.roof,roughness:.85,...concrete }));
  const facades = districtPalette.map((palette,index)=>material({
    map:facadeTile(palette,index),roughness:.78,normalMap:concrete.normalMap,
    normalScale:new THREE.Vector2(.22,.22),emissiveMap:facadeTile(palette,index,true),
    emissive:'#fff1bf',emissiveIntensity:0,side:THREE.DoubleSide,
  }));
  const ground = material({ ...land, normalScale: new THREE.Vector2(.48,.48), roughness: .89, vertexColors: true });
  const detail = detailTexture(renderer);
  const controls = terrainControlTexture(data, compact ? 768 : 1280);
  composeTerrain(ground, controls, detail, turf);
  const groundReceiver = options => receiveContact(material(options), controls);
  return {
    terrain: ground,
    wetBank: material({ ...land, color: '#716553', roughness: .53, side: THREE.DoubleSide }),
    detail,
    riverbed: land.map,
    street:groundReceiver({ ...concrete,color:'#747875',roughness:.94 }),
    trail:groundReceiver({ ...concrete,color:'#c3ad89',roughness:.87,side:THREE.DoubleSide }),
    bike:groundReceiver({ ...concrete,color:'#a88e75',roughness:.87,side:THREE.DoubleSide }),
    paint:material({color:'#d2c38f',roughness:.86,side:THREE.DoubleSide}),
    bridge:material({ ...concrete,color:'#afb3aa',roughness:.7,side:THREE.DoubleSide }),
    deck: material({ ...concrete, color:'#827b6e', roughness:.87 }),
    darkMetal:material({color:'#53645d',roughness:.52,metalness:.44}),
    roofs,facades,
  };
}
