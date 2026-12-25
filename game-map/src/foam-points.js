import * as THREE from 'three';
import { foamCount, sampleFoam } from './river-foam.js';

export function makeFoamPoints(renderer){
  const geometry=new THREE.BufferGeometry();
  const positions=new Float32Array(foamCount*3);
  const alphas=new Float32Array(foamCount);
  const position=new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage);
  const opacity=new THREE.BufferAttribute(alphas,1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',position);
  geometry.setAttribute('foamAlpha',opacity);
  const material=new THREE.ShaderMaterial({
    name:'River foam',transparent:true,depthWrite:false,
    uniforms:{pixelRatio:{value:renderer.getPixelRatio()}, tint:{value:new THREE.Color('#bad1bf')}},
    vertexShader:`
      attribute float foamAlpha;
      uniform float pixelRatio;
      varying float strength;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        strength=foamAlpha*(1.-smoothstep(110.,260.,-view.z));
        gl_PointSize=clamp(175./max(20.,-view.z),1.3,4.6)*pixelRatio;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float strength;
      void main(){
        vec2 shape=(gl_PointCoord-.5)*vec2(1.8,3.6);
        float coverage=1.-smoothstep(.55,1.,length(shape));
        gl_FragColor=vec4(tint,strength*coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const object=new THREE.Points(geometry,material);
  object.frustumCulled=false;
  return {
    object,
    update(seconds){
      sampleFoam(seconds,positions,alphas);
      position.needsUpdate=true;
      opacity.needsUpdate=true;
    },
    light(dusk){material.uniforms.tint.value.set(dusk?'#9badab':'#bad1bf');},
  };
}
