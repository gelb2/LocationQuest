import * as THREE from 'three';
import { objectReflections } from '../mapped/object-reflections.js';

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
    float attenuation = smoothstep(.03, .27, facing) * (1. - smoothstep(28., 96., range)) * pulse;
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

export function makeObjectReflections(data, pixelRatio, replaced, points = objectReflections(data, replaced)) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(item => item.point), 3));
  geometry.setAttribute('surfaceNormal', new THREE.Float32BufferAttribute(points.flatMap(item => item.normal), 3));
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
    name: 'Object reflections', uniforms, vertexShader, fragmentShader, lights: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.visible = false;
  mesh.receiveShadow = true;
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
