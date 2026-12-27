// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 정밀도 시험의 셰이더. 한 글에서 기본 정밀도만 바꾼 짝을 만든다. 유니폼은 모두 화소 셰이더에만 있어 꼭짓점 셰이더와 어긋날 것이 없다.
export const levels = ['highp', 'mediump', 'lowp'];
export const vertex = `#version 300 es
out vec2 at; out float carried;
void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; carried = 2049.5; gl_Position = vec4(at * 2. - 1., 0., 1.); }`;
const fragment = (level, body, { int = 'highp' } = {}) => `#version 300 es
precision ${level} float; precision ${int} int; precision ${level} sampler2D;
in vec2 at; out vec4 color;
${body}`;

/** 번역된 글을 볼 셰이더. 실수 산술, 함수의 인자와 답, 그림 읽기, 정수, 그리고 정밀도로 갈린다고 알려진 tanh. */
export const looked = [
  { name: '실수 산술과 함수', text: level => fragment(level, 'uniform vec4 tint; uniform float amount;\nvec3 mixed(vec3 rgb, float share) { float grey = dot(rgb, vec3(.3, .6, .1)); return rgb * share + grey; }\nvoid main() { vec3 rgb = tint.rgb * at.x; color = vec4(mixed(rgb, amount), tint.a); }') },
  { name: '그림 읽기', text: level => fragment(level, 'uniform sampler2D map;\nvoid main() { vec4 texel = texture(map, at); color = texel * texel.a; }') },
  { name: '정수', text: level => fragment(level, 'uniform int count;\nvoid main() { int sum = count * 3 + int(at.x * 4.); color = vec4(float(sum) * .01); }', { int: level }) },
  { name: 'tanh', text: level => fragment(level, 'uniform float amount;\nvoid main() { color = vec4(tanh(amount * at.x)); }') },
];

/** 답이 비트 수로 갈리는 셈. 16비트 실수는 2048 위에서 2씩 뛰고 65504를 넘지 못한다. 답은 0~255로 읽는다. */
export const sums = [
  { name: '유니폼 2049.5의 소수부', wide: 128, narrow: 0, text: level => fragment(level, 'uniform float big;\nvoid main() { float v = big; color = vec4(fract(v), 0., 0., 1.); }') },
  { name: '보간한 2049.5의 소수부', wide: 128, narrow: 0, text: level => fragment(level, 'in float carried;\nvoid main() { float v = carried; color = vec4(fract(v), 0., 0., 1.); }') },
  { name: '그림에서 읽은 2049.5의 소수부', wide: 128, narrow: 0, text: level => fragment(level, 'uniform sampler2D map;\nvoid main() { float v = texture(map, vec2(.5)).r; color = vec4(fract(v), 0., 0., 1.); }') },
  { name: '300 곱하기 300', wide: 255, narrow: 0, text: level => fragment(level, 'uniform float side;\nvoid main() { float v = side * side; color = vec4(v > 89999. && v < 90001. ? 1. : 0., 0., 0., 1.); }') },
];

const wide = Array.from({ length: 16 }, (_, i) => 'r' + i);
/** 속도를 재는 산술. 값은 늘 0과 1 사이라 정밀도가 낮아도 셈의 양이 같다. */
export const works = [
  { name: '산술 되풀이', text: level => fragment(level, `uniform float seed; uniform highp int rounds;
void main() {
  vec4 v = vec4(at * .4, seed, .37), w = v.wzyx;
  for (highp int i = 0; i < rounds; i++) { v = fract(v * 1.37 + w.yzwx * .61 + .13); w = w * .7 + v.zwxy * w.yxwz * .25 + .03; v = v * w + v.yzwx * .2; }
  color = fract(v + w);
}`) },
  { name: '값 64개를 붙든 되풀이', text: level => fragment(level, `uniform float seed; uniform highp int rounds;
void main() {
  vec4 ${wide.map((name, i) => `${name} = vec4(at * ${(.3 + i * .02).toFixed(2)}, seed, ${(.1 + i * .05).toFixed(2)})`).join(', ')};
  for (highp int i = 0; i < rounds; i++) {
    ${wide.map((name, i) => `${name} = ${name} * .7 + ${wide[(i + 5) % 16]}.yzwx * ${wide[(i + 11) % 16]} * .25 + .02;`).join('\n    ')}
  }
  color = fract(${wide.join(' + ')});
}`) },
];
