// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임은 빛 번짐의 1/4 그림을 그릴 때마다 `generateMipmap` 으로 1×1까지 모든 단계를 만들고, 마지막 셰이더는 앞의 네 단계만 읽는다(world-real/film.js).
// 켜면 만드는 일을 멈추고 셋만 직접 절반씩 줄여 그린다. 마지막 셰이더가 읽는 횟수(16번)와 자리는 그대로다.
// 한 변이 짝수인 단계는 네 칸의 평균이라 드라이버가 만든 것과 같다. 홀수인 단계는 드라이버마다 줄이는 식이 달라 색의 끝자리가 다르다.
import { ShaderMaterial, WebGLRenderTarget } from 'three';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:glow-mips');
const reads = /for \(int level = 0; level < 4; level\+\+\) \{\s*vec2 soft = \.6 \/ vec2\(textureSize\(glow, level\)\);\s*for \(int i = 0; i < 4; i\+\+\) spread \+= textureLod\(glow, (.+), float\(level\)\)\.rgb;\s*\}/;
const steps = [1, 2, 3], named = step => step ? 'glowHalf' + step : 'glow';
/** 한 단계씩 제 그림에서 읽게 한 마지막 셰이더의 글. */
export const apartLevels = text => text.replace(reads, (_, at) => [0, ...steps].map(step => `{
      vec2 soft = .6 / vec2(textureSize(${named(step)}, 0));
      for (int i = 0; i < 4; i++) spread += textureLod(${named(step)}, ${at}, 0.).rgb;
    }`).join('\n    ')).replace(/uniform sampler2D ([^;]*\bglow\b[^;]*);/, (line, names) => reads.test(text) ? `uniform sampler2D ${[names, ...steps.map(named)].join(', ')};` : line);
/** 가로세로 두 칸의 가운데를 한 번 읽으면 네 칸의 평균이다. 첫 그림에는 만들지 않은 단계가 남아 있으므로 단계를 0으로 정해 읽는다. */
export const halveShader = 'varying vec2 at; uniform sampler2D source; void main() { gl_FragColor = textureLod(source, at, 0.); }';

export function openGlowMips({ renderer, count, finish }) {
  const more = Object.fromEntries(steps.map(step => [named(step), { value: null }])), touched = new Set();
  const halve = new ShaderMaterial({ name: 'lq-cheat halve', vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: halveShader, uniforms: { source: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
  let halves, able;
  const cut = {
    text: apartLevels, more, drawn: () => { if (able) count(); },
    /** 줄인 그림을 그리기 직전. 드라이버에 맡기던 일만 멈춘다. */
    before() {
      const { texture } = renderer.getRenderTarget();
      able = texture.generateMipmaps;
      if (able && texture.mipmapsAutoUpdate) { texture.mipmapsAutoUpdate = false; touched.add(texture); }
    },
    after(draw) {
      if (!able) return;
      const target = renderer.getRenderTarget(), { width, height, texture } = target;
      halves ??= steps.map(() => new WebGLRenderTarget(1, 1, { type: texture.type, depthBuffer: false }));
      let source = texture;
      try {
        for (const step of steps) {
          const half = halves[step - 1];
          half.setSize(Math.max(1, width >> step), Math.max(1, height >> step));
          halve.uniforms.source.value = source;
          renderer.setRenderTarget(half);
          draw(halve);
          source = more[named(step)].value = half.texture;
        }
      } finally { renderer.setRenderTarget(target); }
    },
  };
  return {
    // 게임이 단계를 직접 그리게 바뀐 판에서는 한 번 켜 본 뒤에 없다고 답한다.
    has: () => able !== false,
    ready() { finish.ready('glowMips', cut); },
    start() {
      const back = finish.use('glowMips', cut);
      return () => { back(); for (const texture of touched) texture.mipmapsAutoUpdate = true; touched.clear(); };
    },
    close() { halve.dispose(); for (const half of halves ?? []) half.dispose(); halves = undefined; },
  };
}
