// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 웹뷰가 우리 셰이더를 기기의 말(아이폰은 Metal)로 옮긴 글에서 half 와 float 의 수를 센다. mediump 가 정말 반쪽 정밀도로 가는지 보는 데 쓴다. 잰 뒤에 한 번만 부른다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:words');

const many = (text, word) => text.match(word)?.length ?? 0;
const counted = (made, plain) => ({ half: many(made, /\bhalf\d?(?:x\d)?\b/g), float: many(made, /\bfloat\d?(?:x\d)?\b/g), mediump: many(plain, /\bmediump\b/g), letters: made.length, metal: /metal_stdlib|\[\[/.test(made) });
/** 모든 값을 mediump 로 적은 짧은 셰이더. 게임의 셰이더에 mediump 가 없어도 웹뷰가 half 를 쓰는지 가려 준다. */
const trial = `#version 300 es
precision mediump float;
in vec4 tint; uniform vec3 sun; out vec4 color;
void main() { vec3 lit = tint.rgb * sun; float dim = dot(lit, vec3(.3)); color = vec4(lit * dim, tint.a); }`;
/** 셰이더 이름마다 조각 셰이더 하나씩. 옮긴 글을 주지 않는 웹뷰면 까닭을 적는다. */
export function shaderWords(gl, programs) {
  const tool = gl.getExtension('WEBGL_debug_shaders'), out = {};
  if (!tool) return { none: '웹뷰가 옮긴 글을 주지 않는다' };
  for (const { name, program } of programs) {
    if (!name || out[name]) continue;
    const shader = gl.getAttachedShaders(program)?.find(each => gl.getShaderParameter(each, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER), plain = shader && gl.getShaderSource(shader), made = shader && tool.getTranslatedShaderSource(shader);
    if (made) out[name] = counted(made, plain);
  }
  const shader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(shader, trial); gl.compileShader(shader);
  const made = tool.getTranslatedShaderSource(shader) ?? '';
  gl.deleteShader(shader);
  out['mediump 시험'] = { ...counted(made, trial), text: made.slice(-900) };
  return out;
}
