// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 마지막 셰이더(world-real/film.js)가 화소마다 번짐을 열여섯 번 읽는 몫을 잰다. 읽기를 빼는 것과, 가로세로 1/4 그림에서 네 단계를 먼저 합쳐 한 번만 읽는 것이다.
// 번짐을 만드는 패스는 둘 다 그대로 돈다. 스위치 2.bloom 은 거꾸로 그 패스만 멈추고 열여섯 번 읽기는 남긴다.
import { NormalBlending, ShaderMaterial, WebGLRenderTarget } from 'three';
import { passOf } from '../parts/kinds.js';
import { twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:glow-acts');
const reads = /vec3 spread = vec3\(0\.\);[\s\S]*?scene \+= spread \* glowAmount \* \.25;/;
export const glowCuts = {
  glowGone: text => text.replace(reads, ''),
  glowJoined: text => text.replace(reads, 'scene += texture2D(glow, at).rgb * glowAmount;'),
};
// 커밋 df8272431 의 합치기와 같은 식이다. 그 커밋은 9aba076c0 이 되돌렸다.
export const joinShader = `
  varying vec2 at;
  uniform sampler2D levels;
  void main() {
    vec3 spread = vec3(0.);
    for (int level = 0; level < 4; level++) {
      vec2 soft = .6 / vec2(textureSize(levels, level));
      for (int i = 0; i < 4; i++) spread += textureLod(levels, at + (vec2(i & 1, i >> 1) * 2. - 1.) * soft, float(level)).rgb;
    }
    gl_FragColor = vec4(spread * .25, 1.);
  }`;

export function openGlowActs(renderer, acts, count) {
  const { render } = renderer, waiting = new Set(), made = new Map(), lost = new Set();
  const join = new ShaderMaterial({ name: 'lq-cheat join', vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: joinShader, uniforms: { levels: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
  let joined;
  function draw(material, mesh, camera) {
    const own = mesh.material;
    mesh.material = material;
    try { render.call(renderer, mesh, camera); } finally { mesh.material = own; }
  }
  /** 방금 줄여 둔 번짐의 네 단계를 같은 크기의 그림 하나로 합친다. */
  function joinLevels(mesh, camera) {
    const target = renderer.getRenderTarget();
    joined ??= new WebGLRenderTarget(target.width, target.height, { type: target.texture.type, depthBuffer: false });
    joined.setSize(target.width, target.height);
    join.uniforms.levels.value = target.texture;
    renderer.setRenderTarget(joined);
    try { draw(join, mesh, camera); } finally { renderer.setRenderTarget(target); }
  }
  function twinFor(name, material) {
    if (name === 'glowJoined' && !joined) return;
    let known = made.get(name);
    if (known?.own !== material) {
      known?.twin.dispose();
      made.set(name, known = { own: material, ...twinOf(material, name, glowCuts[name], () => lost.add(name), name === 'glowJoined' ? { glow: { value: joined.texture } } : undefined) });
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
    render.apply(renderer, given);
    if (pass === 'bloom' && (on === 'glowJoined' || waiting.has('glowJoined'))) joinLevels(mesh, camera);
  };
  return {
    ready(wanted) { for (const name of Object.keys(glowCuts)) if (wanted.has(name) && !made.has(name)) waiting.add(name); },
    changed() {},
    close() {
      renderer.render = render;
      waiting.clear();
      for (const { twin } of made.values()) twin.dispose();
      made.clear(); join.dispose(); joined?.dispose();
    },
  };
}
