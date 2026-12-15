import * as THREE from 'three';
import { onSeason, seasonUniform } from './season.js';

/**
 * What falls through the air around the eye: cherry petals in spring, leaves in autumn, snow in winter; nothing in summer.
 * One draw of points in a box that moves with the eye; each point falls and drifts in the shader, so nothing is written per frame.
 * The counts are those of the reference diorama's air (176 petals, 86 leaves, 648 flakes); sizes and colours are display estimates.
 */
const kinds = [
  { count: 176, size: .09, fall: .55, drift: 1.1, color: '#f3c9d5' },
  null,
  { count: 86, size: .14, fall: .9, drift: .9, color: '#c7712f' },
  { count: 648, size: .06, fall: 1.1, drift: .35, color: '#eef2f7' },
];
const box = 60, most = Math.max(...kinds.filter(Boolean).map(kind => kind.count));

export function makeWeather() {
  const seeds = new Float32Array(most * 3);
  for (let i = 0; i < most; i++) {
    // A fixed spread of points (golden ratio steps), so the air looks the same each time the map opens.
    seeds.set([(i * .6180339) % 1, (i * .7548777) % 1, (i * .5698403) % 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const air = { eye: { value: new THREE.Vector3() }, seconds: { value: 0 }, fall: { value: 1 }, drift: { value: 1 } };
  const material = new THREE.PointsMaterial({ size: 1, sizeAttenuation: true, alphaTest: .5, fog: false });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, air);
    shader.vertexShader = 'uniform vec3 eye; uniform float seconds, fall, drift;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      // Each point keeps its place in a ${box} m box that wraps around the eye.
      vec3 drop = position * ${box}. + vec3(sin(seconds * .7 + position.y * 40.) * drift, -seconds * fall * (.7 + .6 * position.z), cos(seconds * .5 + position.x * 30.) * drift);
      vec3 transformed = eye + mod(drop - eye + ${box / 2}., ${box}.) - ${box / 2}.;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (length(gl_PointCoord - .5) > .5) discard;`);
  };
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'Season air';
  const dress = season => {
    const kind = kinds[season];
    points.visible = Boolean(kind);
    if (!kind) return;
    geometry.setDrawRange(0, kind.count);
    material.size = kind.size;
    material.color.set(kind.color);
    air.fall.value = kind.fall;
    air.drift.value = kind.drift;
  };
  dress(seasonUniform.value);
  const stop = onSeason(dress);
  return {
    points,
    /** The eye in the coordinates of the points' parent, and whether it is a close (perspective) view: the air is not drawn from above. */
    update(eye, seconds, close) {
      air.eye.value.copy(eye);
      air.seconds.value = seconds;
      points.visible = close && Boolean(kinds[seasonUniform.value]);
    },
    dispose() {
      stop();
      geometry.dispose();
      material.dispose();
    },
  };
}
