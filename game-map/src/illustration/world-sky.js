// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 낮과 저녁의 하늘·해·안개와 등불.
import * as THREE from 'three';
import { profiles } from '../lighting.js';
import { imageTexture } from '../surfaces.js';

/** 해와 하늘빛을 장면에 더하고, 낮과 저녁의 하늘과 반사를 준비한다. */
export function worldSky(scene, renderer) {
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
  let accentLights=[];
  return {
    /** 가게와 길을 비추는 등. */
    addLamps(){
      accentLights=profiles.localLights.map(([x,y,z])=>{
        const {color,distance,decay}=profiles.localLight;
        const lamp=new THREE.PointLight(color,0,distance,decay);
        lamp.position.set(x,y,z);scene.add(lamp);
        return lamp;
      });
    },
    set(dusk,{water,lampMat,litGlass}){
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
    },
    dispose(){envs.forEach(target=>target.dispose());skies.forEach(tex=>tex.dispose());pmrem.dispose();},
    /** 한 번이라도 그린 뒤에는 그림자도 버린다. */
    disposeShadow(){light.shadow.dispose();},
  };
}
