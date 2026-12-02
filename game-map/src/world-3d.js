import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  benches, bridge, buildings, lanes, lights, northWalk, parkPath,
  points, riverZ, routeEnd, routePosition, seeded, southWalk, terrace, trail, trees, width,
} from './layout.js';
import { buildSurfaces, imageTexture, shopSign, surfaceMaps } from './surfaces.js';
import { landscapeRiver, makeRiverSurface, makeTerrain } from './terrain.js';
import { sampleBridgeDeck } from './bridge-surface.js';
import { profiles } from './lighting.js';
import { makeFoamPoints } from './foam-points.js';
import { measureRendering } from './render-measure.js';

function material(color, roughness=.73, metalness=.02) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function strip(path, offsetA, offsetB, surfaceY, mat) {
  const verts=[], uv=[], indices=[];
  path.forEach(([x,z],index)=>{
    verts.push(x,surfaceY,z+offsetA,x,surfaceY,z+offsetB);
    uv.push(index/(path.length-1),0,index/(path.length-1),1);
    if(index>0){
      const a=index*2;indices.push(a-2,a-1,a,a-1,a+1,a);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return new THREE.Mesh(geo,mat);
}

function makeWater(reflectScene) {
  const geometry=makeRiverSurface();
  geometry.rotateX(Math.PI/2);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.18;
  const shader={
    name:'GyeonganRiver',
    uniforms:{
      tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},color:{value:null},
      t:{value:0}, lightMix:{value:0}, sunDirection:{value:new THREE.Vector3()},
      skyTop:{value:new THREE.Color()}, skyHorizon:{value:new THREE.Color()}, bankTint:{value:new THREE.Color()},
      base:{value:new THREE.Color('#3c6771')},
      gleam:{value:new THREE.Color('#f5dcc2')}, dark:{value:new THREE.Color('#254455')},
    },
    vertexShader:`
      varying vec3 vPosition;
      varying vec4 projected;
      varying float bank;
      uniform mat4 textureMatrix;
      uniform float t;
      void main() {
        bank=uv.y;
        projected=textureMatrix*vec4(position,1.);
        vec4 world=modelMatrix*vec4(position,1.);
        float shore=smoothstep(0.,.17,min(bank,1.-bank));
        float flow=sin(world.x*.333+world.z*.211-t*.84);
        float crossflow=sin(world.x*.49-world.z*.44+t*.55);
        world.y+=shore*(flow*.115+crossflow*.052);
        vPosition=world.xyz;
        gl_Position=projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader:`
      uniform float t;
      uniform float lightMix;
      uniform vec3 sunDirection;
      uniform vec3 skyTop;
      uniform vec3 skyHorizon;
      uniform vec3 bankTint;
      uniform vec3 base;
      uniform vec3 gleam;
      uniform vec3 dark;
      uniform sampler2D tDiffuse;
      varying vec3 vPosition;
      varying vec4 projected;
      varying float bank;
      void main() {
        float x=vPosition.x;
        float z=vPosition.z;
        float phase=x*.47+z*.72-t*.54;
        float w1=sin(phase+sin(z*.29-x*.14)*1.45);
        float w2=sin(z*1.60-x*.74+t*.88+sin(x*.33)*1.9);
        float w3=sin(x*2.8+z*2.06-t*1.30);
        float w4=sin(x*4.0-z*4.52+t*1.65);
        float fine=1.-smoothstep(42.,145.,length(cameraPosition-vPosition));
        vec2 slope=vec2(w1*.035+w2*.028,w2*.044+w1*.022)+vec2(w3*.019,w4*.015)*fine;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 view=normalize(cameraPosition-vPosition);
        float grazing=pow(1.-max(0.,dot(n,view)),2.);
        vec3 reflected=reflect(-view,n);
        float solar=max(0.,dot(reflected,sunDirection));
        float spec=pow(solar,160.)*1.2+pow(solar,37.)*.14;
        vec3 reflection;
        ${reflectScene?`
          vec2 reflectUV=projected.xy/projected.w;
          reflectUV=clamp(reflectUV+slope*(.11+grazing*.065),0.001,0.999);
          vec2 blur=vec2(.0009,.0015)*(1.+grazing);
          reflection=texture2D(tDiffuse,reflectUV).rgb*.70;
          reflection+=texture2D(tDiffuse,reflectUV+blur).rgb*.15;
          reflection+=texture2D(tDiffuse,reflectUV-blur).rgb*.15;
        `:`
          float up=max(reflected.y,0.);
          reflection=mix(skyHorizon,skyTop,smoothstep(.09,.95,up));
          reflection=mix(bankTint,reflection,smoothstep(.01,.22,up));
        `}
        float shore=min(bank,1.-bank);
        float glint=smoothstep(.74,.98,w1*.43+w2*.36+w3*.21);
        float edges=(1.-smoothstep(.005,.046,shore+sin(x*.58-t*.27)*.006))*glint;
        float flecks=smoothstep(.77,.98,w2*.39+w3*.38+w4*.23)*fine;
        float damp=1.-smoothstep(.0,.12,shore);
        vec3 color=mix(base,dark,.30+.49*lightMix);
        color*=1.-damp*.34;
        color=mix(color,reflection,.25+grazing*.58);
        color+=gleam*(spec+.135*edges+.009*glint+.018*flecks)*(1.-lightMix*.52);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const targets=profiles.water.reflectionTarget;
  const resolution=matchMedia('(max-width: 760px)').matches?targets.narrow:targets.wide;
  const water=reflectScene
    ? new Reflector(geometry,{shader,textureWidth:resolution,textureHeight:resolution,multisample:0,clipBias:.002})
    : new THREE.Mesh(geometry,new THREE.ShaderMaterial(shader));
  water.position.y=profiles.water.height;
  water.rotation.x=-Math.PI/2;
  return water;
}

export async function makeWorld3D(host,pick,releaseFollow) {
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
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
    const mesh=strip(landscapeRiver,offsetA,offsetB,y,mat);mesh.receiveShadow=true;scene.add(mesh);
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
  const shadeTop=material('#a67c4e',.66,.19);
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
  const rng=seeded(11481);
  const leaves=['#435943','#687651','#556d49','#818056'];
  const twig=material('#6e6246',.89);
  const leafGeometry=new THREE.IcosahedronGeometry(1,2);
  const leafPositions=leafGeometry.attributes.position;
  for(let i=0;i<leafPositions.count;i++){
    const x=leafPositions.getX(i),y=leafPositions.getY(i),z=leafPositions.getZ(i);
    const scale=1+.17*Math.sin(x*12.5+y*5.2)*Math.cos(z*11.3-y*4.8)+.11*Math.sin((x-z)*7.2);
    leafPositions.setXYZ(i,x*scale,y*scale,z*scale);
  }
  leafGeometry.computeVertexNormals();
  const dummy=new THREE.Object3D();
  for(let k=0;k<4;k++){
    const cluster=trees.filter(t=>t.tint===k);
    const canopy=new THREE.InstancedMesh(leafGeometry,material(leaves[k],.87),cluster.length*8);
    const accents=new THREE.InstancedMesh(leafGeometry,material(leaves[(k+1)%4],.9),cluster.length*4);
    canopy.castShadow=true;canopy.receiveShadow=true;accents.castShadow=true;
    cluster.forEach((t,i)=>{
      const tall=t.tint===0?1.55:t.tint===3?.90:1.24;
      place(.29,t.size*tall,.29,t.x,t.size*tall*.5,t.z,twig);
      for(let j=0;j<12;j++){
        const s=t.size*(.26+rng()*.32);
        const level=j/11;
        const spread=t.tint===0?(1.53-level):1.24;
        dummy.position.set(t.x+(rng()-.5)*t.size*spread,t.size*(tall+level*.53),t.z+(rng()-.5)*t.size*spread);
        dummy.rotation.set(rng()*3,rng()*3,rng()*3);
        dummy.scale.set(s,s*.82,s*.92);dummy.updateMatrix();
        if(j<8)canopy.setMatrixAt(i*8+j,dummy.matrix);else accents.setMatrixAt(i*4+j-8,dummy.matrix);
      }
    });
    scene.add(canopy,accents);
  }
  const boulders=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),material('#777760',.93),74);
  boulders.receiveShadow=true;
  for(let i=0;i<74;i++){
    const x=rng()*305-153;
    dummy.position.set(x,-.39,riverZ(x)+(i%2===0?-1:1)*(width-.35-rng()*2.8));
    dummy.scale.set(.23+rng()*.84,.25+rng()*.78,.27+rng()*.66);
    dummy.rotation.set(rng()*3,rng()*4,rng()*3);dummy.updateMatrix();
    boulders.setMatrixAt(i,dummy.matrix);
  }
  scene.add(boulders);
  const batches=new Map();
  for(const item of sceneObjects.children.slice()){
    if(item.geometry!==cube)continue;
    const key=item.material.id+':'+Number(item.castShadow);
    const group=batches.get(key)??[];
    group.push(item);batches.set(key,group);
  }
  for(const group of batches.values()){
    const model=new THREE.InstancedMesh(cube,group[0].material,group.length);
    model.castShadow=group[0].castShadow;model.receiveShadow=true;
    group.forEach((item,index)=>{item.updateMatrix();model.setMatrixAt(index,item.matrix);item.removeFromParent();});
    sceneObjects.add(model);
  }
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
  const route=[];
  for(let distance=2;distance<routeEnd;distance+=3.6){
    const [x,z]=routePosition(distance);
    const [nextX,nextZ]=routePosition(distance+1.34);
    const height=deckHeight(x,z)+.022;
    route.push([x,height,z,Math.atan2(nextX-x,nextZ-z)]);
  }
  const routeColor=new THREE.MeshBasicMaterial({color:'#f5c664',toneMapped:false});
  const routeTicks=new THREE.InstancedMesh(new THREE.BoxGeometry(.17,.024,1.1),routeColor,route.length);
  route.forEach(([x,y,z,yaw],index)=>{
    dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(1);
    dummy.updateMatrix();routeTicks.setMatrixAt(index,dummy.matrix);
  });
  scene.add(routeTicks);
  const pinMeshes=[];
  const pinRoot=new THREE.Group();scene.add(pinRoot);
  points.forEach(({at},index)=>{
    const [x,z]=trail[at];
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(2.33,2.33,.38),new THREE.MeshBasicMaterial({color:'#e7ce78',toneMapped:false}));
    mesh.position.set(x,deckHeight(x,z)+3.8,z);
    mesh.rotation.z=Math.PI/4;
    mesh.userData.pointIndex=index;
    pinMeshes.push(mesh);pinRoot.add(mesh);
  });
  const actor=new THREE.Group();
  const bodyMat=material('#a95d32',.83);
  const collarMat=material('#622e22',.82);
  const cuffMat=material('#c78751',.88);
  const bootMat=material('#46352b',.93);
  const pantsMat=material('#313e44');
  const skinMat=material('#c7956c');
  const body=(geo,mat,x,y,z)=>{
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;actor.add(mesh);return mesh;
  };
  body(new THREE.CapsuleGeometry(.46,.63,4,8),bodyMat,0,1.43,0);
  body(new THREE.SphereGeometry(.33,10,8),skinMat,0,2.27,0);
  const arms=[];
  const legs=[];
  for(const side of [-1,1]){
    const shoulder=new THREE.Group();
    shoulder.position.set(side*.42,1.76,.012);
    const sleeve=body(new THREE.CapsuleGeometry(.113,.43,4,8),cuffMat,0,-.24,0);
    const hand=body(new THREE.SphereGeometry(.096,8,6),skinMat,0,-.49,.017);
    shoulder.add(sleeve,hand);actor.add(shoulder);arms.push(shoulder);
    const hip=new THREE.Group();
    hip.position.set(side*.173,.89,0);
    const leg=body(new THREE.CapsuleGeometry(.132,.53,4,8),pantsMat,0,-.35,0);
    const boot=body(new THREE.BoxGeometry(.25,.17,.40),bootMat,0,-.793,.076);
    hip.add(leg,boot);actor.add(hip);legs.push(hip);
  }
  body(new THREE.TorusGeometry(.252,.06,6,14),collarMat,0,1.91,0).rotateX(Math.PI/2);
  body(new THREE.SphereGeometry(.327,12,8,0,Math.PI*2,0,Math.PI*.55),collarMat,0,2.31,0);
  body(new THREE.BoxGeometry(.62,.71,.36),fixtures,0,1.48,-.36);
  body(new THREE.BoxGeometry(.52,.18,.044),timber,0,1.56,-.553);
  body(new THREE.BoxGeometry(.31,.1,.048),shadeTop,0,1.65,-.556);
  body(new THREE.BoxGeometry(.14,.41,.044),collarMat,0,1.38,-.56);
  scene.add(actor);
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
  let at=trail[0], previous=trail[0], selected=0, following=false, stride=0;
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
      actor.position.set(at[0],deckHeight(...at),at[1]);
      if(step>.01){
        actor.rotation.y=Math.atan2(at[0]-previous[0],at[1]-previous[1]);
        stride+=step;
        const swing=Math.sin(stride*1.5);
        for(const [index,leg] of legs.entries()){
          leg.rotation.x=swing*(index===0?.49:-.49);
          arms[index].rotation.x=-leg.rotation.x*.72;
        }
      }else{
        for(const joint of [...legs,...arms])joint.rotation.x*=.84;
      }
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
