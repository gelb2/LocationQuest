import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { drawRules } from '../shared/draw-rules.js';
import { paintFarWater } from './water-far.js';
import { waterGeometrySteps } from './water-mesh.js';
import { waterFallSteps } from '../mapped/water-falls.js';
import { drain } from './steps.js';
import { seenSun } from '../lighting.js';
import { mirrorSight } from '../shared/mirror-sight.js';
import { detailNormal } from './water-normal.js';
import { rapidCount, waterFragment } from './water-shader.js';
import { detailLayer, highAbove, skywardLayer } from './detail-range.js';
import { isBrook, isLake, isWide, waterLevel, wideLevels, hanRiver } from '../mapped/water-level.js';

/** 서울 하천의 물색을 푸른색 쪽으로 당기는 정도. 1이면 바닥의 자갈과 녹색이 전혀 비치지 않는다. */
const channelDepth = .94;

/** Where the river breaks: weirs, stepping stones and low crossings. */
function rapidLines({ surface, street, mobility }) {
  const lines = [...surface.water.flatMap(water => water.weirs ?? []), ...street.fences.filter(row => row.role === 'weir').map(row => row.path),
    ...mobility.bridges.filter(bridge => bridge.crossesWater && bridge.endpoints && bridge.deckY < 3).map(bridge => bridge.endpoints)];
  return lines.flatMap(line => line.slice(1).map((b, index) => [...line[index], ...b])).filter(([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az) > 3);
}

/** The level river mirrors what stands around it. Seoul's streams do too, from a mirror laid at their own level; a region's brooks only mirror the sky. */
export const makeMappedWater = (...args) => drain(mappedWaterSteps(...args));

/** The river and brooks of `data`, a little of their surface a step. */
export function* mappedWaterSteps(data, options) {
  const { waterY } = data.elevation, level = waterLevel(data, options.riverLevel, options.hanLevel), normalTexture = detailNormal();
  const han = options.hanLevel ? data.surface.water.filter(water => water.sourceId === hanRiver) : [];
  // 석촌호수처럼 한 조각은 강, 옆 조각은 하천 기록으로 담은 호수도 이어진 한 물로 그린다.
  const lakes = options.seoul ? data.surface.water.filter(water => isLake(water) && !han.includes(water)) : [], rest = data.surface.water.filter(water => !han.includes(water) && !lakes.includes(water));
  const river = rest.filter(water => water.role !== 'stream'), wide = rest.filter(isWide), brooks = rest.filter(isBrook);
  // A lake or river of the stream records lies at the level of its own shore. Each one's level is worked out a step at a time.
  const levels = wideLevels(data);
  for (const item of wide) { levels(item); yield; }
  // On a tile two waters that meet may lie at different levels; the higher one is closed down to the lower.
  const falls = options.tiled ? (yield* waterFallSteps(data, options.riverLevel, options.hanLevel)).map(fall => ({ ...fall, low: fall.low.map(y => y - waterY) })) : [];
  // 서울의 하천은 제 수면에 놓인 거울을 읽는다. 광주시의 개울은 하늘만 비춘다.
  const brooklike = { reflection: false, mirror: options.seoul ? options.mirror : undefined, stream: true };
  const parts = [
    han.length && (yield* waterSurface(data, han, { ...options, falls, normalTexture, deepRiver: true, beside: data.edge?.river, joined: options.tiled && 8, level: x => options.hanLevel(x) - waterY })),
    // On a tile the river runs down with the city's level of wide water.
    river.length && (yield* waterSurface(data, river, { ...options, falls, normalTexture, joined: options.tiled && 2, level: options.riverLevel && ((x, z, item) => (item?.mouth ? levels(item)(x, z) : item?.level ?? options.riverLevel(x, z)) - waterY) })),
    lakes.length && (yield* waterSurface(data, lakes, { ...options, falls, normalTexture, ...brooklike, still: true, level: (x, z, item) => item.level - waterY })),
    wide.length && (yield* waterSurface(data, wide, { ...options, falls, normalTexture, ...brooklike, still: true, level: (x, z, item) => levels(item)(x, z) - waterY })),
    brooks.length && (yield* waterSurface(data, brooks, { ...options, falls, normalTexture, ...brooklike, level: (x, z) => level(x, z) - waterY })),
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
    heightAt: level,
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
    lower(on = true) { every = on ? 3 : 1; },
    light: profile => parts.forEach(part => part.light(profile)),
    dispose() {
      // 물결 그림은 모든 조각이 함께 쓴다. 조각 하나가 떠날 때 버리면 남은 물이 거울처럼 평평해진다.
      for (const { mesh } of parts) if (mesh.isReflector) mesh.dispose();
    },
  };
}

/** One mirror for every tile. It lies level under where the camera looks; each tile's water reads the same picture.
 * `draw` renders it before the picture at height `y`, at a river's level or, with `onStream`, at a stream's. */
export function sharedMirror(resolution) {
  const mirror = new Reflector(new THREE.PlaneGeometry(1, 1), { clipBias: .003, textureWidth: resolution, textureHeight: resolution, multisample: 0 });
  const reflect = mirror.getReflectionCamera;
  mirror.getReflectionCamera = camera => {
    const reflected = reflect.call(mirror, camera);
    reflected.layers.disable(detailLayer);
    reflected.layers.disable(skywardLayer);
    // 거울에 그릴 것을 고르는 곳(part-spans.js, tree-patches.js, stage-pick.js)이 읽는다. 직교 카메라의 자리는 보는 곳에서 멀어 끝을 재지 않는다.
    Object.assign(reflected.userData, { mirror: rule, waterY: mirror.position.y, mirrorEnd: camera.isPerspectiveCamera ? forStream ? rule.stream : rule.river : Infinity });
    mirrorSight.camera = reflected;
    return reflected;
  };
  mirror.rotation.x = -Math.PI / 2;
  const under = new THREE.Matrix4(), inverse = new THREE.Matrix4();
  let every = 1, count = 0, forStream = false, rule = drawRules().reach.mirror;
  return {
    /** 반사를 섞는 정도(0~1). 거울을 다른 물로 옮기는 동안 내려갔다 올라온다. */
    strength: 1,
    /** 거울이 놓인 높이, 섞는 정도, 수면이 그 높이에서 벗어난 만큼 흐리게 할지. 강은 제 거울을 그대로 읽는다. */
    fit(stream, target) { return target.set(mirror.position.y, this.strength, stream || forStream ? 1 : 0); },
    texture: mirror.getRenderTarget().texture,
    /** Where a mesh's corners fall on the mirror's picture. */
    matrixFor: (mesh, target) => target.multiplyMatrices(under, mesh.matrixWorld),
    draw(renderer, scene, camera, x, y, z, onStream = false, rules = rule) {
      // 다른 물로 옮긴 첫 장은 거르지 않는다.
      if (count++ % every && onStream === forStream) return;
      forStream = onStream;
      rule = rules;
      mirror.position.set(x, y, z);
      mirror.updateMatrixWorld();
      mirror.onBeforeRender(renderer, scene, camera);
      under.multiplyMatrices(mirror.material.uniforms.textureMatrix.value, inverse.copy(mirror.matrixWorld).invert());
    },
    lower(on = true) { every = on ? 3 : 1; },
    dispose() { mirrorSight.camera = undefined; mirror.dispose(); mirror.geometry.dispose(); },
  };
}

function* waterSurface(data, polygons, { reflection, resolution, bedColor, materialLayers, normalTexture, level, mirror, stream = false, still = false, tiled = false, joined = false, seoul = false, deepRiver = false, falls = [], beside }) {
  // A piece of the Han with no waterway near it flows west, as the river does through the city.
  const geometry=yield* waterGeometrySteps(polygons, 8, data.manifest.bounds, level, tiled, deepRiver ? [-1, 0] : undefined, joined, falls.filter(({ item }) => polygons.includes(item)), beside);
  const rapids = rapidLines(data).slice(0, rapidCount);
  const shader={
    name:'GyeonganSurveyWater',
    clipping: true,
    lights: true,
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      color:{value:new THREE.Color('#3f6971')},tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},
      waterDusk:{value:0},deepRiver:{value:deepRiver ? 1 : 0},channel:{value:seoul && !deepRiver ? channelDepth : 0},mirrorFit:{value:new THREE.Vector3(0, 1, 0)},softDusk:{value:false},aerial:{value:false},high:{value:0},timeAt:{value:0},detailScale:{value:1},flowing:{value:still ? .18 : 1},sun:{value:new THREE.Vector3()},sunColor:{value:new THREE.Color()},
      skyTop:{value:new THREE.Color()},skyLow:{value:new THREE.Color()},fogColor:{value:new THREE.Color()},fogDistance:{value:900},detailNormals:{value:null},bedColor:{value:null},materialLayers:{value:null},
      rapids: { value: Array.from({ length: rapidCount }, (_, index) => new THREE.Vector4(...(rapids[index] ?? [9e4, 9e4, 9e4, 9e4]))) },
      // limitReach shares its own end of what is drawn with these.
      drawAim: { value: new THREE.Vector3() }, drawEnd: { value: 1e9 }, plainFrom: { value: drawRules().water.lod.m[0] },
    },
    vertexShader:`
      #include <common>
      #include <clipping_planes_pars_vertex>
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
        ${tiled ? '' : `worldPosition.y+=edge*(sin(dot(p,vec2(.22,.10))-timeAt*.92)*.12
          +sin(dot(p,vec2(-.19,.35))+timeAt*.56)*.07
          +sin(dot(p,vec2(.64,-.39))-timeAt*1.46)*.033);`}
        point=worldPosition.xyz;
        reflectionUv=textureMatrix*vec4(position,1.);
        vec4 mvPosition = viewMatrix * worldPosition;
        vec3 transformedNormal = normalize(normalMatrix * vec3(0., 0., 1.));
        #include <shadowmap_vertex>
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: waterFragment(reflection || Boolean(mirror)),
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
      // 구역 지도의 강은 구역을 모두 비춘다.
      Object.assign(reflected.userData, { mirror: drawRules().reach.mirror, waterY: mesh.position.y, mirrorEnd: Infinity });
      return reflected;
    };
  }
  mesh.material.lights = true;
  paintFarWater(mesh.material);
  mesh.receiveShadow = true;
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=data.elevation.waterY+.07;
  const u=mesh.material.uniforms;
  if (mirror) {
    // The mirror's own camera leaves this layer out, so the river is not drawn into the picture it reads.
    mesh.layers.set(detailLayer);
    mesh.userData.readsMirror = true;
    u.tDiffuse.value = mirror.texture;
    mesh.userData.stream = stream;
    mesh.onBeforeRender = () => { mirror.matrixFor(mesh, u.textureMatrix.value); mirror.fit(stream, u.mirrorFit.value); };
  }
  u.detailNormals.value = normalTexture;
  u.bedColor.value = bedColor;
  u.materialLayers.value = materialLayers;
  return {
    mesh,
    /** `aerial` 은 모든 물을 위에서 본 물로 그릴 때, `height` 는 위에서 보는 자유모드의 눈 높이(m)다. */
    tick(time, zoom, aerial = false, height = 0) {
      u.timeAt.value = time; u.detailScale.value = zoom; u.aerial.value = aerial;
      u.high.value = highAbove(height);
    },
    light(profile) { lightWater(u, profile, seoul); },
  };
}

export function lightWater(u, profile, seoul) {
  u.sun.value.set(...seenSun(profile)).normalize();
  u.sunColor.value.set(profile.sun.color);
  u.skyTop.value.set(profile.sky.gradient[0]);
  u.skyLow.value.set(profile.sky.gradient[2]);
  u.fogColor.value.set(profile.fog);
  u.color.value.set(profile.water);
  u.waterDusk.value = seoul ? profile.waterDusk : 0;
  u.softDusk.value = u.waterDusk.value > 0;
}
