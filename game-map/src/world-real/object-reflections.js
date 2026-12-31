import * as THREE from 'three';
import { objectReflections } from '../mapped/object-reflections.js';
import { coveredByBuildings } from '../shared/building-cover.js';

/** 반짝임이 다 옅어지는 거리(m)와, 이보다 비스듬히 보면 사라지는 각의 코사인. 셰이더의 식과 보낼 점을 고르는 셈이 함께 쓴다. */
const reach = 96, graze = .03, pickReach = reach + .1;

const vertexShader = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform vec3 sunDirection;
  uniform float time;
  uniform float pixelRatio;
  attribute vec3 surfaceNormal;
  attribute float phase;
  attribute float isMetal;
  varying float strength;
  varying float direct;
  varying float metal;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.);
    vec3 cameraRay = cameraPosition - worldPosition.xyz;
    float range = length(cameraRay);
    vec3 sight = cameraRay / max(range, .001);
    float facing = max(dot(sight, surfaceNormal), 0.);
    float sunlight = max(dot(surfaceNormal, sunDirection), 0.);
    float mirror = max(dot(reflect(-sunDirection, surfaceNormal), sight), 0.);
    float wetGleam = pow(mirror, mix(15., 29., isMetal)) * sunlight;
    float skyGleam = pow(1. - facing, 3.) * mix(.40, .18, isMetal);
    float pulse = .76 + .24 * sin(time * .61 + phase * 54.);
    float attenuation = smoothstep(${graze}, .27, facing) * (1. - smoothstep(28., ${reach.toFixed(1)}, range)) * pulse;
    strength = attenuation * skyGleam;
    direct = attenuation * wetGleam;
    metal = isMetal;
    vec4 mvPosition = viewMatrix * worldPosition;
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = pixelRatio * mix(1.7, 4.8, 1. - smoothstep(12., 82., range));
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform vec3 lightColor;
  uniform vec3 skyColor;
  varying float strength;
  varying float direct;
  varying float metal;

  void main() {
    vec2 p = abs(gl_PointCoord - .5);
    float shape = 1. - smoothstep(.10, .48, length(p * vec2(mix(.83, .67, metal), 1.9)));
    float alpha = (strength + direct * getShadowMask()) * shape;
    if (alpha < .014) discard;
    gl_FragColor = vec4(mix(skyColor, lightColor, metal * .63 + .15), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 점을 고를 때마다 돌려 쓰는 계산 자리. `sides` 는 화면 여섯 면의 방향과 거리다. */
const eye = new THREE.Vector3(), picture = new THREE.Vector4(), sight = new THREE.Matrix4(), frustum = new THREE.Frustum(), ball = new THREE.Sphere(), sides = new Float64Array(24);
const keepArray = () => {};

/** `camera` 의 여섯 면을 세계 좌표로 `sides` 에 적는다. 중심이 화면 옆을 벗어나도 점의 반지름만큼은 그려지므로 옆면을 `radius` 화소 넓힌다. */
function readSides(camera, radius) {
  sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const { z: width, w: height } = picture, m = sight.elements;
  // 그림의 크기를 모르면 화면의 두 배를 본다.
  const wide = 1 + (width > 0 ? 2 * radius / width : 1), tall = 1 + (height > 0 ? 2 * radius / height : 1);
  for (let at = 0; at < 16; at += 4) { m[at] /= wide; m[at + 1] /= tall; }
  frustum.setFromProjectionMatrix(sight, camera.coordinateSystem, camera.reversedDepth);
  for (let p = 0; p < 6; p++) {
    const { normal, constant } = frustum.planes[p];
    sides[p * 4] = normal.x; sides[p * 4 + 1] = normal.y; sides[p * 4 + 2] = normal.z; sides[p * 4 + 3] = constant;
  }
}

/** 점의 화면 반지름을 그리는 끝의 세계 길이로 옮겨, 이미 구한 묶음의 경계에 더한다. */
function hidden(camera, pixels) {
  const { center: { x, y, z }, radius } = ball, { z: width, w: height } = picture;
  const view = camera.matrixWorldInverse.elements, projection = camera.projectionMatrix.elements, world = camera.matrixWorld.elements;
  // 그림 크기를 모르면 한 화소를 기준으로 넓게 잡는다. 점이 그려지는 가장 먼 깊이에서도 이 경계 안에 든다.
  const depth = pickReach * Math.hypot(view[2], view[6], view[10]);
  const across = 2 * pixels * depth / (Math.max(1, width) * Math.abs(projection[0]));
  const up = 2 * pixels * depth / (Math.max(1, height) * Math.abs(projection[5]));
  const dx = radius + Math.abs(world[0]) * across + Math.abs(world[4]) * up;
  const dy = radius + Math.abs(world[1]) * across + Math.abs(world[5]) * up;
  const dz = radius + Math.abs(world[2]) * across + Math.abs(world[6]) * up;
  return coveredByBuildings(camera, x - dx, y - dy, z - dz, x + dx, y + dy, z + dz);
}

/** 그림마다 그 카메라의 화면에 들고 빛이 0이 아닌 점만 보낸다. 건물에 다 가린 묶음은 점을 고르기 전에 뺀다. */
export function makeObjectReflections(data, pixelRatio, replaced, points = objectReflections(data, replaced)) {
  // 도형은 GPU에 올린 뒤 배열을 놓는다(webgl-resources.js). 점을 고를 때 읽을 자리와 방향의 배열은 여기서도 쥔다.
  const geometry = new THREE.BufferGeometry(), places = Float32Array.from(points.flatMap(item => item.point)), normals = Float32Array.from(points.flatMap(item => item.normal));
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setAttribute('surfaceNormal', new THREE.BufferAttribute(normals, 3));
  geometry.computeBoundingSphere();
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(points.map(item => item.phase), 1));
  geometry.setAttribute('isMetal', new THREE.Float32BufferAttribute(points.map(item => Number(item.kind === 'metal')), 1));
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    sunDirection: { value: new THREE.Vector3() },
    lightColor: { value: new THREE.Color() },
    skyColor: { value: new THREE.Color() },
    time: { value: 0 },
    pixelRatio: { value: pixelRatio },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, lights: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.name = 'Object reflections';
  mesh.visible = false;
  mesh.receiveShadow = true;
  const count = places.length / 3, order = count > 65535 ? new Uint32Array(count) : new Uint16Array(count), range = { start: 0, count: 0 };
  for (let i = 0; i < count; i++) order[i] = i;
  const index = new THREE.BufferAttribute(order, 1).setUsage(THREE.DynamicDrawUsage), bound = geometry.boundingSphere.clone();

  /** 이 눈에 보이는 점의 번호를 `order` 의 앞에서부터 원래 차례로 적고 그 수를 준다. */
  function choose(renderer, camera) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (ball.copy(bound).applyMatrix4(mesh.matrixWorld).distanceToPoint(eye) >= pickReach) return 0;
    const pixels = uniforms.pixelRatio.value * 2.4 + 1;
    picture.set(0, 0, 0, 0);
    renderer?.getCurrentViewport?.(picture);
    if (camera.isPerspectiveCamera && hidden(camera, pixels)) return 0;
    readSides(camera, pixels);
    const { elements: m } = mesh.matrixWorld;
    let n = 0, first = -1, last = -1;
    for (let i = 0, at = 0; i < count; i++, at += 3) {
      const px = places[at], py = places[at + 1], pz = places[at + 2];
      const x = m[0] * px + m[4] * py + m[8] * pz + m[12], y = m[1] * px + m[5] * py + m[9] * pz + m[13], z = m[2] * px + m[6] * py + m[10] * pz + m[14];
      const dx = eye.x - x, dy = eye.y - y, dz = eye.z - z, away = Math.sqrt(dx * dx + dy * dy + dz * dz);
      // 셰이더처럼 방향은 조각을 따라 돌리지 않는다. GPU의 셈은 끝자리가 달라 경계보다 조금 넉넉히 남긴다.
      if (away >= pickReach || dx * normals[at] + dy * normals[at + 1] + dz * normals[at + 2] + .002 <= (graze - .001) * away) continue;
      let out = false;
      for (let p = 0; p < 24 && !out; p += 4) out = sides[p] * x + sides[p + 1] * y + sides[p + 2] * z + sides[p + 3] < -.01;
      if (out) continue;
      if (order[n] !== i) { order[n] = i; if (first < 0) first = n; last = n; }
      n++;
    }
    if (last >= 0) send(first, last + 1);
    return n;
  }
  /** 달라진 칸만 올린다. 앞서 적은 구간이 아직 올라가지 않았으면 함께 올린다. */
  function send(from, to) {
    const { updateRanges } = index;
    if (updateRanges.length) { from = Math.min(from, range.start); to = Math.max(to, range.start + range.count); }
    range.start = from; range.count = to - from;
    updateRanges.length = 0; updateRanges.push(range);
    index.needsUpdate = true;
  }
  // 거울과 화면은 눈이 다르다. three.js는 이 함수를 부른 바로 다음에 색인을 올리고 그리므로 그림마다 제 점을 보낸다.
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (geometry.index !== index) geometry.setIndex(index);
    // 조각을 장면에 붙이는 일이 색인의 배열도 놓게 해 둔다. 이 색인은 계속 고치므로 되돌린다.
    index.array = order; index.onUploadCallback = keepArray;
    // 셰이더를 준비하는 그림은 보이는 점이 없어도 그려야 한다.
    if (camera.userData.flightPreparation) { geometry.setDrawRange(0, Math.min(3, count)); return; }
    // 수가 음수이면 three.js가 드로우콜을 내지 않는다. 0이면 빈 드로우콜이 남는다.
    geometry.setDrawRange(0, choose(renderer, camera) || -1);
  };
  return {
    mesh,
    tick(time, camera) {
      mesh.visible = camera.isPerspectiveCamera && !camera.userData.mapHigh;
      uniforms.time.value = time;
    },
    light(profile) {
      uniforms.sunDirection.value.set(...profile.sun.position).normalize();
      uniforms.lightColor.value.set(profile.sun.color);
      uniforms.skyColor.value.set(profile.sky.color);
    },
  };
}
