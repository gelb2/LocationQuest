// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 기본 셰이더는 가운데의 색을 재사용하고 네 귀와 번지는 쪽의 네 화소를 읽는다.
// 켜면 번질 거리가 1/8 화소보다 짧고 둘레 색의 차이가 작을 때 뒤의 네 번을 건너뛴다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:edges-flat');

export const flatStep = .125, flatRange = 1 / 32;
const swaps = [
  // 갈라진 길 안에서도 읽을 수 있게 단계를 정해 읽는다. 이 그림에는 단계가 하나뿐이라 값은 같다.
  ['vec3 color = texture2D(picture, uv).rgb;\n    return color / (1. + max(color.r, max(color.g, color.b)));\n  }', 'vec3 color = textureLod(picture, uv, 0.).rgb;\n    return color / (1. + max(color.r, max(color.g, color.b)));\n  }'],
  ['-6., 6.) * texel;\n', `-6., 6.) * texel;
    if (all(lessThan(abs(way), texel * ${flatStep})) && max(m, max(max(nw, ne), max(sw, se))) - min(m, min(min(nw, ne), min(sw, se))) < ${flatRange}) return mid / max(.02, 1. - max(mid.r, max(mid.g, mid.b)));\n`],
];
const anchors = [
  'vec3 smoothEdges(vec2 uv, vec2 texel, vec3 mid) {',
  'mid = mid / (1. + max(mid.r, max(mid.g, mid.b)));',
  'color.rgb = smoothEdges(at, 1. / vec2(textureSize(picture, 0)), color.rgb);',
  ...swaps.map(([from]) => from),
];
/** 다섯 곳이 각각 한 번씩 나올 때만 고친다. */
export function flatEdges(text) {
  if (!anchors.every(anchor => text.split(anchor).length === 2)) return text;
  return swaps.reduce((now, [from, to]) => now.replace(from, () => to), text);
}

export function openEdgesFlat({ count, finish }) {
  // MSAA 로 그리는 맥에는 이 셈이 없어 세지 않는다.
  const cut = { text: flatEdges, drawn(own) { if (own.defines.EDGES) count(); } };
  return { has: () => true, ready() { finish.ready('edgesFlat', cut); }, start: () => finish.use('edgesFlat', cut) };
}
