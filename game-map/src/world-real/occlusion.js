// 정본: [카메라와 화면](../../../game-mode/README.md#카메라와-화면)
import { Vector3 } from 'three';
import { patchMaterial, screenDither } from './lod.js';

const samples = 5, interval = .05;
const occluder = /wall|building|facade|roof|tree|trunk|bark|leav|landmark|tower|shop|sign|lamps?|utility poles|civic/i;
const position = `#include <worldpos_vertex>
  vec4 coverAt = vec4(transformed, 1.);
  #ifdef USE_BATCHING
    coverAt = batchingMatrix * coverAt;
  #endif
  #ifdef USE_INSTANCING
    coverAt = instanceMatrix * coverAt;
  #endif
  coverWorld = (modelMatrix * coverAt).xyz;`;
const discard = `#include <alphatest_fragment>
  if (coverOn && dot(cameraPosition - coverNow, cameraPosition - coverNow) < 1.) {
    vec3 away = coverWorld - coverNow;
    // Fragments well past the tank cannot obscure it.
    vec3 current = coverAim[0] - coverEye[0], local = coverWorld - coverEye[0];
    vec3 gap = cross(current, local);
    if (dot(away, away) < coverRadius2 && dot(gap, gap) < 196. * dot(current, current)) {
      float cover = 0.;
      for (int i = 0; i < ${samples}; ++i) {
        vec3 arm = coverAim[i] - coverEye[i], from = coverWorld - coverEye[i];
        float at = dot(from, arm) / max(1., dot(arm, arm));
        if (at > -.15 && at < 1.05) {
          vec3 off = from - arm * clamp(at, 0., 1.);
          cover += 1. - smoothstep(12., 30., dot(off, off));
        }
      }
      if (cover * ${1 / samples} > screenDither()) discard;
    }
  }`;

export function cameraOcclusion(ground) {
  const vector = () => new Vector3(), vectors = () => Array.from({ length: samples }, vector);
  const enabled = { value: false }, eye = { value: vectors() }, aim = { value: vectors() };
  const now = { value: vector() }, radius = { value: 0 }, far = vector(), seen = new WeakSet();
  let at = 0, last = -Infinity;
  function add(root, force = false) {
    root.traverse(object => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!material || material === ground || seen.has(material) || material.isShaderMaterial || (!force && !occluder.test(object.name + ' ' + material.name))) continue;
        seen.add(material);
        patchMaterial(material, 'battle-cover', shader => {
          Object.assign(shader.uniforms, { coverOn: enabled, coverNow: now, coverRadius2: radius, coverEye: eye, coverAim: aim });
          shader.vertexShader = 'varying vec3 coverWorld;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', position);
          const dither = shader.fragmentShader.includes('float screenDither()') ? '' : screenDither;
          shader.fragmentShader = `uniform bool coverOn; uniform float coverRadius2; uniform vec3 coverNow, coverEye[${samples}], coverAim[${samples}]; varying vec3 coverWorld;\n${dither}\n`
            + shader.fragmentShader.replace('#include <alphatest_fragment>', discard);
        });
      }
    });
  }
  return {
    add,
    frame(camera, target, time) {
      enabled.value = Boolean(camera);
      if (!camera) { last = -Infinity; return; }
      now.value.copy(camera.position);
      const reach = camera.position.distanceTo(target);
      radius.value = (reach + 21) ** 2;
      if (time - last < interval) return;
      // Keep each recent sightline for 0.2 seconds while the new sightline comes into view.
      far.subVectors(target, camera.position).multiplyScalar(1 + 9 / Math.max(1, reach)).add(camera.position);
      if (time - last >= interval * samples) {
        for (let i = 0; i < samples; i++) { eye.value[i].copy(camera.position); aim.value[i].copy(far); }
      } else {
        const steps = Math.floor((time - last) / interval);
        for (let i = 0; i < steps; i++) {
          at = (at + 1) % samples;
          eye.value[at].copy(camera.position);
          aim.value[at].copy(far);
        }
      }
      last = last === -Infinity || time - last >= interval * samples ? time : last + Math.floor((time - last) / interval) * interval;
    },
  };
}
