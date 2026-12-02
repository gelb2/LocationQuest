import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { waterGeometry } from './water-mesh.js';
import { detailNormal } from './water-normal.js';
import { waterFragment } from './water-shader.js';

export function makeMappedWater(data, { reflection, resolution, compact, bedColor, materialLayers }) {
  const geometry=waterGeometry(data.surface.water, compact ? 13 : 8, data.manifest.bounds);
  const normalTexture=detailNormal();
  const shader={
    name:'GyeonganSurveyWater',
    uniforms:{
      color:{value:new THREE.Color('#3f6971')},tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},
      timeAt:{value:0},detailScale:{value:1},sun:{value:new THREE.Vector3()},sunColor:{value:new THREE.Color()},
      skyTop:{value:new THREE.Color()},skyLow:{value:new THREE.Color()},fogColor:{value:new THREE.Color()},fogDistance:{value:900},detailNormals:{value:null},bedColor:{value:null},materialLayers:{value:null},
    },
    vertexShader:`
      attribute float bankDistance;
      varying vec3 point;
      varying float shore;
      varying vec4 reflectionUv;
      uniform float timeAt;
      uniform mat4 textureMatrix;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        shore=bankDistance;
        float edge=smoothstep(0.,4.5,shore);
        vec2 p=world.xz;
        world.y+=edge*(sin(dot(p,vec2(.22,.10))-timeAt*.92)*.12
          +sin(dot(p,vec2(-.19,.35))+timeAt*.56)*.07
          +sin(dot(p,vec2(.64,-.39))-timeAt*1.46)*.033);
        point=world.xyz;
        reflectionUv=textureMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: waterFragment(reflection),
  };
  const mesh=reflection
    ? new Reflector(geometry,{ color:'#3f6971',clipBias:.003,textureWidth:resolution,textureHeight:resolution,multisample:0,shader })
    : new THREE.Mesh(geometry,new THREE.ShaderMaterial(shader));
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=data.elevation.waterY+.07;
  const u=mesh.material.uniforms;
  u.detailNormals.value = normalTexture;
  u.bedColor.value = bedColor;
  u.materialLayers.value = materialLayers;
  return {
    mesh,
    tick(time,zoom){u.timeAt.value=time;u.detailScale.value=zoom;},
    light(profile){
      u.sun.value.set(...profile.sun.position).normalize();
      u.sunColor.value.set(profile.sun.color);
      u.skyTop.value.set(profile.sky.gradient[0]);
      u.skyLow.value.set(profile.sky.gradient[2]);
      u.fogColor.value.set(profile.fog);
      u.color.value.set(profile.pixels.water).multiplyScalar(1.18);
    },
    dispose(){if(mesh.isReflector)mesh.dispose();normalTexture.dispose();},
  };
}
