import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { waterGeometry } from './water-mesh.js';
import { detailNormal } from './water-normal.js';
import { rapidCount, waterFragment } from './water-shader.js';
import { detailLayer } from './detail-range.js';

/** Where the river breaks: weirs, stepping stones and low crossings. */
function rapidLines({ surface, street, mobility }) {
  const lines = [...surface.water.flatMap(water => water.weirs ?? []), ...street.fences.filter(row => row.role === 'weir').map(row => row.path),
    ...mobility.bridges.filter(bridge => bridge.crossesWater && bridge.endpoints && bridge.deckY < 3).map(bridge => bridge.endpoints)];
  return lines.flatMap(line => line.slice(1).map((b, index) => [...line[index], ...b])).filter(([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az) > 3);
}

export function makeMappedWater(data, { reflection, resolution, compact, bedColor, materialLayers }) {
  const geometry=waterGeometry(data.surface.water, compact ? 13 : 8, data.manifest.bounds);
  const normalTexture=detailNormal();
  const rapids = rapidLines(data).slice(0, rapidCount);
  const shader={
    name:'GyeonganSurveyWater',
    lights: true,
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      color:{value:new THREE.Color('#3f6971')},tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},
      timeAt:{value:0},detailScale:{value:1},sun:{value:new THREE.Vector3()},sunColor:{value:new THREE.Color()},
      skyTop:{value:new THREE.Color()},skyLow:{value:new THREE.Color()},fogColor:{value:new THREE.Color()},fogDistance:{value:900},detailNormals:{value:null},bedColor:{value:null},materialLayers:{value:null},
      rapids: { value: Array.from({ length: rapidCount }, (_, index) => new THREE.Vector4(...(rapids[index] ?? [9e4, 9e4, 9e4, 9e4]))) },
    },
    vertexShader:`
      #include <common>
      #include <shadowmap_pars_vertex>
      attribute float bankDistance;
      attribute vec2 current;
      varying vec2 stream;
      varying vec3 point;
      varying float shore;
      varying vec4 reflectionUv;
      uniform float timeAt;
      uniform mat4 textureMatrix;
      void main(){
        vec4 worldPosition=modelMatrix*vec4(position,1.);
        shore=bankDistance;
        stream=current;
        float edge=smoothstep(0.,4.5,shore);
        vec2 p=worldPosition.xz;
        worldPosition.y+=edge*(sin(dot(p,vec2(.22,.10))-timeAt*.92)*.12
          +sin(dot(p,vec2(-.19,.35))+timeAt*.56)*.07
          +sin(dot(p,vec2(.64,-.39))-timeAt*1.46)*.033);
        point=worldPosition.xyz;
        reflectionUv=textureMatrix*vec4(position,1.);
        vec4 mvPosition = viewMatrix * worldPosition;
        vec3 transformedNormal = normalize(normalMatrix * vec3(0., 0., 1.));
        #include <shadowmap_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: waterFragment(reflection),
  };
  const mesh=reflection
    ? new Reflector(geometry,{ color:'#3f6971',clipBias:.003,textureWidth:resolution,textureHeight:resolution,multisample:0,shader })
    : new THREE.Mesh(geometry,new THREE.ShaderMaterial(shader));
  if (reflection) {
    const mirror = mesh.getReflectionCamera;
    mesh.getReflectionCamera = camera => {
      const reflected = mirror.call(mesh, camera);
      reflected.layers.disable(detailLayer);
      return reflected;
    };
  }
  mesh.material.lights = true;
  mesh.receiveShadow = true;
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
      u.color.value.set(profile.water);
    },
    dispose(){if(mesh.isReflector)mesh.dispose();normalTexture.dispose();},
  };
}
