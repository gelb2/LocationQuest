// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 가장자리 다듬기(world-real/film.js 의 `smoothEdges`)는 화소마다 네 귀와 가운데를 읽어 번질 방향을 정하고, 그 방향으로 네 번을 더 읽는다. 가운데는 앞에서 이미 읽은 화소를 다시 읽는다.
// 켜면 가운데는 읽어 둔 값을 쓰고, 번질 거리가 1/8 화소보다 짧은 평평한 화소에서는 뒤의 네 번을 읽지 않고 가운데 색을 그대로 쓴다. 화소마다 아홉 번이 평평한 곳은 네 번, 나머지는 여덟 번이 된다.
// 거리가 0이면 뒤의 네 번이 모두 가운데를 읽어 색이 같다. 1/8 화소 안에서는 옆 화소와의 차이의 8.2%까지 다르다. 둘레 아홉 화소의 차이가 1/32 안이면 색 한 단계(1/255)보다 작다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:edges-flat');

export const flatStep = .125, flatRange = 1 / 32;
const swaps = [
  // 갈라진 길 안에서도 읽을 수 있게 단계를 정해 읽는다. 이 그림에는 단계가 하나뿐이라 값은 같다.
  ['vec3 color = texture2D(picture, uv).rgb;\n    return color / (1. + max(color.r, max(color.g, color.b)));\n  }', 'vec3 color = textureLod(picture, uv, 0.).rgb;\n    return color / (1. + max(color.r, max(color.g, color.b)));\n  }'],
  ['vec3 smoothEdges(vec2 uv, vec2 texel) {', 'vec3 smoothEdges(vec2 uv, vec2 texel, vec3 mid) {\n    mid /= 1. + max(mid.r, max(mid.g, mid.b));'],
  ['m = dot(tame(uv), eyes);', 'm = dot(mid, eyes);'],
  ['-6., 6.) * texel;\n', `-6., 6.) * texel;
    if (all(lessThan(abs(way), texel * ${flatStep})) && max(m, max(max(nw, ne), max(sw, se))) - min(m, min(min(nw, ne), min(sw, se))) < ${flatRange}) return mid / max(.02, 1. - max(mid.r, max(mid.g, mid.b)));\n`],
  ['smoothEdges(at, 1. / vec2(textureSize(picture, 0)));', 'smoothEdges(at, 1. / vec2(textureSize(picture, 0)), color.rgb);'],
];
/** 다섯 곳을 모두 찾았을 때만 고친다. */
export const flatEdges = text => swaps.every(([from]) => text.split(from).length === 2) ? swaps.reduce((now, [from, to]) => now.replace(from, () => to), text) : text;

export function openEdgesFlat({ count, finish }) {
  // MSAA 로 그리는 맥에는 이 셈이 없어 세지 않는다.
  const cut = { text: flatEdges, drawn(own) { if (own.defines.EDGES) count(); } };
  return { has: () => true, ready() { finish.ready('edgesFlat', cut); }, start: () => finish.use('edgesFlat', cut) };
}
