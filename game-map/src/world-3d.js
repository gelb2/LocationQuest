import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lanes, northWalk, parkPath, riverZ, southWalk, terrace, trail, width } from './layout.js';
import { buildSurfaces, imageTexture, surfaceMaps } from './surfaces.js';
import { landscapeRiver, makeTerrain } from './terrain.js';
import { profiles } from './lighting.js';
import { makeFoamPoints } from './foam-points.js';
import { measureRendering } from './render-measure.js';

import { material } from './illustration/material.js';
import { batchBlocks } from './illustration/world-batches.js';
import { assembleFootbridge } from './illustration/world-bridge.js';
import { buildMarketBlocks } from './illustration/world-buildings.js';
import { buildPublicFixtures } from './illustration/world-fixtures.js';
import { buildWalkingRoute } from './illustration/world-route.js';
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

  const light=new THREE.DirectionalLight();
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-167,right:167,top:135,bottom:-135,near:3,far:335});
  light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.0002;light.shadow.normalBias=.18;
  const skyLight=new THREE.HemisphereLight();
  scene.add(light,skyLight);
  const gradient=(colors)=>imageTexture(512,(ctx,n)=>{
    const stops=ctx.createLinearGradient(0,0,0,n);
    [0,.5,.64,1].forEach((offset,i)=>stops.addColorStop(offset,colors[i]));
    ctx.fillStyle=stops;ctx.fillRect(0,0,n,n);
  });
  const skies=[profiles.day,profiles.dusk].map(({sky})=>gradient(sky.gradient));
  const pmrem=new THREE.PMREMGenerator(renderer);
  const envs=skies.map(sky=>{
    sky.mapping=THREE.EquirectangularReflectionMapping;
    return pmrem.fromEquirectangular(sky);
  });
  scene.environmentIntensity=.67;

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
    envs.forEach(target=>target.dispose());skies.forEach(tex=>tex.dispose());pmrem.dispose();renderer.dispose();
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
  const accentLights=profiles.localLights.map(([x,y,z])=>{
    const {color,distance,decay}=profiles.localLight;
    const lamp=new THREE.PointLight(color,0,distance,decay);
    lamp.position.set(x,y,z);scene.add(lamp);
    return lamp;
  });
  function walk(path,w,mat,y){
    for(let i=1;i<path.length;i++){
      const [x0,z0]=path[i-1],[x1,z1]=path[i];
      place(w,.16,Math.hypot(x1-x0,z1-z0)+w*.25,(x0+x1)/2,y,(z0+z1)/2,mat,
        {cast:false,yaw:Math.atan2(x1-x0,z1-z0)});
    }
  }
  walk(northWalk,4.7,surfaces.gravel,.092);
  walk(southWalk,4.5,surfaces.gravel,.095);
  walk(parkPath,5.2,surfaces.gravel,.104);
  walk(terrace,4.1,surfaces.gravel,.105);
  for(const lane of lanes)walk(lane,7.2,surfaces.tarmac,.089);
  for(let x=-151;x<153;x+=6){
    for(const side of [-1,1]){
      const a=riverZ(x), step=side*width;
      place(5.96,1.36,1.13,x,-.36,a+step,stone,{cast:false,yaw:-Math.atan2(riverZ(x+3)-riverZ(x-3),6)});
      place(5.94,.15,1.38,x,.34,a+step+.45*side,coping,{cast:false});
    }
  }

  for(let x=-150;x<143;x+=8){
    const z=lanes[0][Math.min(lanes[0].length-1,Math.round((x+150)/50))][1];
    if(x>-39 && x<-17)continue;
    place(1.7,.018,.12,x,.181,z,asphaltStripe,{cast:false});
  }
  buildMarketBlocks(sceneObjects, place, cement, { surfaces, stone, coping, fixtures, dark, glass, litGlass, timber, seam });
  const shadeTop = material('#a67c4e', .66, .19);
  buildPublicFixtures(sceneObjects, place, { stone, surfaces, fixtures, timber, lampMat, shadeTop });
  buildRiverPlanting(scene, place);
  batchBlocks(sceneObjects, cube);
  const { bridgeMesh, deckHeight, mixer } = assembleFootbridge(scene, bridgeAsset, concrete, metal);
  const pinMeshes = buildWalkingRoute(scene, deckHeight);
  const walker = buildWalker(scene, { fixtures, timber, shadeTop });
  const screen=new THREE.Vector3();
  const signal=new AbortController();
  let down=null;
  renderer.domElement.addEventListener('pointerdown',event=>{
    if(event.isPrimary)down=[event.clientX,event.clientY];
  },{signal:signal.signal});
  renderer.domElement.addEventListener('pointermove',event=>{
    if(down && Math.hypot(event.clientX-down[0],event.clientY-down[1])>5)releaseFollow();
  },{signal:signal.signal});
  renderer.domElement.addEventListener('pointerup',event=>{
    if(!event.isPrimary)return;
    const start=down;down=null;
    if(!start || Math.hypot(event.clientX-start[0],event.clientY-start[1])>5)return;
    const rect=renderer.domElement.getBoundingClientRect();
    let closest=24,found=null;
    for(const pin of pinMeshes){
      screen.copy(pin.position).project(camera);
      if(screen.z< -1 || screen.z>1)continue;
      const x=rect.left+(screen.x*.5+.5)*rect.width;
      const y=rect.top+(.5-screen.y*.5)*rect.height;
      const distance=Math.hypot(event.clientX-x,event.clientY-y);
      if(distance>=closest)continue;
      closest=distance;found=pin.userData.pointIndex;
    }
    if(found!==null)pick(found);
  },{signal:signal.signal});
  renderer.domElement.addEventListener('pointercancel',()=>{down=null;},{signal:signal.signal});

  const foam=reduceMotion?null:makeFoamPoints(renderer);
  if(foam){scene.add(foam.object);foam.update(0);}
  function lightMode(dusk){
    const profile=dusk?profiles.dusk:profiles.day;
    const n=dusk?1:0;
    scene.background=skies[n];scene.environment=envs[n].texture;
    scene.fog=new THREE.Fog(profile.fog,185,545);
    water.material.uniforms.lightMix.value=n;
    light.position.set(...profile.sun.position);
    light.color.set(profile.sun.color);light.intensity=profile.sun.intensity;
    water.material.uniforms.sunDirection.value.copy(light.position).normalize();
    water.material.uniforms.skyTop.value.set(profile.sky.gradient[0]);
    water.material.uniforms.skyHorizon.value.set(profile.sky.gradient[2]);
    water.material.uniforms.bankTint.value.set(profile.sky.ground);
    skyLight.color.set(profile.sky.color);skyLight.groundColor.set(profile.sky.ground);
    skyLight.intensity=profile.sky.intensity;
    lampMat.emissiveIntensity=profile.lamps.emissive;
    litGlass.emissiveIntensity=profile.lamps.windows;
    accentLights.forEach(lamp=>lamp.intensity=profile.lamps.intensity);
    renderer.toneMappingExposure=profile.exposure;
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
      pinMeshes.forEach((pin,i)=>{
        pin.material.color.set(i===selected?'#fac84d':'#e6dbad');
        pin.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(pin.position)/125,.27,1.15));
        pin.quaternion.copy(camera.quaternion);
        pin.rotateZ(Math.PI/4);
      });
      measure?.before();renderer.render(scene,camera);measure?.after();
    },
    destroy(){
      measure?.destroy();signal.abort();observer.disconnect();controls.dispose();mixer?.stopAllAction();mixer?.uncacheRoot(bridgeMesh);
      const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
      scene.traverse(node=>{
        if(node.isInstancedMesh)node.dispose();
        if(node.geometry)geometries.add(node.geometry);
        if(node.skeleton)skeletons.add(node.skeleton);
        if(node.material)(Array.isArray(node.material)?node.material:[node.material]).forEach(item=>materials.add(item));
      });
      geometries.forEach(g=>g.dispose());skeletons.forEach(s=>s.dispose());
      materials.forEach(m=>{for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose();});
      textures.add(metal.map);textures.add(metal.normalMap);textures.add(metal.roughnessMap);
      textures.forEach(t=>t.dispose());envs.forEach(target=>target.dispose());skies.forEach(t=>t.dispose());
      water.dispose?.();light.shadow.dispose();pmrem.dispose();renderer.dispose();renderer.domElement.remove();
    },
  };
}
