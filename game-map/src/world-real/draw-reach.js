// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { giveFrame, orShared } from './frame-values.js';

const { far, hazeFrom, longest } = drawRules().reach;

/** Metres from where the camera looks to the end of what is drawn. The haze starts to thicken at `hazeFrom` of it.
 * `?reach=` overrides it for measuring. */
export const drawReach = Number(new URLSearchParams(globalThis.location?.search).get('reach')) || far;
export { hazeFrom };

/** The end of what is drawn around a point: as far as the scene's data reaches on every side, at least `drawReach` and at most 1,600 m.
 * Over the middle of a large region the whole region shows; near its edge the end comes in to `drawReach`. */
export function reachAround([west, north, east, south], { x, z }) {
  return Math.min(longest, Math.max(drawReach, Math.min(x - west, east - x, z - north, south - z)));
}

const cut = `
  #include <project_vertex>
  {
    vec4 reachAt = vec4(transformed, 1.);
    #ifdef USE_BATCHING
      reachAt = batchingMatrix * reachAt;
    #endif
    #ifdef USE_INSTANCING
      reachAt = instanceMatrix * reachAt;
    #endif
    // A corner past the end of what is drawn goes behind the far plane. A face with one such corner is lost almost whole,
    // so faces that can reach across the end are built short (world-real/bridges.js longestFace).
    if (distance((modelMatrix * reachAt).xz, drawAim.xz) > drawEnd) gl_Position.z = 2. * gl_Position.w;
  }`;

/** Nothing of the world is drawn past `drawReach` from where the camera looks. The fog has hidden it there already. */
export function limitReach(root) {
  // A tile's materials go with the tile. A strong set kept every one, and through their shader closures the tile's meshes and arrays.
  const uniforms = { drawAim: { value: new THREE.Vector3() }, drawEnd: { value: drawReach } }, seen = new WeakSet();
  giveFrame(uniforms);
  const add = part => part.traverse(object => {
    for (const material of [object.material].flat()) {
      if (!material || seen.has(material)) continue;
      seen.add(material);
      // A shader of its own that asks for the end of what is drawn shares it; other shaders are drawn whole.
      if (material.isShaderMaterial) {
        if (material.uniforms.drawEnd) Object.assign(material.uniforms, uniforms);
        continue;
      }
      const own = material.onBeforeCompile, key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        own.call(material, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', orShared('uniform vec3 drawAim;\nuniform float drawEnd;')).replace('#include <project_vertex>', cut);
      };
      // 더하는 글은 꼭짓점의 자리만 읽는다. 앞의 함수도 그런 깊이 재질만 셰이더를 함께 쓴다(tools/three-depth-programs.mjs).
      if (material.isMeshDepthMaterial && (own === THREE.MeshDepthMaterial.prototype.onBeforeCompile || own.plainDepth === true)) material.onBeforeCompile.plainDepth = true;
      material.customProgramCacheKey = () => key + '|reach';
    }
  });
  add(root);
  // Use the very same circle as the vertex shader. A wide wall can cross the
  // edge even when the centre of its building is already outside the picture.
  function intersects(bounds) {
    const { x, z } = uniforms.drawAim.value;
    const dx = Math.max(0, bounds[0] - x, x - bounds[2]);
    const dz = Math.max(0, bounds[1] - z, z - bounds[3]);
    return dx * dx + dz * dz <= uniforms.drawEnd.value ** 2;
  }
  /** `list` 의 `at` 부터 가운데 x, z 와 반지름이 적힌 것을 잘리지 않고 통째로 그리는지. 소수를 인자로 넘기면 객체가 생길 수 있어 자리만 받는다. */
  function holds(list, at) {
    const { x, z } = uniforms.drawAim.value, end = uniforms.drawEnd.value - list[at + 2];
    return end > 0 && (list[at] - x) ** 2 + (list[at + 1] - z) ** 2 < end * end;
  }
  return { aim(target, reach) { uniforms.drawAim.value.copy(target); uniforms.drawEnd.value = reach; }, add, intersects, holds };
}
