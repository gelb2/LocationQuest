// 정본: [먼 건물 상자](../../../design/TERRAIN-DATA-CANON.md#먼-건물-상자)
// 먼 건물 상자의 재질. 벽의 임포스터(wall-far.js)와 같은 창 그림과 같은 빛으로 칠한다. 창의 줄은 상자마다 층과 칸 수에 맞춘다.
import * as THREE from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';
import windows from './factory/windows.json' with { type: 'json' };
import wallLook from './factory/wall-look.json' with { type: 'json' };
import { fallen, footBits, footDeep, footLow, heightBits, modelled } from './far-boxes.js';
import { builtAt } from './far-shaders.js';
import { ringAt, standRing } from './stand-ring.js';
import { shadeScale } from './wall-cards.js';
import { glassLight, writeFar } from './wall-far.js';

const f = (value, digits = 3) => value.toFixed(digits), { columns, rows } = facadeGrid, layerOf = id => windows.findIndex(kind => kind.id === id);
/** 창의 종류마다 창이 벽을 덮는 몫. 커튼월이 아닌 건물은 이 가운데 하나를 건물마다 돌려 쓴다. 쌍창이 가장 흔하다. */
const openOf = ({ rect }) => rect.width * rect.height / (facadeGrid.size / columns | 0) / Math.floor(facadeGrid.size / rows), common = ['pair', 'pair', 'pair-wide', 'pair-step', 'ribbon', 'tall', 'pair', 'grid'].map(layerOf);
const glassWall = layerOf('curtain');

const vertexHead = `
  ${builtAt}
  uniform vec3 standRing, farBoxAt;
  uniform vec2 farAim, farShade;
  uniform float farInner, farOuter;
  uniform vec4 farWalls[16];
  uniform vec3 farRoofs[16];
  attribute uvec3 farBox;
  varying vec3 boxAt; flat varying vec4 boxWall, boxPane; flat varying vec3 boxKey;
  const float boxLayer[${common.length}] = float[${common.length}](${common.map(layer => f(layer, 1)).join(', ')}), boxOpen[${common.length}] = float[${common.length}](${common.map(layer => f(openOf(windows[layer]))).join(', ')});
`;
const placed = `void main() {
  vec2 boxMiddle = farBoxAt.xy + vec2(float(farBox.x & 65535u), float(farBox.x >> 16u)) * farBoxAt.z;
  float boxAway = distance(boxMiddle, farAim);
  // 원을 쓰는 동안 보통 건물은 칸이 가른다(far-boxes.js). 조각이 제 모형으로 그리는 건물은 원 밖에서도 모형이 선다.
  if ((farBox.z & ${fallen}u) != 0u || boxAway > farOuter || (standRing.y == 0. || (farBox.z & ${modelled}u) != 0u) && boxAway < farInner && farBuilt(boxMiddle)) { gl_Position = vec4(0., 0., 2., 1.); return; }
  float boxTurn = float(farBox.y >> 16u & 255u) * ${f(Math.PI / 256, 7)}, boxTall = max(1., float(farBox.z & ${(1 << heightBits) - 1}u) * .1), boxFoot = float(farBox.z >> ${heightBits}u & ${(1 << footBits) - 1}u) * .1 - ${f(footLow, 1)};
  vec2 boxSize = vec2(float(farBox.y & 255u), float(farBox.y >> 8u & 255u)) * .5;
  // The rectangle's width runs at boxTurn from east towards north; the scene's z runs south.
  vec3 boxAlong = vec3(cos(boxTurn), 0., -sin(boxTurn)), boxAcross = vec3(sin(boxTurn), 0., cos(boxTurn));
`;
const faced = `
  vec3 objectNormal = normal.x * boxAlong + vec3(0., normal.y, 0.) + normal.z * boxAcross;
  {
    int tone = int(farBox.y >> 24u);
    float own = fract(boxMiddle.x * .137 + boxMiddle.y * .071), up = position.y * (boxTall + ${f(footDeep, 1)}) - ${f(footDeep, 1)}, roof = step(.5, normal.y);
    bool sideways = abs(normal.x) > .5;
    float wide = sideways ? boxSize.y : boxSize.x, floors = max(1., floor(boxTall / ${f(facadeGrid.height / rows, 1)} + .5));
    // 한 면에 들어가는 칸의 수를 정수로 맞춘다. 창이 모서리에서 잘리지 않는다.
    float bays = max(1., floor(wide / ${f(facadeGrid.width / columns, 1)} + .5)), along = ((sideways ? position.z : position.x) + .5) * bays;
    boxAt = vec3(along / ${f(columns, 1)}, up / boxTall * floors / ${f(rows, 1)}, up);
    vec4 paint = roof > .5 ? vec4(farRoofs[tone & 15], 0.) : farWalls[tone >> 4];
    paint.rgb *= roof > .5 ? 1. : farShade.x + farShade.y * own;
    int kind = int(own * 97.) % ${common.length};
    bool glazed = paint.a >= .8;
    // 벽색은 창까지 섞은 평균이다. 창 사이의 벽은 평균보다 그만큼 밝고 창은 그만큼 어둡다.
    float dark = min(.5, ${f(wallLook.window, 2)} * paint.a), open = glazed ? ${f(openOf(windows[glassWall]))} : boxOpen[kind];
    vec3 band = (paint.rgb - vec3(${wallLook.pane.map(v => f(v, 2)).join(', ')})) * dark / (1. - dark);
    boxWall = vec4(roof > .5 ? paint.rgb : paint.rgb + band, roof);
    boxPane = vec4(band / open, paint.a);
    boxKey = vec3(glazed ? ${f(glassWall, 1)} : boxLayer[kind], floor(own * 997.), glazed ? 1. : 0.);
  }
`;
const declared = edge => `precision highp sampler2DArray;
  uniform sampler2DArray wallCards; uniform float farGlow;
  varying vec3 boxAt; flat varying vec4 boxWall, boxPane; flat varying vec3 boxKey;
  float paneNoise(vec2 cell) { return fract(sin(dot(cell, vec2(41.3, 289.1))) * 24634.63); }
  ${edge ? `uniform vec3 standRing;\n${builtAt}\n${ringAt}` : ''}`;
const paint = `
  float far = 1., glassShare = 0., open = 0.;
  vec3 glassTint = vec3(.07, .08, .085), sparkle = vec3(0.);
  diffuseColor.rgb = boxWall.rgb;
  if (boxWall.a > .5) diffuseColor.rgb *= .93;
  else {
    vec4 card = texture(wallCards, vec3(boxAt.xy, boxKey.x));
    vec2 cell = boxAt.xy * vec2(${f(columns, 1)}, ${f(rows, 1)}), fine = fwidth(cell);
    float blur = smoothstep(.3, .8, max(fine.x, fine.y)), tenant = paneNoise(floor(cell) + boxKey.yz);
    open = card.g + card.a;
    // 창마다 커튼과 방의 밝기가 다르다. 한 칸이 화면 두 화소보다 작아지면 평균만 남긴다.
    diffuseColor.rgb = max(vec3(0.), diffuseColor.rgb * (card.r * ${f(shadeScale)} + open) - boxPane.rgb * open * mix(.72 + .56 * tenant, 1., blur));
    diffuseColor.rgb *= mix(vec3(.64, .62, .59), vec3(1.), smoothstep(-.2, 1.5, boxAt.z - .185));
    glassShare = card.a * .8;
    skyShare = .66 + .34 * smoothstep(-.5, 9., boxAt.z);
    if (farGlow > 0.) {
      // facade-skin.js 의 밤: 보통 창은 48%, 유리벽은 40%가 켜지고 방마다 밝기가 다르다.
      float lit = boxKey.z > .5 ? step(.60, tenant) * (.44 + .21 * fract(tenant * 41.)) : step(.52, tenant) * .86 * (.35 + .75 * fract(tenant * 29.));
      totalEmissiveRadiance += farGlow * mix(vec3(1., .633, .219), vec3(.62, .50, .25), boxKey.z) * card.a * mix(lit, mix(.30, .22, boxKey.z), blur);
    }
  }
`;

/** `cards` 는 벽의 임포스터가 읽는 창 그림 배열이다. `edge` 는 조각이 선 자리의 원 안쪽 화소를 버리는 재질로, 원에 걸친 칸만 그린다. */
export function boxPaint(uniforms, cards, edge = false) {
  const material = new THREE.MeshStandardMaterial({ name: edge ? 'Far buildings edge' : 'Far buildings', roughness: .9, metalness: 0 });
  material.customProgramCacheKey = () => edge ? 'far-boxes-edge' : 'far-boxes';
  material.onBeforeCompile = shader => {
    writeFar(shader, { declared: declared(edge), paint, glass: glassLight, bump: 1, uniforms: { ...uniforms, standRing, wallCards: { value: cards } } });
    shader.vertexShader = vertexHead + shader.vertexShader.replace('void main() {', placed).replace('#include <beginnormal_vertex>', faced).replace('#include <begin_vertex>', `
      vec3 transformed = vec3(boxMiddle.x, boxFoot - ${f(footDeep, 1)}, boxMiddle.y) + position.x * boxSize.x * boxAlong + position.z * boxSize.y * boxAcross + vec3(0., position.y * (boxTall + ${f(footDeep, 1)}), 0.);`);
    if (edge) shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      { vec2 away = ringAway(); if (dot(away, away) < standRing.y * standRing.y && farBuilt(away + standRing.xz)) discard; }`);
  };
  return material;
}
