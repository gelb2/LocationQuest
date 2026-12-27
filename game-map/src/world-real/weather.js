import * as THREE from 'three';
import { onSeason, seasonUniform } from './season.js';
import { markMoving } from './static-cache.js';

/**
 * What falls through the air around the eye: cherry petals in spring, leaves in autumn, snow in winter; nothing in summer.
 * One draw of points in a box that moves with the eye; each point falls and drifts in the shader, so nothing is written per frame.
 * The counts of petals and leaves are those of the reference diorama's air (176, 86); the flakes, sizes and colours are display estimates.
 * Seen from above the box around the eye would be one clump in the middle of the picture, so there the points fall over the whole picture instead.
 */
const kinds = [
  { count: 176, size: .09, fall: .55, drift: 1.1, color: '#f3c9d5' },
  null,
  { count: 86, size: .14, fall: .9, drift: .9, color: '#c7712f' },
  { count: 1600, size: .085, fall: 1.1, drift: .35, color: '#eef2f7' },
];
const picture = new THREE.Vector2();
const box = 60, most = Math.max(...kinds.filter(Boolean).map(kind => kind.count));

export function makeWeather() {
  const seeds = new Float32Array(most * 3);
  for (let i = 0; i < most; i++) {
    // A fixed spread of points (golden ratio steps), so the air looks the same each time the map opens.
    seeds.set([(i * .6180339) % 1, (i * .7548777) % 1, (i * .5698403) % 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  // 점은 눈을 둘러싼 상자 안에만 있다. 위에서 볼 때는 그림 전체에 흩어지지만 카메라가 이 구의 가운데라 늘 함께 그린다.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), box / 2 * Math.sqrt(3) + 1);
  const air = { eye: { value: new THREE.Vector3() }, seconds: { value: 0 }, fall: { value: 1 }, drift: { value: 1 }, near: { value: 0 }, sharp: { value: 1 }, wide: { value: 1 } };
  const material = new THREE.PointsMaterial({ size: 1, sizeAttenuation: true, alphaTest: .5, fog: false });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, air);
    shader.vertexShader = 'uniform vec3 eye; uniform float seconds, fall, drift, near, sharp, wide;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      // Each point keeps its place in a ${box} m box that wraps around the eye.
      vec3 drop = position * ${box}. + vec3(sin(seconds * .7 + position.y * 40.) * drift, -seconds * fall * (.7 + .6 * position.z), cos(seconds * .5 + position.x * 30.) * drift);
      vec3 transformed = eye + mod(drop - eye + ${box / 2}., ${box}.) - ${box / 2}.;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      if (near < .5) {
        // Over the whole picture: near flakes are larger and faster than far ones.
        float close = .25 + .75 * position.z * position.z;
        vec2 at = vec2(position.x + (sin(seconds * (.35 + .3 * position.y) + position.y * 40.) * .02 * drift + seconds * .008) / wide * close, position.y - seconds * fall * .055 * close);
        gl_Position = vec4(fract(at) * 2.1 - 1.05, -.98, 1.);
        gl_PointSize = (1.4 + 2.8 * close) * sharp;
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (length(gl_PointCoord - .5) > .5) discard;`);
  };
  const points = new THREE.Points(geometry, material);
  points.name = 'Season air';
  markMoving(points);
  // The camera of this very drawing decides, whatever the last update said.
  points.onBeforeRender = (renderer, scene, camera) => { air.near.value = camera.isPerspectiveCamera && !camera.userData.mapHigh ? 1 : 0; air.sharp.value = renderer.getPixelRatio(); renderer.getSize(picture); air.wide.value = Math.max(.4, picture.x / Math.max(1, picture.y)); material.uniformsNeedUpdate = true; };
  const dress = season => {
    const kind = kinds[season];
    points.visible = Boolean(kind);
    // Nothing to draw in summer, even where another part of the map turns hidden objects back on.
    geometry.setDrawRange(0, kind?.count ?? 0);
    if (!kind) return;
    material.size = kind.size;
    material.color.set(kind.color);
    air.fall.value = kind.fall;
    air.drift.value = kind.drift;
  };
  dress(seasonUniform.value);
  const stop = onSeason(dress);
  return {
    points,
    /** The eye in the coordinates of the points' parent. */
    update(eye, seconds) {
      geometry.boundingSphere.center.copy(air.eye.value.copy(eye));
      air.seconds.value = seconds;
      points.visible = Boolean(kinds[seasonUniform.value]);
    },
    dispose() {
      stop();
      geometry.dispose();
      material.dispose();
    },
  };
}
