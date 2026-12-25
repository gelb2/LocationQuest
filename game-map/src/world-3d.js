// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { trail, width } from './layout.js';
import { buildSurfaces, surfaceMaps } from './surfaces.js';
import { landscapeRiver, makeTerrain } from './terrain.js';
import { makeFoamPoints } from './foam-points.js';
import { measureRendering } from './render-measure.js';

import { material } from './illustration/material.js';
import { batchBlocks } from './illustration/world-batches.js';
import { assembleFootbridge } from './illustration/world-bridge.js';
import { buildMarketBlocks } from './illustration/world-buildings.js';
import { buildPublicFixtures } from './illustration/world-fixtures.js';
import { buildGround } from './illustration/world-ground.js';
import { worldPins } from './illustration/world-pins.js';
import { releaseScene } from './illustration/world-release.js';
import { buildWalkingRoute } from './illustration/world-route.js';
import { worldSky } from './illustration/world-sky.js';
import { buildRiverPlanting } from './illustration/world-vegetation.js';
import { buildWalker } from './illustration/world-walker.js';
import { bankStrip, makeWater } from './illustration/world-water.js';
import { sceneResources } from './webgl-resources.js';
import { graphicsChip } from './world-real/picture-size.js';

export async function makeWorld3D(host,pick,releaseFollow) {
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:graphicsChip});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label','경안천 입체 게임 지도');
  renderer.domElement.setAttribute('role','img');

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(48,1,.5,1100);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.minDistance=12;controls.maxDistance=590;controls.maxPolarAngle=Math.PI*.45;
  controls.enableDamping=!reduceMotion;controls.dampingFactor=.14;
  controls.panSpeed=.7;controls.zoomSpeed=1.15;

  const sky=worldSky(scene,renderer);

  const surfaces=buildSurfaces(renderer);
  const parameters=new URLSearchParams(location.search);
  const reflectScene=parameters.get('reflection')!=='sky';
  const water=makeWater(reflectScene);
  scene.add(water);
  for(const [offsetA,offsetB,mat,y] of [
    [-width-3,-width,surfaces.retaining,-.16], [width,width+3,surfaces.retaining,-.16],
  ]) {
    const mesh=bankStrip(landscapeRiver,offsetA,offsetB,y,mat);mesh.receiveShadow=true;scene.add(mesh);
  }
  const sceneObjects=new THREE.Group();
  scene.add(sceneObjects);
  const cube=new THREE.BoxGeometry(1,1,1);
  const place=(w,h,d,x,y,z,mat,{cast=true,yaw=0}={})=>{
    const mesh=new THREE.Mesh(cube,mat);
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.rotation.y=yaw;
    mesh.castShadow=cast;mesh.receiveShadow=true;sceneObjects.add(mesh);
    return mesh;
  };
  const pbr=['map','normalMap','roughnessMap'];
  const assets=await Promise.allSettled([
    surfaceMaps(renderer,'concrete',[...pbr,'aoMap'],[3,2]),
    surfaceMaps(renderer,'land',['map','normalMap']),
    surfaceMaps(renderer,'metal',pbr,[1.5,1]),
    new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'assets/footbridge.glb'),
  ]);
  const missing=assets.find(result=>result.status==='rejected');
  if(missing){
    controls.dispose();water.dispose?.();water.material.dispose();
    for(const child of scene.children)child.geometry?.dispose();
    cube.dispose();
    Object.values(surfaces).forEach(mat=>{mat.map.dispose();mat.dispose();});
    for(const asset of assets.slice(0,3)){
      if(asset.status==='fulfilled')Object.values(asset.value).forEach(texture=>texture.dispose());
    }
    if (assets[3].status === 'fulfilled') sceneResources(assets[3].value.scene).release();
    sky.dispose();renderer.dispose();
    throw new Error('수변 장면을 열 수 없습니다.',{cause:missing.reason});
  }
  const [concrete,land,metal,bridgeAsset]=assets.map(result=>result.value);
  const cement=(color,roughness)=>new THREE.MeshStandardMaterial({
    color,roughness,...concrete,aoMapIntensity:.52,
    normalScale:new THREE.Vector2(.52,.52),
  });
  const terrainSurface=new THREE.MeshStandardMaterial({
    color:'#b7ba9b',roughness:.93,vertexColors:true,
    ...land,
    normalScale:new THREE.Vector2(.72,.72),
  });
  scene.add(makeTerrain(1,terrainSurface),makeTerrain(-1,terrainSurface));
  const stone=cement('#ada69a',.85);
  const coping=material('#b1a289',.78);
  const fixtures=material('#395c53',.51,.38);
  const timber=material('#785337',.83);
  const dark=material('#374745',.68);
  const asphaltStripe=material('#a7a299',.95);
  const seam=material('#9b8d73',.92);
  const lampMat=new THREE.MeshStandardMaterial({color:'#e9c98b',emissive:'#ffbe68',emissiveIntensity:.18,roughness:.6});
  const glass=material('#4d686d',.26,.56);
  const litGlass=new THREE.MeshStandardMaterial({
    color:'#617270',roughness:.38,metalness:.34,emissive:'#ffc777',emissiveIntensity:0,
  });
  sky.addLamps();
  buildGround(place,{surfaces,stone,coping,asphaltStripe});
  buildMarketBlocks(sceneObjects, place, cement, { surfaces, stone, coping, fixtures, dark, glass, litGlass, timber, seam });
  const shadeTop = material('#a67c4e', .66, .19);
  buildPublicFixtures(sceneObjects, place, { stone, surfaces, fixtures, timber, lampMat, shadeTop });
  buildRiverPlanting(scene, place);
  batchBlocks(sceneObjects, cube);
  const { bridgeMesh, deckHeight, mixer } = assembleFootbridge(scene, bridgeAsset, concrete, metal);
  const pinMeshes = buildWalkingRoute(scene, deckHeight);
  const walker = buildWalker(scene, { fixtures, timber, shadeTop });
  const pins=worldPins(renderer.domElement,camera,pinMeshes,pick,releaseFollow);

  const foam=reduceMotion?null:makeFoamPoints(renderer);
  if(foam){scene.add(foam.object);foam.update(0);}
  function lightMode(dusk){
    sky.set(dusk,{water,lampMat,litGlass});
    foam?.light(dusk);
  }
  function reset(){
    controls.target.set(-31,3,-7);
    camera.position.set(63,101,139);
    controls.update();
  }
  reset();lightMode(false);
  function resize(){
    const rect=host.getBoundingClientRect();
    const w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    renderer.setSize(w,h);
    camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(resize);
  host.append(renderer.domElement);observer.observe(host);resize();
  const measure=parameters.get('measure')==='1'
    ? measureRendering(host,renderer,reflectScene?'평면 반사':'계산 반사') : null;
  let at=trail[0], previous=trail[0], selected=0, following=false;
  function detailView() {
    const [x,z]=at;
    const height=deckHeight(x,z);
    controls.target.set(x,height+1.75,z-4);
    camera.position.set(x+12,height+7,z+21);
    controls.update();
  }
  const delta=new THREE.Vector3();
  return {
    zoom(factor){delta.copy(camera.position).sub(controls.target).multiplyScalar(1/factor);camera.position.copy(controls.target).add(delta);controls.update();},
    light:lightMode,reset,detailView,
    update(position,index,follow){
      at=position;selected=index;following=follow;
    },
    frame(dt){
      const step=Math.hypot(at[0]-previous[0],at[1]-previous[1]);
      if(!reduceMotion){
        water.material.uniforms.t.value+=dt;
        foam?.update(water.material.uniforms.t.value);
        mixer?.update(dt);
      }
      walker.position(at, deckHeight(...at), previous, step);
      if(following){
        const followRate=reduceMotion?1:.045;
        const nextX=(at[0]-controls.target.x)*followRate;
        const nextZ=(at[1]-controls.target.z)*followRate;
        controls.target.x+=nextX;controls.target.z+=nextZ;camera.position.x+=nextX;camera.position.z+=nextZ;
      }
      previous=at;
      controls.update();
      pins.face(selected);
      measure?.before();renderer.render(scene,camera);measure?.after();
    },
    destroy(){
      measure?.destroy();pins.stop();observer.disconnect();controls.dispose();mixer?.stopAllAction();mixer?.uncacheRoot(bridgeMesh);
      releaseScene(scene,[metal.map,metal.normalMap,metal.roughnessMap]);sky.dispose();
      water.dispose?.();sky.disposeShadow();renderer.dispose();renderer.domElement.remove();
    },
  };
}
