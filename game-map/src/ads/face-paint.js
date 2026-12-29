// 정본: [광고 그림과 텍스처](../../../SKY-ADS-CANON.md#광고-그림과-텍스처) · [광고 천의 펄럭임](../../../SKY-ADS-CANON.md#광고-천의-펄럭임)
// 광고 면이 함께 쓰는 재질. 지상의 판과 천, 비행선 옆면, 끄는 현수막과 그 줄이 셰이더 글 하나를 읽고 유니폼 `adForm` 으로 모양을 가른다.
// 셰이더의 수를 늘리지 않으려고 모두 InstancedMesh 로 그리고 양면으로 둔다. 앞면만 보이는 판의 뒷면은 꼭짓점에서 화면 밖으로 보낸다.
import * as THREE from 'three';
import { inSun, pictureUniforms, readPicture } from './art.js';
import { ledPitch } from './ground-parts.js';

/** 끄는 현수막에 넘기는 길의 점 수. 꼬리에서 현수막 끝까지를 고르게 나눈다. */
export const pathPoints = 26;
/** 면의 모양: 앞면만 보이는 평평한 판, 자리에 거는 천, 비행기가 끄는 현수막, 현수막을 끄는 줄. */
export const forms = Object.freeze({ flat: 0, hung: 1, towed: 2, cord: 3 });
/** 켜진 전광판의 차광 갓이 햇빛과 하늘빛을 되비추는 몫. */
const louvre = .12;

// s: 꼬리에서 뒤로 잰 거리(m). 길의 점 사이를 곧게 잇고, 방향은 앞뒤 2m를 견줘 꺾인 자국이 없다.
const towing = `uniform vec3 towPath[${pathPoints}]; uniform vec4 towShape; uniform vec3 towAir;
vec3 towAt(float s) { float k = clamp(s / towAir.z, 0., ${pathPoints - 1}. - .001); int i = int(k); return mix(towPath[i], towPath[i + 1], fract(k)); }
vec3 towBeside(float s) { vec3 d = towAt(s + 2.) - towAt(s - 2.); return normalize(vec3(-d.z, 0., d.x)); }
float towSag(float s) { return min(s, towShape.x) * towShape.w; }
vec3 towCloth(vec2 at) {
  float s = towShape.x + at.x * towShape.y, flow = towAir.x * towAir.y;
  float wave = at.x * (sin(s * .55 - flow * .25) + .3 * sin(s * 1.3 - flow * .5 + at.y * 1.6)) + .35 * smoothstep(.65, 1., at.x) * sin(s * 2.1 - flow * .8 + at.y * 3.);
  return towAt(s) + towBeside(s) * wave * towAir.y * .0125 + vec3(0., at.y * towShape.z - towSag(s), 0.);
}`;
// aBed0..2: 아랫줄·가운뎃줄·윗줄의 높이 셋씩(판 앞쪽으로 m). aSway: 흔들리는 폭(m), 물결의 차례, 양옆이 풀려 있는가(위아래는 살에 묶인다).
const hanging = `attribute vec3 aBed0; attribute vec3 aBed1; attribute vec3 aBed2; attribute vec3 aSway; uniform float adTime;
float hangAt(vec2 at, vec2 metres) {
  vec3 row = at.y < .5 ? mix(aBed0, aBed1, at.y * 2.) : mix(aBed1, aBed2, at.y * 2. - 1.);
  float bed = at.x < .5 ? mix(row.x, row.y, at.x * 2.) : mix(row.y, row.z, at.x * 2. - 1.);
  float hold = smoothstep(0., .2, at.y) * smoothstep(0., .2, 1. - at.y) * mix(smoothstep(0., .25, at.x) * smoothstep(0., .25, 1. - at.x), 1., aSway.z);
  vec2 p = at * metres;
  return bed + aSway.x * hold * (.6 * sin(p.y * .9 + p.x * .35 - adTime * 1.6 + aSway.y) + .4 * sin(p.x * 1.1 - adTime * 2.3 + aSway.y * 2.));
}`;
// aPanel: 그림 번호, 빛 묶음, 켜짐(떨어지는 판은 0), 전광판인가. aFit: 그림 좌표의 곱과 더하기.
const declared = `uniform int adForm; uniform float adNumber; uniform vec4 adGlow; attribute vec4 aPanel; attribute vec4 aFit;
varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp; flat varying float vTurn;`;
const vertex = [
  ['#include <uv_vertex>', `#include <uv_vertex>
  vArt = vec3(uv.x * aFit.x + aFit.y, uv.y * aFit.z + aFit.w, aPanel.x + adNumber);
  vLed = uv * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)) / ${ledPitch.toFixed(3)};
  vLamp = vec3(adGlow[int(aPanel.y + .5)] * aPanel.z, aPanel.z, aPanel.w);
  vTurn = aFit.x + 2. * aFit.y;`],
  // 줄의 꼭짓점은 (꼬리에서 앞대까지의 거리 몫, 현수막 가운데에서 높이의 몫)이다.
  ['#include <beginnormal_vertex>', `vec3 adHere = position, objectNormal = normal;
  if (adForm == ${forms.hung}) {
    vec2 hangSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    float hangHere = hangAt(uv, hangSize);
    objectNormal = normalize(vec3(-(hangAt(uv + vec2(.01, 0.), hangSize) - hangHere) / .01, -(hangAt(uv + vec2(0., .01), hangSize) - hangHere) / .01, 1.));
    adHere.z += hangHere;
  } else if (adForm == ${forms.towed}) {
    adHere = towCloth(position.xy);
    objectNormal = normalize(cross(towCloth(position.xy + vec2(.01, 0.)) - adHere, towCloth(position.xy + vec2(0., .1)) - adHere));
  } else if (adForm == ${forms.cord}) {
    float s = position.x * towShape.x;
    adHere = towAt(s) + vec3(0., position.y * towShape.z - towSag(s), 0.);
  }`],
  ['#include <begin_vertex>', 'vec3 transformed = adHere;'],
  // 한 면의 네 꼭짓점이 같은 점 하나로 재므로 답이 갈리지 않는다.
  ['#include <project_vertex>', `#include <project_vertex>
  if (adForm == ${forms.flat}) {
    vec4 adMiddle = modelViewMatrix * (instanceMatrix * vec4(0., 0., position.z, 1.));
    if ((isPerspectiveMatrix(projectionMatrix) ? -dot(transformedNormal, adMiddle.xyz) : transformedNormal.z) <= 0.) gl_Position = vec4(0., 0., 2., 1.);
  }`],
];
const fragment = [
  // 전광판의 픽셀 격자: 8cm마다 어두운 틈. 틈이 화면 픽셀 셋보다 좁아지면 고른 어둠으로 바꾸기 시작한다. 더 좁을 때까지 그리면 틈이 줄마다 끊겨 글자가 갈라져 보인다.
  // 뒷면에서는 그림의 좌우를 바꿔 읽는다. 줄에는 그림이 없다.
  ['#include <map_fragment>', `vec2 ledCell = fract(vLed), ledStep = fwidth(vLed);
  float ledGap = mix(.588 * (1. - step(.125, ledCell.x) * step(.125, ledCell.y)), .138, clamp(max(ledStep.x, ledStep.y) * 10. - .4, 0., 1.));
  float panelGrid = isArgosPicture(vArt.z) ? 0. : vLamp.z;
  vec3 adArt = adPicture(vec2(gl_FrontFacing ? vArt.x : vTurn - vArt.x, vArt.y), vArt.z) * (1. - ledGap * panelGrid);
  if (adForm == ${forms.cord}) adArt = vec3(1.);
  diffuseColor.rgb *= adArt * mix(.25, 1., vLamp.y);`],
  // 전광판 앞면은 빛을 고르게 흩는 검은 차광 갓이다. 매끈하면 기둥을 감싼 화면의 조각 하나만 햇빛에 하얗게 번쩍인다.
  ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .9, vLamp.z);'],
  // 켜진 전광판에서 읽히는 것은 스스로 내는 빛이다. 검은 갓이 햇빛을 거의 삼키므로 되비추는 빛을 줄인다. 그대로 두면 해를 받는 화면이 하얗게 덮여 글자가 안 읽힌다.
  // 줄은 빛을 받지 않고 정한 색 그대로 보인다.
  ['#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  float adShade = adForm == ${forms.cord} ? 0. : mix(1., ${louvre}, vLamp.z * vLamp.y);
  material.diffuseColor *= adShade; material.diffuseContribution *= adShade; material.specularColor *= adShade; material.specularColorBlended *= adShade; material.specularF90 *= adShade;`],
  inSun('vLamp.z * vLamp.y'),
  ['#include <emissivemap_fragment>', 'totalEmissiveRadiance *= adArt * vLamp.x;'],
];
const put = (text, changes) => changes.reduce((made, [from, to]) => made.replace(from, to), text);

/** 광고 면의 재질. `form`: 모양(`forms`), `glow`: 빛 묶음 넷의 세기, `values`: 끄는 현수막의 유니폼, 나머지는 재질의 값이다.
 * `userData` 의 `glow`, `time`, `number` 로 빛, 시각, 모든 자리의 그림 번호에 더하는 값을 바꾼다. */
export function faceMaterial({ sheets, form, glow, values, ...look }) {
  const uniforms = { ...pictureUniforms(sheets), adForm: { value: form }, adNumber: { value: 0 }, adGlow: { value: new THREE.Vector4(...glow) }, adTime: { value: 0 }, ...values };
  const material = new THREE.MeshStandardMaterial({ emissive: '#ffffff', side: THREE.DoubleSide, ...look });
  Object.assign(material.userData, { glow: uniforms.adGlow.value, time: uniforms.adTime, number: uniforms.adNumber, argos: Boolean(uniforms.argosAtlas.value) });
  // 걸린 천에만 있는 값이다.
  material.defaultAttributeValues = Object.fromEntries(['aBed0', 'aBed1', 'aBed2', 'aSway'].map(name => [name, [0, 0, 0]]));
  material.customProgramCacheKey = () => 'ad-face';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${declared}\n${hanging}\n${towing}\n${put(shader.vertexShader, vertex)}`;
    shader.fragmentShader = `uniform int adForm; varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp; flat varying float vTurn;\n${readPicture}\n${put(shader.fragmentShader, fragment)}`;
  };
  return material;
}

/** 하늘에 하나뿐인 면의 도형에 자리 하나의 값을 붙인다. 그림 번호는 `userData.number` 가 정한다. `fit`: fitOf 의 값. */
export function aloneFace(geometry, [fx, fy] = [1, 1]) {
  const column = (name, values) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(values), values.length));
  column('aPanel', [0, 0, 1, 0]); column('aFit', [fx, .5 - .5 * fx, fy, .5 - .5 * fy]);
  return geometry;
}

/** 하늘 광고의 재질이 지상 광고와 같은 셰이더를 쓰게 한다. 전차의 시선에 걸려도 옅어지지 않게 가림만 꺼 둔다. */
export function neverFaded(cover, materials) {
  if (!cover) return;
  cover.prepare(materials);
  for (const material of materials) {
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = function(shader, renderer) { compile.call(this, shader, renderer); shader.uniforms.coverOn = { value: false }; };
  }
}
