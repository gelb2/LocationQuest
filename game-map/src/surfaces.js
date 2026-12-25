import { fetchAgain } from '../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { KTXLoader } from 'three/examples/jsm/loaders/KTXLoader.js';
import { dropOnUpload } from './webgl-resources.js';
import { seeded } from './layout.js';
import { tier, touch } from './world-real/picture-size.js';

export function imageTexture(size, paint, color=true) {
  const canvas=document.createElement('canvas');
  canvas.width=size;canvas.height=size;
  // 터치 기기는 다 그린 뒤 픽셀을 꺼내 압축하므로 페이지 메모리에 그린다.
  const context=canvas.getContext('2d',{ alpha:false,willReadFrequently:touch });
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

// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// The photographed surfaces are read in a GPU's own compressed format, with every mipmap. Tablets and phones have smaller files of their own (tools/pack-pictures.mjs):
// ETC2 on phones and Apple GPUs, BC1 on other desktops (tools/build_surfaces.py makes both). A browser with neither keeps the WebP.
function compressedFormat(renderer) {
  const has = name => renderer.extensions.has(name);
  if (has('WEBGL_compressed_texture_etc')) return 'etc';
  if (has('WEBGL_compressed_texture_s3tc') && has('WEBGL_compressed_texture_s3tc_srgb')) return 'bc1';
  return null;
}

// The packed copy beside each file comes first, as with the map's layers; a server that unpacks on its way leaves the plain bytes.
export async function packedBytes(url) {
  if (typeof DecompressionStream === 'function') {
    const packed = await fetchAgain(url + '.gz').then(response => response.ok ? response.arrayBuffer() : null, () => null);
    const head = packed?.byteLength > 2 ? new Uint8Array(packed, 0, 2) : [];
    if (head[0] === 0x1f && head[1] === 0x8b) return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (packed) return packed;
  }
  const response = await fetchAgain(url);
  if (!response.ok) throw new Error('지도 표면 재질을 열 수 없습니다.');
  return response.arrayBuffer();
}

async function compressedMap(url) {
  const { mipmaps, width, height, format } = new KTXLoader().parse(await packedBytes(url), true);
  return new THREE.CompressedTexture(mipmaps, width, height, format);
}

async function pictureMaps(base, roles) {
  // Pictures are decoded before they are needed, on a thread of their own.
  const loader=new THREE.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const loaded=await Promise.allSettled(roles.map(role=>loader.loadAsync(base(role)+'.webp')));
  const missing=loaded.find(result=>result.status==='rejected');
  if(missing){
    for(const result of loaded)if(result.status==='fulfilled')result.value.close();
    throw new Error('수변 재질을 열 수 없습니다.',{cause:missing.reason});
  }
  return loaded.map(({value:image})=>{ const texture=new THREE.Texture(image); texture.flipY=false; return texture; });
}

const names={map:'diff',normalMap:'nor_gl',roughnessMap:'rough',aoMap:'ao'};
const surfaceBase=(name,role)=>import.meta.env.BASE_URL+'assets/surfaces/'+name+'-'+names[role];
const packedName=format=>(touch&&format==='etc'?'.'+tier:'')+'.'+format+'.ktx';
/** 표면 그림 하나를 여는 데 받는 파일. 투입을 기다리는 2D 지도가 받아 둔다. */
export function surfaceFiles(renderer, name, roles) {
  const format=compressedFormat(renderer);
  return roles.map(role=>surfaceBase(name,role)+(format?packedName(format)+'.gz':'.webp'));
}

export async function surfaceMaps(renderer, name, roles, repeat=[1,1]) {
  const base=role=>surfaceBase(name,role);
  const format=compressedFormat(renderer);
  let textures;
  if(format){
    const loaded=await Promise.allSettled(roles.map(role=>compressedMap(base(role)+packedName(format))));
    if(loaded.every(result=>result.status==='fulfilled'))textures=loaded.map(result=>result.value);
    else for(const result of loaded)if(result.status==='fulfilled')result.value.dispose();
  }
  textures??=await pictureMaps(base, roles);
  return Object.fromEntries(textures.map((texture,i)=>{
    const role=roles[i];
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    if(role==='map')texture.colorSpace=THREE.SRGBColorSpace;
    texture.needsUpdate=true;
    // The page keeps no copy once the GPU has it: the compressed bytes or the decoded picture go after the first upload.
    return [role,dropOnUpload(texture)];
  }));
}
