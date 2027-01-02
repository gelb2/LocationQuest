// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 멀어진 벽과 지붕의 화소 셰이더. 임포스터(2)는 구워 둔 그림 한 장과 햇빛 그림자만 읽고, LOD(1)는 창 그림과 마감 그림을 더 읽어 가까운 벽과 이어 준다.
// 벽 하나에 하나뿐인 값(벽 색, 틀 색, 1층 돌 색, 번호)과 하늘빛은 꼭짓점에서 계산한다. 창마다 다른 커튼과 저녁 불빛은 가까운 벽과 같은 번호로 정한다.
import { facadeGrid } from '../mapped/facade-grid.js';
import windows from './factory/windows.json' with { type: 'json' };
import wallLook from './factory/wall-look.json' with { type: 'json' };
import { openingOf } from './factory/window-geometry.js';
import { groundPresets } from './factory/exterior.js';
import { finishShade, shadeScale } from './wall-cards.js';
import { stageEdges } from './stage-paint.js';

/** 때 그림(factory/texture-synth.js 의 synthesizeGrime)의 평균. `broad` 는 넓은 얼룩의 몫, `streak` 은 빗물 자국, `fine` 은 잔 얼룩, `dust` 는 먼지다. wall-far.test.js 가 그림과 대조한다. */
export const grimeMean = { broad: .288, streak: .632, fine: .499, dust: .626 };
/** 가게 유리 안의 방이 벽 색의 몇 배로 보이는지의 평균. */
const roomMean = .5;
const { size, columns, rows } = facadeGrid, f = (value, digits = 3) => { const text = value.toFixed(digits); return text.includes('.') ? text : text + '.'; };
const list = (type, values) => `${type}[${values.length}](${values.join(', ')})`, linear = hex => `vec3(${[1, 3, 5].map(at => f((parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2, 4)).join(', ')})`;
const number = id => windows.findIndex(kind => kind.id === id), metres = `vec2(${f(facadeGrid.width, 1)}, ${f(facadeGrid.height, 1)})`;
const noise = 'float paneNoise(vec2 cell) { return fract(sin(dot(cell, vec2(41.3, 289.1))) * 24634.63); }';

/** 한 칸이 화면 세 화소보다 작아지면 창마다의 불빛을 평균으로 푼다. 먼 상자(far-box-paint.js)와 같은 처리다. `cells` 는 화소 하나가 지나는 칸 수이고, .329 와 .273 은 먼 벽의 식을 2,000,000칸에서 더한 평균이다. */
export const nightShare = `
  float merged(vec2 cells) { return smoothstep(.3, .8, max(cells.x, cells.y)); }
  float roomLit(float tenant, float blur) { return mix(step(.52, fract(tenant * 7.3)) * (.35 + .75 * fract(tenant * 29.)), .329, blur); }
  float sheetLit(float lampAt, float tint, float blur) { return mix(step(.60, lampAt) * tint, .273, blur); }`;

/** 하늘빛과 유리에 비치는 하늘을 꼭짓점에서 읽는다. 벽은 평평해 한 면의 하늘빛이 어디서나 같다. */
const skyVertex = (lod, glass, polish) => `
  vSky = vec4(0.); ${glass ? 'vMirror = vec3(0.);' : ''}
  #ifdef USE_ENVMAP
  {
    vec3 facing = normalize(transformedNormal), seen = normalize(mvPosition.xyz);
    vec3 around = envMapRotation * (vec4(facing, 0.) * viewMatrix).xyz;
    vSky.rgb = textureLod(envMap, around, ${f(lod, 1)}).rgb * envMapIntensity;
    ${glass ? `float rough = ${polish}, blur = rough * rough;
    vec3 back = envMapRotation * (vec4(mix(reflect(seen, facing), facing, blur * blur), 0.) * viewMatrix).xyz;
    vMirror = textureLod(envMap, back, ${f(lod, 1)} * rough * (2. - rough)).rgb * envMapIntensity;` : ''}
  }
  #endif
`;
const vertexHead = `varying vec4 vSky; varying vec3 vMirror;
  #ifdef USE_ENVMAP
    uniform samplerCube envMap; uniform mat3 envMapRotation; uniform float envMapIntensity;
  #endif
`;

/** 멀어진 단계의 화소 셰이더. `bump` 는 읽지 않는 법선 그림의 요철이 줄이던 햇빛의 평균이다. `declared` 는 선언, `paint` 는 색(diffuseColor)과 `skyShare`, `metalShare`, `glassShare`, `glassTint`, `sparkle` 을 정하는 글이다. */
const fragment = (declared, paint, glass, bump) => `
#define FRAME_SURFACE
#undef STANDARD
#undef USE_NORMALMAP
#undef USE_NORMALMAP_TANGENTSPACE
#undef USE_ROUGHNESSMAP
#undef USE_EMISSIVEMAP
#undef USE_BUMPMAP
uniform vec3 diffuse, emissive;
uniform float opacity;
varying vec3 vViewPosition;
varying vec4 vSky;
varying vec3 vMirror;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphatest_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <shadowmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
struct FarPaint { vec3 diffuseColor; };
void directFar(const in IncidentLight light, const in vec3 at, const in vec3 face, const in vec3 eye, const in vec3 coat, const in FarPaint paint, inout ReflectedLight reflected) {
  reflected.directDiffuse += ${f(bump, 2)} * saturate(dot(face, light.direction)) * light.color * BRDF_Lambert(paint.diffuseColor);
}
void indirectFar(const in vec3 light, const in vec3 at, const in vec3 face, const in vec3 eye, const in vec3 coat, const in FarPaint paint, inout ReflectedLight reflected) {
  reflected.indirectDiffuse += light * BRDF_Lambert(paint.diffuseColor);
}
#define RE_Direct directFar
#define RE_IndirectDiffuse indirectFar
uniform vec2 stageEdges;
${declared}
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  #include <clipping_planes_fragment>
  #include <logdepthbuf_fragment>
  #include <alphatest_fragment>
  #include <normal_fragment_begin>
  vec3 eyeAt = normalize(vViewPosition), totalEmissiveRadiance = vec3(0.);
  float facing = abs(dot(eyeAt, normal)), skyShare = 1., metalShare = 0., sheen = 1.;
  // LOD 의 처음에 1이고 임포스터로 바뀌는 자리에서 0이다. 창의 깊이와 커튼의 모양, 마감의 무늬가 이 값으로 사라진다.
  float deep = 1. - smoothstep(stageEdges.x, stageEdges.y, length(vViewPosition));
  ${paint}
  #include <normal_fragment_maps>
  ReflectedLight reflectedLight = ReflectedLight(vec3(0.), vec3(0.), vec3(0.), vec3(0.));
  FarPaint material = FarPaint(diffuseColor.rgb * (1. - metalShare));
  #include <lights_fragment_begin>
  #include <lights_fragment_end>
  // 거친 벽에 비치는 옅은 하늘은 벽 색에 더한 만큼으로 센다. 금속은 흐린 하늘을 제 색으로 비춘다.
  reflectedLight.indirectDiffuse += vSky.rgb * (material.diffuseColor * .96 + sheen * (.028 * (1. - metalShare) + diffuseColor.rgb * metalShare * .8));
  reflectedLight.indirectDiffuse *= skyShare;
  ${glass}
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
  #include <opaque_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  #include <premultiplied_alpha_fragment>
  #include <dithering_fragment>
}
`;

/** 창에 비치는 하늘과 해. 유리는 매끈해 비스듬히 볼수록 하늘이 밝게 비친다. */
export const glassLight = `
  if (glassShare > 0.) {
    float rise = pow(1. - min(1., facing), 5.);
    reflectedLight.indirectSpecular += vMirror * mix(1.9, 1.4, far) * (glassTint * (1. - rise) + rise) * glassShare;
    #if NUM_DIR_LIGHTS > 0
      // 마지막에 센 방향광이 해다. 그림자를 곱한 색이 남아 있다.
      vec3 pane = normalize(normal + sparkle), halfway = normalize(directLight.direction + eyeAt);
      float lit = saturate(dot(normal, directLight.direction)), sharp = saturate(dot(pane, halfway)), wide = 1. - sharp * sharp * (1. - 1e-4);
      reflectedLight.directSpecular += directLight.color * lit * glassTint * min(60., 1e-4 / (wide * wide * PI * 4. * max(.1, facing * lit))) * glassShare;
    #endif
  }
`;

/** 창 뒤에 걸린 것. `kind`, `fold`, `shade` 는 가까운 벽과 같은 번호에서 나온다. 커튼이 창을 덮는 몫의 평균과 색을 정하고, LOD 에서는 가까운 벽의 모양으로 옮겨 간다. */
/** LOD 만: 창이 벽에서 들어간 깊이. 가까운 벽의 식을 그대로 쓰고, 임포스터로 바뀌는 자리에서 평균(`reveal`)이 된다. */
const recessed = `
  {
    vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
    float turn = dFdx(vMapUv.x) * dFdy(vMapUv.y) - dFdy(vMapUv.x) * dFdx(vMapUv.y);
    vec3 along = (across * dFdy(vMapUv.y) - down * dFdx(vMapUv.y)) * sign(turn);
    vec2 slid = flatPane + vec2(-dot(eyeAt, along) / max(1e-6, length(along)), upward) / max(.16, facing) * depth / open;
    if (all(greaterThan(flatPane, vec2(0.))) && all(lessThan(flatPane, vec2(1.)))) {
      bool onGlass = all(greaterThan(slid, vec2(0.))) && all(lessThan(slid, vec2(1.)));
      covered = mix(covered, onGlass ? 0. : 1., deep);
      jamb = mix(jamb, vec3(.40, .38, .35) * (slid.y >= 1. ? 1.15 : slid.y <= 0. ? .45 : .75), deep);
      inPane = clamp(mix(flatPane, slid, deep), 0., 1.);
    }
  }
`;
const curtains = lod => `
  float kind = fract(tenant * 5.7), fold = fract(tenant * 17.), shade = fract(tenant * 41.), cover = 0., shaped = 0.;
  vec3 cloth = shade < .3 ? vec3(.80, .74, .60) : shade < .55 ? vec3(.84, .83, .78) : shade < .75 ? vec3(.66, .57, .45) : shade < .9 ? vec3(.50, .56, .62) : vec3(.74, .58, .55);
  float tone = kind < .3 ? (.78 + .44 * fract(tenant * 29.)) * mix(.8, 1.25, smoothstep(.35, 1., inPane.y)) : 1.;
  if (kind >= .88) { cover = shaped = .7; cloth = vec3(.72, .76, .76); }
  else if (kind >= .72) { cover = shaped = .45; cloth = mix(cloth, vec3(.92, .91, .87), .6); }
  else if (kind >= .5) { float side = .16 + .26 * fold, other = side * (.55 + .9 * shade); cover = .9 * min(1., side + other); ${lod ? 'shaped = max(step(inPane.x, side), step(1. - other, inPane.x)) * .9;' : ''} }
  else if (kind >= .3) { cover = .82 * (.2 + .7 * fold); cloth = mix(vec3(.78, .77, .72), cloth, .35); ${lod ? 'shaped = step(inPane.y, .2 + .7 * fold) * .82;' : ''} }
  ${lod ? 'cover = mix(cover, shaped, deep);' : ''}
`;

const night = 'emissive * vec3(1., .72, .42) * glassShare * roomLit(tenant, blur) * (.72 + .28 * inPane.y)';

/** 창틀 깊이가 가리는 유리의 몫과 그 옆면의 밝기. 비스듬히 볼수록 넓다. `depth` 는 깊이(m), `open` 은 유리의 폭과 높이(m)다. */
const reveal = `
  float upward = dot(eyeAt, viewMatrix[1].xyz), sideways = sqrt(max(0., 1. - facing * facing - upward * upward));
  vec2 hidden = min(vec2(1.), vec2(sideways, abs(upward)) / max(.16, facing) * depth / open);
  float covered = 1. - (1. - hidden.x) * (1. - hidden.y);
  vec3 jamb = vec3(.40, .38, .35) * mix(.75, upward > 0. ? 1.15 : .45, hidden.y / max(.001, hidden.x + hidden.y));
`;

const kinds = windows.map(kind => kind.rect ? kind : windows[1]), openings = kinds.map(openingOf);
const skinVertex = ids => `
  attribute vec3 rim; attribute vec4 skin, tint, trim;
  flat varying uvec4 vInk; flat varying vec4 vKey;
  const float groundLayer[${groundPresets.length}] = ${list('float', groundPresets.map(({ layer }) => f(layer, 1)))};
  const vec2 finishShade[${ids.length}] = ${list('vec2', ids.map(id => `vec2(${(finishShade[id] ?? [.95, 0]).map(v => f(v)).join(', ')})`))};
  const vec4 groundWall[${groundPresets.length}] = ${list('vec4', groundPresets.map(({ layer, wall }) => `vec4(${linear(wall).slice(5, -1)}, ${f(finishShade[ids[layer]]?.[1] ?? 0)})`))};
  // 어두운 색이 뭉개지지 않게 제곱근으로 눌러 8비트씩 담는다. 꼭짓점이 넘기는 값이 적을수록 휴대폰의 GPU 가 칸마다 쌓는 자료가 준다.
  uint packed(vec3 colour, float extra) { uvec4 byte = uvec4(clamp(vec4(sqrt(colour), extra), 0., 1.) * 255. + .5); return byte.x | byte.y << 8u | byte.z << 16u | byte.w << 24u; }
  // 흰 계열 벽은 햇빛 아래 하얗게 날아간다. 밝기를 가까운 벽과 같은 한계로 누른다.
  vec3 pressed(vec3 colour, float apartment) { return colour * min(1., ${f(wallLook.limit)} * mix(1., ${f(wallLook.apartment, 1)}, apartment) / max(dot(colour, vec3(.2126, .7152, .0722)), .001)); }
`;
const skinPlace = `
  {
    float mark = floor(skin.y + .5), balcony = step(128., mark); mark -= 128. * balcony;
    int stone = int(mark / 16.), kind = int(mark) - stone * 16;
    float wallMark = floor(skin.w + .5), wallNumber = floor(wallMark / 2.), apartment = wallMark - wallNumber * 2., wear = tint.a / 255., dirt = trim.a / 255. * (kind == 0 ? .6 : 1.);
    vec2 finish = finishShade[int(skin.x + .5)];
    vec3 wall = pressed(pow(tint.rgb / 255., vec3(2.2)), apartment), frame = pow(trim.rgb / 255., vec3(2.2));
    vec4 ground = stone > 0 ? groundWall[stone - 1] : vec4(wall, finish.y);
    // 오래된 벽은 바래고 어둡다. 얼룩은 평균만 남긴다.
    float grey = .32 * wear, aged = (1. - .08 * dirt - .022 * wear) * .985;
    vec3 lower = stone > 0 ? mix(pressed(ground.rgb, apartment), vec3(dot(ground.rgb, vec3(.3, .59, .11))), grey) * aged : vec3(0.);
    vInk.x = packed(mix(wall, vec3(dot(wall, vec3(.3, .59, .11))), grey) * aged, finish.y);
    vInk.y = packed(mix(wall, frame, .45), dirt);
    vInk.z = packed(lower, ground.w);
    // 창 종류 4비트, 1층 돌과 발코니와 아파트 1비트씩, 벽과 1층의 마감 5비트씩, 틈의 그늘 7비트.
    vInk.w = uint(kind) | (stone > 0 ? 16u : 0u) | uint(balcony) << 5u | uint(apartment) << 6u | uint(skin.x + .5) << 7u | uint(stone > 0 ? groundLayer[stone - 1] : skin.x) << 12u | uint(finish.x * 127.) << 17u;
    vKey = vec4(max(.5, skin.z / 20.), wallNumber, floor(rim.z * 100. + .5), uv.x * ${f(facadeGrid.width, 1)} + rim.x);
  }
  vSky.w = rim.y;
`;

const skinDeclared = (lod, layers) => `precision highp sampler2DArray;
    uniform sampler2DArray wallCards; flat varying uvec4 vInk; flat varying vec4 vKey;
    ${lod ? `uniform sampler2DArray finishColor; uniform vec3 finishMean[${layers}];` : ''}
    const vec4 windowOpening[${windows.length}] = ${list('vec4', openings.map(({ corner, span }) => `vec4(${[...corner, ...span].map(v => f(v, 2)).join(', ')})`))};
    vec4 unpacked(uint ink) { vec4 out4 = vec4(uvec4(ink, ink >> 8u, ink >> 16u, ink >> 24u) & 255u) / 255.; out4.rgb *= out4.rgb; return out4; }
    ${noise}
    ${nightShare}`;
const skinPaint = lod => `
  vec2 wallAt = vMapUv * ${metres}, uvBay = vec2(vMapUv.x / vKey.x, max(vMapUv.y, .003)), pixel = vec2(fract(uvBay.x), 1. - fract(uvBay.y)) * ${f(size, 1)};
  float metre = max(length(dFdx(wallAt)), length(dFdy(wallAt))), far = smoothstep(.04, .12, metre), calm = smoothstep(.34, 1., metre), bright = .86 + .002 * vKey.z;
  int kindAt = int(vInk.w & 15u);
  bool based = (vInk.w & 16u) != 0u, stone = based && vMapUv.y * ${f(rows, 1)} < 1., paper = kindAt == ${number('lattice')}, sheet = kindAt == ${number('curtain')};
  // 아파트의 측벽과 세 칸마다 한 줄은 창이 없다. 가까운 벽과 같은 칸이다.
  float column = floor(uvBay.x * ${f(columns, 1)});
  bool blank = kindAt == 0 || (vInk.w & 64u) != 0u && (vKey.w < 9. ? mod(column, ${f(columns, 1)}) > .5 : mod(column, 3.) > 1.5);
  vec4 card = texture(wallCards, vec3(uvBay, blank ? 0. : float(kindAt))), body = unpacked(stone ? vInk.z : vInk.x), rim = unpacked(vInk.y), opening = windowOpening[kindAt];
  vec2 spot = floor(pixel / vec2(25., 42.)), sill = pixel - spot * vec2(25., 42.), flatPane = blank ? vec2(-1.) : (sill - opening.xy) / opening.zw, inPane = clamp(flatPane, 0., 1.);
  float tenant = paneNoise(floor(uvBay) * vec2(${f(columns, 1)}, ${f(-rows, 1)}) + spot + vKey.yz);
  float depth = sheet || kindAt == ${number('ribbon')} || kindAt == ${number('corridor')} ? .04 : .16;
  vec2 open = opening.zw * vec2(${f(facadeGrid.width / size, 5)} * vKey.x, ${f(facadeGrid.height / size, 5)});
  ${reveal}
  ${lod ? recessed : ''}
  ${curtains(lod)}
  // 살은 유리 위에 반쯤 비치는 흰 줄이다. 멀어지면 유리가 된다.
  vec3 wallCol = body.rgb, glassCol = mix(vec3(.049, .092, .117), vec3(.34, .40, .42), card.b / max(card.a, .01) * (1. - far));
  glassCol = mix(glassCol, vec3(.76, .67, .55) * (.20 + .26 * shade) + vec3(.075, .10, .115), .56 * (1. - smoothstep(.275, .423, metre)));
  metalShare = body.w * card.r * ${f(shadeScale)};
  ${lod ? `
  // 마감의 무늬. 임포스터로 바뀌는 자리에서 평균색이 된다.
  uint layer = vInk.w >> (stone ? 12u : 7u) & 31u;
  vec3 grain = texture(finishColor, vec3(vec2(vMapUv.x * ${f(facadeGrid.width, 1)} + (layer == 17u ? 0. : vKey.z * .07), -vSky.w) / 4., float(layer))).rgb;
  wallCol *= mix(vec3(1.), pow(max(grain / max(finishMean[int(layer)], vec3(.02)), vec3(.05)), vec3(${f((.35 + wallLook.detail) / 2, 2)})), deep);
  ` : ''}
  float glass = card.a;
  if (paper) { glassCol = vec3(.61, .54, .41); cover = 0.; }
  glassCol = mix(glassCol * tone, cloth * .55, cover * (1. - .7 * far)) * (1. - .28 * (1. - smoothstep(0., .20, inPane.y)));
  if (paper) covered *= .5;
  // 처마 밑의 빗물 자국은 벽에만, 밑동의 흙먼지는 창까지 어둡게 한다.
  float grime = clamp((exp(-vSky.w / 2.2) * .244 + .0134) * (.25 + rim.w * .8), 0., .6), shadeAt = card.r * ${f(shadeScale)};
  // 1층 돌과 위층 벽이 만나는 돌림띠와 그 아래 그늘.
  if (based) {
    float seam = wallAt.y - ${f(facadeGrid.height / rows)}, soft = max(metre, .01);
    shadeAt *= 1. + (1. - smoothstep(.12, .4, metre)) * (.16 * smoothstep(-soft, soft, seam) * (1. - smoothstep(.16 - soft, .16 + soft, seam)) - .34 * smoothstep(-.22, -.02, seam) * (1. - smoothstep(-soft, soft, seam)));
  }
  // 발코니: 층마다 밝은 바닥판 끝과 그 아래 그늘, 창 앞의 난간.
  if ((vInk.w & 32u) != 0u && !blank && !stone && vMapUv.y * ${f(rows, 1)} >= 1.) {
    shadeAt *= 1. + .14 * smoothstep(38.6, 39.2, sill.y) - .30 * (1. - smoothstep(.5, 4.5, sill.y));
    float bottom = opening.y + opening.w, rail = abs(mod(bottom - sill.y, 4.) - 2.), soft = max(metre, .01) * 10.;
    rail = (1. - smoothstep(.25, .25 + soft, rail)) * step(bottom - 12., sill.y) * step(sill.y, bottom) * step(opening.x, sill.x) * step(sill.x, opening.x + opening.z) * (1. - smoothstep(.05, .16, metre)) * .75;
    glassCol = mix(glassCol, vec3(.50, .51, .50), rail); jamb = mix(jamb, vec3(.50, .51, .50), rail);
  }
  // 줄인 그림에서 창에 번지는 벽 색만큼 유리를 어둡게 한다.
  vec3 window = rim.rgb * tone * card.g + mix(glassCol, jamb, covered) * glass * mix(1., .88, far);
  window = mix(window, mix(wallCol, vec3(${wallLook.pane.map(v => f(v, 2)).join(', ')}), ${f(wallLook.window, 2)}) * (card.g + card.a), calm);
  diffuseColor.rgb *= (wallCol * tone * shadeAt * mix(vec3(1.), vec3(.60, .58, .55), grime) + window) * bright
    * mix(vec3(.64, .62, .59) + (kindAt == 0 ? .16 : 0.), vec3(1.), smoothstep(-.2, 1.5, wallAt.y - .185));
  float glassShare = paper ? 0. : glass * (1. - covered);
  vec3 glassTint = mix(vec3(.10, .115, .11), vec3(.09, .105, .125), fract(tenant * 61.)) * (1.25 - .7 * cover * (1. - .7 * far)), sparkle = .045 * (vec3(fract(tenant * 13.), fract(tenant * 31.), .5) - .5);
  skyShare = (.66 + .34 * smoothstep(-.5, 9., wallAt.y)) * mix(1., float(vInk.w >> 17u & 127u) / 127., .9 * (1. - card.a)) * (1. - .35 * covered * glass);
  // 불빛이 옮겨 가는 몫은 화소 하나가 지나는 칸 수로 정한다. 유리벽의 방은 가로 세 칸이다.
  vec2 cells = fwidth(uvBay * vec2(${f(columns, 1)}, ${f(rows, 1)}));
  if (sheet) {
    float blur = merged(vec2(cells.x / 3., cells.y));
    float lampAt = paneNoise(vec2(floor((floor(uvBay.x) * ${f(columns, 1)} + spot.x) / 3.), floor(uvBay.y) * ${f(-rows, 1)} + spot.y) + vKey.yz);
    totalEmissiveRadiance = emissive * vec3(.62, .57, .48) * glassShare * sheetLit(lampAt, (.60 + .28 * shade) * (1. - .72 * cover * (1. - .7 * far)), blur);
  } else {
    float blur = merged(cells);
    totalEmissiveRadiance = ${night};
  }
  if (paper) totalEmissiveRadiance += glass * vec3(.30, .25, .15);
`;

/** 멀어진 단계의 글을 셰이더에 넣는다. `place` 는 꼭짓점의 값, `head` 는 꼭짓점의 선언, `glass` 는 하늘이 비치는 면의 글, `polish` 는 그 면의 거칠기다. */
export function writeFar(shader, { head = '', place = '', declared, paint, glass = '', polish = '.08', bump = .96, uniforms }) {
  Object.assign(shader.uniforms, uniforms, { stageEdges });
  shader.vertexShader = vertexHead + head + '\n' + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + skyVertex(shader.envMapMaxLod ?? 8, glass, polish) + place);
  shader.fragmentShader = fragment(declared, paint, glass, bump);
}

/** 설정이 있는 외벽의 멀어진 단계. `cards` 는 구운 창 그림, `library` 는 마감의 그림이다. */
export const farSkin = (cards, library) => (shader, stage) => writeFar(shader, {
  head: skinVertex(library.ids), place: skinPlace, declared: skinDeclared(stage === 1, library.ids.length), paint: skinPaint(stage === 1), glass: glassLight,
  uniforms: { wallCards: { value: cards }, ...stage === 1 && { finishColor: { value: library.colorArray }, finishMean: { value: library.mean } } },
});

/** 길이 `pitch` 마다 `from` 에서 `span` 만큼 있는 것이 폭 `wide` 의 화소를 덮는 몫. */
const shareOf = `float shareOf(float at, float wide, float pitch, float from, float span) {
  vec2 ends = vec2(at - wide * .5, at + wide * .5), turn = floor(ends / pitch), some = turn * span + clamp(ends - turn * pitch - from, 0., span);
  return (some.y - some.x) / wide;
}`;
/** 유리만의 평균색. 벽 그림에 그린 유리 세 색과 윗부분의 밝은 띠를 평균했다. */
const paneInk = 'vec3(.0438, .0778, .0819)';
const plainPaint = lod => `
  vec2 wallAt = vMapUv * ${metres}, pixel = vec2(fract(vMapUv.x), 1. - fract(vMapUv.y)) * ${f(size, 1)}, foot = clamp((abs(dFdx(vMapUv)) + abs(dFdy(vMapUv))) * ${f(size, 1)}, .001, 60.);
  float metre = max(length(dFdx(wallAt)), length(dFdy(wallAt)));
  vec2 spot = floor(pixel / vec2(25., 42.)), sill = pixel - spot * vec2(25., 42.), flatPane = (sill - vec2(5.4, 7.6)) / vec2(15.2, 18.6), inPane = clamp(flatPane, 0., 1.);
  float glass = shareOf(pixel.x, foot.x, 25., 5.4, 15.2) * shareOf(pixel.y, foot.y, 42., 7.6, 18.6);
  vec3 painted = texture2D(map, vMapUv).rgb;
  float tenant = paneNoise(floor(vMapUv * vec2(${f(columns, 1)}, ${f(rows, 1)})) + floor(vMapUv) * 3.), depth = .16, far = smoothstep(.04, .12, metre);
  vec2 open = vec2(${f(15.2 / size * facadeGrid.width, 4)}, ${f(18.6 / size * facadeGrid.height, 4)});
  ${reveal}
  ${lod ? recessed : ''}
  ${curtains(lod)}
  vec3 wallCol = max(vec3(0.), painted - glass * ${paneInk}), glassCol = mix(${paneInk}, vec3(.76, .67, .55) * (.08 + .17 * shade) + vec3(.015, .010, .005), .56 * (1. - smoothstep(.275, .423, metre)));
  glassCol = mix(glassCol * tone, cloth * .55, cover) * (1. - .42 * (1. - smoothstep(0., .20, inPane.y)));
  // 처마의 빗물 자국과 얼룩의 평균, 층마다의 그늘, 밑동의 흙먼지.
  float grime = exp(-vSky.w / 2.6) * .451 + .064, ledge = smoothstep(37.4, 38.2, sill.y) * (1. - smoothstep(38.2, 42., sill.y)) + (1. - smoothstep(0., 1.6, sill.y)) * .5;
  float line = .24 * ledge - .10 * smoothstep(35.6, 36., sill.y) * (1. - smoothstep(36.4, 36.8, sill.y)), repeat = paneNoise(floor(vMapUv) + (vAge - .80) * 50.);
  vec3 stained = vec3(.954, .934, .899);
  ${lod ? `stained = mix(stained, mix(vec3(.84, .82, .80), vec3(1.07, 1.05, 1.), smoothstep(.3, .7, texture2D(wallDetail, wallAt / vec2(31., 23.) + (vAge - .80) * 14.7).b)), deep);` : ''}
  wallCol *= stained * (1. - mix(line, .0135, smoothstep(.1, .4, metre))) * (.94 + .12 * repeat) * (1. - .0153 * exp(-vSky.w / 9.)) * mix(vec3(1.), vec3(.47, .44, .41), grime);
  diffuseColor.rgb *= (wallCol + mix(glassCol, jamb, covered) * glass * mix(1., .88, far)) * vAge * mix(vec3(.44, .42, .39), vec3(1.), smoothstep(-.2, 1.5, wallAt.y - .185));
  float glassShare = glass * (1. - covered);
  vec3 glassTint = mix(vec3(.10, .115, .11), vec3(.09, .105, .125), fract(tenant * 61.)) * (1.25 - .7 * cover), sparkle = .045 * (vec3(fract(tenant * 13.), fract(tenant * 31.), .5) - .5);
  skyShare = .52 + .48 * smoothstep(-.5, 9., wallAt.y);
  float blur = merged(foot / vec2(25., 42.));
  totalEmissiveRadiance = ${night};
`;
/** 설정이 없는 외벽 12종의 멀어진 단계. 창까지 그려 둔 벽 그림을 한 번 읽고, 창의 자리는 셈으로 안다. */
export const farPlain = detail => (shader, stage) => writeFar(shader, {
  head: 'attribute vec3 rim; varying float vAge;\n', place: 'vSky.w = rim.y; vAge = .80 + .34 * rim.z;',
  declared: `varying float vAge; ${stage === 1 ? 'uniform sampler2D wallDetail;' : ''}\n${noise}\n${nightShare}\n${shareOf}`, paint: plainPaint(stage === 1), glass: glassLight, uniforms: stage === 1 && { wallDetail: { value: detail } },
});

/** 칠한 평지붕의 멀어진 단계. 넓은 얼룩만 읽는다. LOD 는 가는 얼룩과 이음매를 지워 간다. */
export const farRoof = detail => (shader, stage) => writeFar(shader, {
  declared: 'uniform sampler2D roofDetail;', uniforms: { roofDetail: { value: detail } }, paint: `
  #include <color_fragment>
  vec2 roofAt = vUv * 10.;
  vec3 wide = texture2D(roofDetail, roofAt / 31.).rgb, worn = vec3(.4862, .2638, .4987);
  ${stage === 1 ? 'worn = mix(worn, texture2D(roofDetail, mat2(.88, .48, -.48, .88) * roofAt / 8.7).rgb, deep);' : ''}
  float bare = smoothstep(.52, .74, wide.r * .55 + worn.g * .45), pool = smoothstep(.56, .78, wide.b * .7 + worn.r * .3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .33, .30), bare * .30) * (.80 + .34 * worn.r) * mix(1., .76, pool);
  ${stage === 1 ? `float metre = max(length(dFdx(roofAt)), length(dFdy(roofAt)));
  diffuseColor.rgb *= 1. - .22 * deep * (1. - smoothstep(.04, .30, metre)) * smoothstep(.475, .492, abs(fract(roofAt.x / 1.05) - .5));` : ''}`,
});
/** 기와지붕의 멀어진 단계. 기와 그림 한 장을 읽는다. 비스듬한 기와에 비치는 하늘은 꼭짓점에서 읽는다. */
export const farTile = shader => writeFar(shader, { declared: '', paint: '#include <map_fragment>\n#include <color_fragment>\nsheen = 0.;', polish: '.62', glass: 'reflectedLight.indirectSpecular += vMirror * .13;' });

/** 꼭짓점이나 재질의 색 하나로 칠한 것(장식, 한옥의 나무 벽, 깨진 콘크리트)과 돌 그림 한 장을 입힌 성벽의 멀어진 단계. `shade` 는 읽지 않는 얼룩의 평균 밝기다. */
export const farColour = (shade = 1) => shader => writeFar(shader, { declared: '', bump: 1, paint: `#include <map_fragment>\n#include <color_fragment>\ndiffuseColor.rgb *= ${f(shade)};` });

/** 전용 모형의 벽(factory/material-library.js)의 멀어진 단계. 마감 그림 한 장만 읽고 때, 금속, 틈의 그늘은 꼭짓점에서 평균으로 센다. LOD 는 얼룩 그림을 한 번 더 읽어 지워 간다. */
export const farFinish = library => (shader, stage) => {
  const ids = library.kinds.map(({ id }) => id);
  writeFar(shader, {
    head: `attribute vec4 slot; attribute float lift; flat varying vec4 vFinish; varying vec2 vTile; varying float vRise;
      const vec2 finishShade[${ids.length}] = ${list('vec2', ids.map(id => `vec2(${(finishShade[id] ?? [.95, 0]).map(v => f(v)).join(', ')})`))};\n`,
    place: 'vec4 fSlot = vec4(slot.x * 255., slot.y, slot.z, slot.w * 25.); vTile = uv; vRise = position.y - lift; vSky.w = fSlot.w; vFinish = vec4(fSlot.xyz, finishShade[int(fSlot.x + .5)].x);',
    declared: `precision highp sampler2DArray; uniform sampler2DArray facadeColor; flat varying vec4 vFinish; varying vec2 vTile; varying float vRise;
      ${stage === 1 ? `uniform sampler2D grimeMap; uniform vec2 facadeTileSize[${ids.length}];` : ''}`,
    uniforms: { facadeColor: { value: library.colorArray }, ...stage === 1 && { grimeMap: { value: library.grime }, facadeTileSize: { value: library.tileSize } } },
    paint: `
  vec4 body = texture(facadeColor, vec3(vTile, floor(vFinish.x + .5)));
  float broad = ${f(grimeMean.broad)}, streak = ${f(grimeMean.streak)};
  ${stage === 1 ? `vec2 metres = vTile * facadeTileSize[int(vFinish.x + .5)];
  broad = mix(broad, smoothstep(.35, .85, texture2D(grimeMap, metres / 5.3).r), deep); streak = mix(streak, texture2D(grimeMap, vec2(metres.x / 2.1, metres.y / 14.)).g, deep);` : ''}
  float dirt = clamp(vFinish.z * (.28 * broad + .62 * streak * (exp(-vSky.w / 5.5) * 1.2 + .15) + .55 * exp(-max(vRise, 0.) / .75) * ${f(.5 + .5 * grimeMean.fine)} + .12 * ${f(grimeMean.dust)}), 0., 1.);
  diffuseColor.rgb *= mix(body.rgb, vec3(dot(body.rgb, vec3(.3, .59, .11))), vFinish.y * .22) * mix(vec3(1.), vec3(.40, .38, .35), dirt * .9);
  metalShare = body.a * (1. - dirt * .6);
  skyShare = mix(1., vFinish.w, .9);`,
  });
};

/** 가게 유리의 멀어진 단계. 유리 안의 방은 평균색 하나로, 거리와 하늘은 가까운 유리와 같은 식으로 비춘다. `dusk` 는 불이 켜진 몫이다. */
export const farShop = dusk => shader => writeFar(shader, {
  bump: 1, polish: '.12', uniforms: { dusk },
  head: 'attribute vec3 room; flat varying vec3 vRoom; uniform float dusk; float pick(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 24634.63); }\n',
  place: `{ float seed = floor(room.x + .5), kind = floor(room.z + .5), tone = pick(vec2(seed, 3.));
    vec3 wall = kind > .5 && kind < 1.5 ? vec3(.38, .37, .35) : tone < .3 ? vec3(.62, .55, .44) : tone < .6 ? vec3(.66, .66, .62) : tone < .8 ? vec3(.42, .32, .23) : vec3(.40, .47, .45);
    vRoom = wall * ${f(roomMean)} * mix(.22, 1.05 * step(.16, fract(room.x * .37)), dusk) * (kind > .5 && kind < 1.5 ? .34 : 1.); }`,
  declared: 'flat varying vec3 vRoom; uniform float dusk; float pick(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 24634.63); }',
  paint: `
  float slant = pow(1. - min(1., facing), 2.2);
  vec3 toward = inverseTransformDirection(reflect(-eyeAt, normal), viewMatrix);
  float bearing = atan(toward.z, toward.x) * 8., roofLine = .10 + .26 * pick(vec2(floor(bearing), 3.));
  vec3 house = mix(vec3(.13, .13, .125), vec3(.09, .06, .05), step(.7, pick(vec2(floor(bearing), 8.))));
  vec3 street = (toward.y > roofLine ? mix(vec3(.62, .72, .78), vec3(.32, .48, .66), smoothstep(roofLine, .8, toward.y)) : house) * (1. - .86 * dusk);
  totalEmissiveRadiance = street * (.06 + .55 * slant) + (1. - .72 * slant) * vRoom;`,
  glass: 'reflectedLight.indirectSpecular += vMirror * (.04 + .96 * pow(1. - min(1., facing), 5.));',
});

/** 전용 모형과 명소의 멀어진 단계. 색과 마감이 꼭짓점에 있어 임포스터는 그림을 읽지 않는다. 금속과 유리가 비추는 하늘은 꼭짓점에서 읽고, LOD 는 낡은 얼룩을 지워 간다. `unlit` 보다 어두운 유리는 꺼진 방이다. */
export const farParts = (detail, dusk, unlit) => (shader, stage) => writeFar(shader, {
  head: `attribute vec4 finish; varying vec3 vPart; uniform float partUnlit;${stage === 1 ? ' varying vec3 vPlace;' : ''}\n`,
  place: `vPart = finish.xyz; if (finish.z < 0. && -finish.z < partUnlit) vPart.z = 0.;${stage === 1 ? ' vPlace = position - vec3(0., finish.w - 1., 0.);' : ''}`,
  polish: 'finish.x', bump: 1, uniforms: { partDusk: dusk, partUnlit: { value: unlit }, ...stage === 1 && { partDetail: { value: detail } } },
  declared: `varying vec3 vPart; uniform float partDusk;${stage === 1 ? ' varying vec3 vPlace; uniform sampler2D partDetail;' : ''}`,
  paint: `
  #include <color_fragment>
  ${stage === 1 ? 'diffuseColor.rgb *= 1. + deep * (texture2D(partDetail, vec2(vPlace.x + vPlace.z * .6, vPlace.y + vPlace.z * .8) / 1.7).r - .5) * .34 * smoothstep(.45, .9, vPart.x);' : ''}
  metalShare = vPart.y; sheen = 0.;
  // 켜진 창은 제 색이 아니라 전등의 색으로 빛난다. 빛나는 부품은 제 색으로 빛난다.
  totalEmissiveRadiance = (vPart.z > 0. ? diffuseColor.rgb * vPart.z : -vPart.z * vec3(1., .70, .36)) * partDusk;`,
  glass: `
  {
    vec3 tint = mix(vec3(.04), diffuseColor.rgb, metalShare);
    float polish = 1. - vPart.x, rise = pow(1. - min(1., facing), 5.) * polish * polish;
    reflectedLight.indirectSpecular += vMirror * (tint * (.72 + .28 * polish) + .03 + rise * .9);
    #if NUM_DIR_LIGHTS > 0
      vec3 halfway = normalize(directLight.direction + eyeAt);
      float lit = saturate(dot(normal, directLight.direction)), sharp = saturate(dot(normal, halfway)), a2 = max(.002, vPart.x * vPart.x * vPart.x * vPart.x), wide = sharp * sharp * (a2 - 1.) + 1.;
      reflectedLight.directSpecular += directLight.color * lit * tint * a2 / (wide * wide * PI * 4. * max(.12, facing * lit) + a2);
    #endif
  }`,
});
