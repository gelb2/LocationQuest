// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
import { ShaderMaterial } from 'three';
import { passOf } from '../parts/kinds.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:film-acts');
const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const plain = { vertexShader, depthTest: false, depthWrite: false };
/** 건너뛴 단계의 그림에 남길 값. 다음 단계가 읽어도 아무것도 더하거나 가리지 않는다. */
const empty = { bloom: [0, 0, 0, 0], wet: [0, 0, 0, 0], air: [0, 0, 1, 0] };

/** 화면 처리(world-real/film.js)의 단계를 그리지 않게 한다. `acts` 는 지금 멈춘 일, `count(이름)` 은 멈춘 수를 센다. */
export function openFilmActs(renderer, acts, count) {
  const blank = new ShaderMaterial({ ...plain, name: 'lq-cheat blank', toneMapped: false, uniforms: { value: { value: [0, 0, 0, 0] } }, fragmentShader: 'uniform vec4 value; void main() { gl_FragColor = value; }' });
  // 그린 그림을 색만 바꿔 화면에 옮긴다. film.js 의 `post(false)` 와 같은 식이다.
  const copy = new ShaderMaterial({ ...plain, name: 'lq-cheat copy', uniforms: { picture: { value: null } }, fragmentShader: 'varying vec2 at; uniform sampler2D picture; void main() { gl_FragColor = texture2D(picture, at);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const emptied = new Set();
  let smoothed;
  function instead(material, mesh, camera, draw) {
    const own = mesh.material;
    mesh.material = material;
    try { draw(mesh, camera); } finally { mesh.material = own; }
  }
  /** 가장자리 다듬기는 셰이더에 넣은 값이라 두 벌을 엮어 두고 번갈아 쓴다. */
  function edges(material) {
    if (acts.has('edges')) {
      if (material?.defines?.EDGES) { smoothed = material; delete material.defines.EDGES; material.needsUpdate = true; }
      if (smoothed) count('edges');
    } else if (smoothed) { smoothed.defines.EDGES = 1; smoothed.needsUpdate = true; smoothed = undefined; }
  }
  return {
    passOf,
    /** 이 단계를 대신 처리했으면 참. */
    handle(pass, mesh, camera, draw) {
      if (pass === 'finish') edges(mesh.material);
      if (!acts.has(pass)) return false;
      count(pass);
      if (pass === 'finish') { copy.uniforms.picture = mesh.material.uniforms.picture; instead(copy, mesh, camera, draw); return true; }
      const target = renderer.getRenderTarget();
      // 끈 뒤 처음 한 번만 비운다. 그 뒤로는 그림이 그대로 남는다.
      if (empty[pass] && !emptied.has(target)) { emptied.add(target); blank.uniforms.value.value = empty[pass]; instead(blank, mesh, camera, draw); }
      return true;
    },
    /** 멈춘 일이 바뀌었다. 다시 켜면 그 단계가 그림을 새로 적으므로 다음에 끌 때 또 비운다. */
    changed() { emptied.clear(); },
    close() { acts.clear(); edges(); blank.dispose(); copy.dispose(); },
  };
}
