import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { waterGeometrySteps } from './water-mesh.js';
import { drain } from './steps.js';
import { detailNormal } from './water-normal.js';
import { rapidCount, waterFragment } from './water-shader.js';
import { detailLayer, skywardLayer } from './detail-range.js';
import { isBrook, waterLevel } from '../mapped/water-level.js';

/** Where the river breaks: weirs, stepping stones and low crossings. */
function rapidLines({ surface, street, mobility }) {
  const lines = [...surface.water.flatMap(water => water.weirs ?? []), ...street.fences.filter(row => row.role === 'weir').map(row => row.path),
    ...mobility.bridges.filter(bridge => bridge.crossesWater && bridge.endpoints && bridge.deckY < 3).map(bridge => bridge.endpoints)];
  return lines.flatMap(line => line.slice(1).map((b, index) => [...line[index], ...b])).filter(([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az) > 3);
}

/** The level river mirrors what stands around it. Brooks follow the land, so they only mirror the sky. */
export const makeMappedWater = (...args) => drain(mappedWaterSteps(...args));

/** The river and brooks of `data`, a little of their surface a step. */
export function* mappedWaterSteps(data, options) {
  const { waterY } = data.elevation, level = waterLevel(data), normalTexture = detailNormal();
  const river = data.surface.water.filter(water => !isBrook(water)), brooks = data.surface.water.filter(isBrook);
  const parts = [
    river.length && (yield* waterSurface(data, river, { ...options, normalTexture })),
    brooks.length && (yield* waterSurface(data, brooks, { ...options, normalTexture, reflection: false, level: (x, z) => level(x, z) - waterY })),
  ].filter(Boolean);
  // The mirror is drawn before the picture, not in the middle of drawing it. Drawn inside, three.js keeps a second set of lights,
  // and every material looks its shader up again at each draw of both pictures.
  const mirrors = parts.filter(({ mesh }) => mesh.isReflector).map(({ mesh }) => {
    const draw = mesh.onBeforeRender;
    mesh.onBeforeRender = () => {};
    return { mesh, draw };
  });
  const sight = new THREE.Frustum(), viewing = new THREE.Matrix4();
  let every = 1, count = 0;
  return {
    meshes: parts.map(part => part.mesh),
    tick: (...now) => parts.forEach(part => part.tick(...now)),
    /** Draws what the river mirrors, if the camera sees the river. */
    reflect(renderer, scene, camera) {
      if (!mirrors.length || count++ % every) return;
      camera.updateMatrixWorld();
      sight.setFromProjectionMatrix(viewing.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { mesh, draw } of mirrors) {
        mesh.updateWorldMatrix(true, false);
        if (mesh.visible && sight.intersectsObject(mesh)) draw.call(mesh, renderer, scene, camera);
      }
    },
    /** A step of the frame budget: the river mirror is drawn every third frame. */
    lower() { every = 3; },
    light: profile => parts.forEach(part => part.light(profile)),
    dispose() {
      for (const { mesh } of parts) if (mesh.isReflector) mesh.dispose();
      normalTexture.dispose();
    },
  };
}

function* waterSurface(data, polygons, { reflection, resolution, bedColor, materialLayers, normalTexture, level }) {
  const geometry=yield* waterGeometrySteps(polygons, 8, data.manifest.bounds, level);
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
      reflected.layers.disable(skywardLayer);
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
  };
}
