// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 셰이더 글에서 정한 부분만 뺀 쌍둥이 재질. 원본은 읽기만 한다. 재는 도구이고 그림을 바꾸는 것도 있어 게임에는 쓰지 않는다.
import { Material, ShaderMaterial } from 'three';
import { mirrorOf, readMirror } from '../../world-real/material-mirror.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:twins');
/** 게임이 더한 버리는 명령. three.js 의 것은 `#include` 안에 있고, 그림의 빈 곳을 오려 내는 줄(world-real/cut-away.js)은 오려 내는 재질에서만 켜져 남긴다. */
export const everyDiscard = /\bif \((?! cutAway \))[^;{}]*\) discard;/g;
const shared = new Set(['uuid', '_listeners', 'uniforms', 'fragmentShader']), changing = ['version', 'defines', 'visible', 'side', 'transparent', 'toneMapped', 'depthTest', 'depthWrite', 'colorWrite', 'blending', 'blendSrc', 'blendDst', 'blendEquation', 'blendAlpha'];

/** `cut(글)` 이 셰이더 글을 고친다. 고칠 부분이 없으면 원본의 글을 그대로 쓰고 `lost()` 를 부른다. `read()` 는 원본의 지금 값을 다시 읽는다. */
export function twinOf(own, name, cut, lost, more) {
  const edited = text => { const next = cut(text); if (next === text) lost(); return next; };
  if (own.isShaderMaterial) {
    const twin = new ShaderMaterial();
    for (const key of Object.keys(own)) if (!shared.has(key)) twin[key] = own[key];
    // 유니폼의 칸을 원본과 함께 쓰므로 게임이 적은 값이 그대로 보인다.
    Object.assign(twin, { name: 'lq-cheat ' + name, uniforms: more ? { ...own.uniforms, ...more } : own.uniforms, fragmentShader: edited(own.fragmentShader) });
    return { twin, read() { for (const key of changing) twin[key] = own[key]; } };
  }
  const { id, uuid } = new Material(), twin = mirrorOf(own, { id, uuid,
    onBeforeCompile(shader, renderer) { own.onBeforeCompile(shader, renderer); shader.fragmentShader = edited(shader.fragmentShader); },
    customProgramCacheKey: () => own.customProgramCacheKey() + '|lq-cheat ' + name });
  return twin && { twin, read() { readMirror(twin, own); } };
}
