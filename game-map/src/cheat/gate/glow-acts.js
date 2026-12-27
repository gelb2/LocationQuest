// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 마지막 셰이더(world-real/film.js)가 화소마다 번짐을 열여섯 번 읽는 몫을 잰다. `glowGone` 은 읽기만 뺀다. 번짐을 만드는 일은 그대로 돈다.
// `glowJoined` 는 밉맵을 만들지 않는다. 1/4 그림을 반씩 세 번 줄여 그리고, 거꾸로 세 번 키우며 앞 단계에 더해 1/4 그림에 네 단계를 모은다. 마지막 셰이더는 그 그림을 네 번 읽는다.
// 게임에 넣으려고 만들어 둔 고침(가지 perf/bloom-join-1228)과 셰이더 글, 그림의 크기, 패스의 차례가 같다. 커밋 df8272431 이 넣고 9aba076c0 이 되돌린 합치기는 밉맵을 그대로 만들고 네 단계를 한 번에 합쳤다.
// 스위치 2.bloom 은 거꾸로 번짐을 만드는 패스만 멈추고 열여섯 번 읽기는 남긴다.
import { CustomBlending, NormalBlending, OneFactor, ShaderMaterial, WebGLRenderTarget } from 'three';
import { passOf } from '../parts/kinds.js';
import { twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:glow-acts');
const reads = /vec3 spread = vec3\(0\.\);[\s\S]*?scene \+= spread \* glowAmount \* \.25;/;
export const glowCuts = {
  glowGone: text => text.replace(reads, ''),
  glowJoined: text => text.replace(reads, `vec3 spread = vec3(0.);
    vec2 soft = .6 / vec2(textureSize(glow, 0));
    for (int i = 0; i < 4; i++) spread += textureLod(glow, at + (vec2(i & 1, i >> 1) * 2. - 1.) * soft, 0.).rgb;
    scene += spread * glowAmount * .25;`),
};
/** 둘레를 네 번 읽은 평균. 반으로 줄일 때도 두 배로 키울 때도 쓴다. */
export const meanShader = `
  varying vec2 at;
  uniform sampler2D source;
  void main() {
    vec3 sum = vec3(0.);
    vec2 texel = .5 / vec2(textureSize(source, 0));
    for (int i = 0; i < 4; i++) sum += textureLod(source, at + (vec2(i & 1, i >> 1) * 2. - 1.) * texel, 0.).rgb;
    gl_FragColor = vec4(sum * .25, 1.);
  }`;

export function openGlowActs(renderer, acts, count) {
  const { render } = renderer, waiting = new Set(), made = new Map(), lost = new Set();
  const mean = (name, more) => new ShaderMaterial({ name: 'lq-cheat ' + name, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: meanShader, uniforms: { source: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const halve = mean('halve'), rise = mean('rise', { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor });
  let halves;
  function draw(material, mesh, camera) {
    const own = mesh.material;
    mesh.material = material;
    try { render.call(renderer, mesh, camera); } finally { mesh.material = own; }
  }
  /** 게임이 1/4 그림을 그린 바로 뒤에 네 단계를 그 그림에 모은다. `whole` 이 거짓이면 셰이더와 그림만 준비하고 게임의 그림에는 더하지 않는다. */
  function gather(target, mesh, camera, whole) {
    const { autoClear } = renderer, { width, height, texture } = target;
    halves ??= [1, 2, 3].map(() => new WebGLRenderTarget(1, 1, { type: texture.type, depthBuffer: false }));
    halves.forEach((half, i) => half.setSize(width >> i + 1, height >> i + 1));
    const steps = [target, ...halves], carry = (material, from, to) => { material.uniforms.source.value = from.texture; renderer.setRenderTarget(to); draw(material, mesh, camera); };
    try {
      for (let i = 1; i < steps.length; i++) carry(halve, steps[i - 1], steps[i]);
      renderer.autoClear = false;
      for (let i = steps.length - 1; i > (whole ? 0 : 1); i--) carry(rise, steps[i], steps[i - 1]);
    } finally { renderer.autoClear = autoClear; renderer.setRenderTarget(target); }
  }
  function twinFor(name, material) {
    if (name === 'glowJoined' && !halves) return;
    let known = made.get(name);
    if (known?.own !== material) {
      known?.twin.dispose();
      made.set(name, known = { own: material, ...twinOf(material, name, glowCuts[name], () => lost.add(name)) });
    }
    known.read();
    return lost.has(name) ? undefined : known.twin;
  }
  renderer.render = (...given) => {
    const [mesh, camera] = given, on = Object.keys(glowCuts).find(name => acts.has(name)), pass = mesh.isMesh && (on || waiting.size) ? passOf(mesh.material) : undefined;
    if (pass === 'finish') {
      // 켜기 전에 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질이 같은 화면을 덮는다. 두 모습을 섞는 장은 건너뛴다.
      if (mesh.material.blending === NormalBlending) for (const name of [...waiting]) { const twin = twinFor(name, mesh.material); if (twin) draw(twin, mesh, camera); if (twin || lost.has(name)) waiting.delete(name); }
      const twin = on && twinFor(on, mesh.material);
      if (twin) { count(on); draw(twin, mesh, camera); return; }
    }
    if (pass !== 'bloom' || on !== 'glowJoined' && !waiting.has('glowJoined')) return render.apply(renderer, given);
    const target = renderer.getRenderTarget(), { texture } = target, joined = on === 'glowJoined', { mipmapsAutoUpdate } = texture;
    if (joined) texture.mipmapsAutoUpdate = false;
    try { render.apply(renderer, given); gather(target, mesh, camera, joined); } finally { texture.mipmapsAutoUpdate = mipmapsAutoUpdate; }
  };
  return {
    ready(wanted) { for (const name of Object.keys(glowCuts)) if (wanted.has(name) && !made.has(name)) waiting.add(name); },
    changed() {},
    close() {
      renderer.render = render;
      waiting.clear();
      for (const { twin } of made.values()) twin.dispose();
      made.clear(); halve.dispose(); rise.dispose();
      for (const half of halves ?? []) half.dispose();
    },
  };
}
