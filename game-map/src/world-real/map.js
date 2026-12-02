import * as THREE from 'three';
import { mappedCamera } from './camera.js';
import { riverSky } from './sky.js';
import { groundSampler } from '../mapped/spatial.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { assembleShoreDetails } from './shore-detail.js';
import { assembleBankJoin } from './bank-join.js';
import { assembleLand } from './land.js';
import { assembleStructures } from './structures.js';
import { assembleVegetation } from './vegetation.js';
import { mappedMaterials } from './materials.js';
import { makeMappedWater } from './water.js';
import { makeShoreHighlights } from './shore.js';
import { mappedLighting } from './lighting.js';
import { makeMarkers } from './markers.js';
import { measureRendering } from '../render-measure.js';
import { makeObjectReflections } from './object-reflections.js';
import { profiles } from '../lighting.js';

function releaseResources(renderer,scene){
  const geometry=new Set(),materials=new Set(),textures=new Set();
  scene.traverse(item=>{
    if(item.geometry)geometry.add(item.geometry);
    if(item.material)for(const mat of [item.material].flat()){
      materials.add(mat);
      for(const texture of mat.userData.extraTextures ?? [])textures.add(texture);
      for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);
    }
    if(item.isInstancedMesh)item.dispose();
  });
  textures.forEach(item=>item.dispose());
  materials.forEach(item=>item.dispose());
  geometry.forEach(item=>item.dispose());
  renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
}

export async function makeMappedWorld(stage,data,select,signal) {
  const compact=stage.clientWidth<660;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene=new THREE.Scene();
  const renderer=new THREE.WebGLRenderer({ antialias:!compact,powerPreference:'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,compact?1.25:1.65));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.domElement.setAttribute('aria-label','경안천 3D 지형');
  let destroy = () => releaseResources(renderer, scene);
  try{
    const mats=await mappedMaterials(renderer,data,compact);
    const world=new THREE.Group();scene.add(world);
    assembleLand(world,data,mats);
    assembleStructures(world,data,mats);
    const leaves = assembleVegetation(world, data.vegetation.trees, compact);
    const ground = groundSampler(data.elevation);
    assembleShoreDetails(world, shoreDetails(data), ground);
    assembleBankJoin(world, data, ground, mats.wetBank);
    signal?.throwIfAborted();
    const view=new URLSearchParams(location.search);
    const reflection=view.get('reflection')==='plane'||(!compact&&view.get('reflection')!=='sky');
    const water=makeMappedWater(data, { reflection, compact, resolution:compact?320:640, bedColor:mats.riverbed, materialLayers:mats.detail });
    const shore=makeShoreHighlights(data.surface.water, data.manifest.bounds, data.elevation.waterY);
    const sky = riverSky();
    const shines = makeObjectReflections(data, compact, renderer.getPixelRatio());
    scene.add(water.mesh, shore.mesh, sky.mesh, shines.mesh);
    const lighting=mappedLighting(scene,renderer,data.manifest.bounds,compact);
    lighting.apply(false, mats, water, sky);
    shines.light(profiles.day);
    stage.append(renderer.domElement);
    const markers=makeMarkers(stage,data.places.landmarks,select);
    const measure=view.get('measure')==='1' ? measureRendering(stage,renderer,reflection?'평면 반사':'하늘 반사') : null;
    let active, dirty = true, raf, last = 0;
    const cameras = mappedCamera(renderer.domElement, data.manifest.bounds, {
      compact, reduced, ground, changed() { dirty = true; },
    });
    function resize() {
      const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
      cameras.resize(width, height);
      renderer.setSize(width, height, false);
    }
    const observer = new ResizeObserver(resize);
    destroy = () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      cameras.dispose();
      markers.dispose();
      measure?.destroy();
      lighting.dispose();
      water.dispose();
      releaseResources(renderer, scene);
    };
    cameras.reset();
    resize();
    let shaderError;
    renderer.debug.onShaderError = (gl, program, vert, frag) => {
      shaderError = new Error('경안천 3D 재질을 컴파일할 수 없습니다.', {
        cause: [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vert), gl.getShaderInfoLog(frag)]
          .filter(Boolean).join('\n'),
      });
    };
    sky.follow(cameras.camera);
    shines.mesh.visible = true;
    if (leaves) leaves.visible = true;
    renderer.compile(scene, cameras.camera);
    shines.mesh.visible = false;
    if (leaves) leaves.visible = false;
    renderer.render(scene, cameras.camera);
    renderer.debug.onShaderError = null;
    if (shaderError) throw shaderError;
    observer.observe(stage);
    function frame(now){
      raf=requestAnimationFrame(frame);
      if(document.hidden)return;
      cameras.update();
      const camera = cameras.camera;
      if(!dirty&&(reduced||now-last<30))return;
      water.tick(reduced?0:now*.001,camera.zoom);
      if(!reduced)shore.tick(now*.001);
      shines.tick(reduced ? 0 : now * .001, camera);
      if (leaves) leaves.visible = camera.isPerspectiveCamera;
      measure?.before();
      sky.follow(camera);
      renderer.render(scene,camera);
      markers.draw(camera,active);
      measure?.after();
      dirty=false;last=now;
    }
    raf=requestAnimationFrame(frame);
    return {
      focus(place) { active = place.id; cameras.focus(place); },
      reset: cameras.reset,
      zoom: cameras.zoom,
      detailView: cameras.detailView,
      light(dusk) {
        lighting.apply(dusk, mats, water, sky);
        shines.light(dusk ? profiles.dusk : profiles.day);
        shore.light(dusk);
        dirty = true;
      },
      destroy,
    };
  }catch(error){
    destroy();
    throw error;
  }
}
