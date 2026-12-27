// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 웹뷰가 우리 셰이더를 기기의 말(아이폰은 Metal)로 옮긴 글에서 half 와 float 의 수를 센다. mediump 가 정말 반쪽 정밀도로 가는지 보는 데 쓴다. 잰 뒤에 한 번만 부른다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:words');

const many = (text, word) => text.match(word)?.length ?? 0;
/** 셰이더 이름마다 조각 셰이더 하나씩. 옮긴 글을 주지 않는 웹뷰면 까닭을 적는다. */
export function shaderWords(gl, programs) {
  const tool = gl.getExtension('WEBGL_debug_shaders'), out = {};
  if (!tool) return { none: '웹뷰가 옮긴 글을 주지 않는다' };
  for (const { name, program } of programs) {
    if (!name || out[name]) continue;
    const shader = gl.getAttachedShaders(program)?.find(each => gl.getShaderParameter(each, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER), plain = shader && gl.getShaderSource(shader), made = shader && tool.getTranslatedShaderSource(shader);
    if (made) out[name] = { half: many(made, /\bhalf\d?(?:x\d)?\b/g), float: many(made, /\bfloat\d?(?:x\d)?\b/g), mediump: many(plain, /\bmediump\b/g), letters: made.length, metal: /metal_stdlib|\[\[/.test(made) };
  }
  return out;
}
