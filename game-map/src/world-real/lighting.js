import * as THREE from 'three';
import { profiles } from '../lighting.js';
import './atmosphere.js';
import { environmentLight } from './environment-light.js';

export function mappedLighting(scene,renderer,bounds,compact) {
  const hemisphere=new THREE.HemisphereLight();
  const sun=new THREE.DirectionalLight();
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(compact?1024:2048);
  const [x0,z0,x1,z1]=bounds;
  const span=Math.max(x1-x0,z1-z0)*.68;
  Object.assign(sun.shadow.camera,{ left:-span,right:span,top:span,bottom:-span,near:20,far:2150 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00009;
  sun.shadow.normalBias=.42;
  scene.add(hemisphere,sun,sun.target);
  scene.background=new THREE.Color();
  scene.fog=new THREE.Fog(scene.background,300,2500);
  const target=new THREE.Vector3((x0+x1)/2,0,(z0+z1)/2);
  const environments = new Map();
  function apply(dusk,materials,water,sky) {
    const p=profiles[dusk?'dusk':'day'];
    if (!environments.has(dusk)) environments.set(dusk, environmentLight(p));
    scene.environment = environments.get(dusk);
    scene.environmentIntensity = dusk ? .38 : .43;
    sun.target.position.copy(target);
    sun.position.set(...p.sun.position).normalize().multiplyScalar(900).add(target);
    sun.color.set(p.sun.color);sun.intensity=dusk?3.1:3.75;
    hemisphere.color.set(p.sky.color);hemisphere.groundColor.set(p.sky.ground);
    hemisphere.intensity=dusk?1.75:1.12;
    scene.background.set(p.fog);scene.fog.color.set(p.fog);
    scene.fog.near = dusk ? 85 : 150;
    scene.fog.far = dusk ? 620 : 860;
    renderer.toneMappingExposure=dusk?1.06:1.18;
    for(const material of materials.facades)material.emissiveIntensity=dusk?.62:0;
    renderer.shadowMap.needsUpdate=true;
    water.light(p);
    sky.light(p, dusk);
  }
  return {
    apply,
    dispose() {
      sun.shadow.dispose();
      for (const texture of environments.values()) texture.dispose();
    },
  };
}
