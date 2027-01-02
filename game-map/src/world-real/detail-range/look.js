// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 거친 정도, 금속, 하늘이 비치는 세기, 내는 빛을 재질이 아니라 꼭짓점이나 인스턴스마다 읽는 칠. 여러 부품이 한 재질이면 드로우콜도 하나다.
import * as THREE from 'three';
import { amber, green, red, signalAt } from '../../mapped/signal-clock.js';
import { patchMaterial } from '../lod.js';

/** 밤에 가게 간판이 제 색으로 내는 빛의 몫. */
export const signGlow = .55;
/** 내는 빛의 번호. 0 은 빛나지 않는다. 등은 밤의 밝기를 따르고 신호등은 신호의 시계를 따른다. 간판(`sign`)은 바탕색으로 빛난다. `own` 은 제 색으로, `warm` 은 방 안의 불빛으로 빛나고 세기를 상자마다 적는다(`power`).
 * `red`·`amber`·`green` 은 차가 보는 불, `pedRed`·`pedGreen` 은 사람이 보는 불, `head` 는 불 하나로 지금 색을 보이는 먼 신호등이다. */
export const glows = { lamp: 1, lampFar: 2, red: 3, green: 4, shelter: 5, sign: 6, own: 7, warm: 8, amber: 9, pedRed: 10, pedGreen: 11, head: 12 };
/** 상자마다 적는 세기의 가장 큰 값과, 방 안 불빛의 색(parts.js 의 창). */
export const mostPower = 8, roomLight = [1, .7, .36];
const lights = [['#000000', 0], ['#ffdf9a', 4], ['#ffdf9a', 2], ['#d8352c', .15], ['#25b35c', .9], ['#f4f1e4', 3.4], ['#ffffff', signGlow], ['#ffffff', mostPower]].map(([hex, power]) => new THREE.Color(hex).multiplyScalar(power)).concat(new THREE.Color().setRGB(...roomLight).multiplyScalar(mostPower),
  [['#f0a428', .7], ['#d8352c', .15], ['#25b35c', .9], ['#000000', 0]].map(([hex, power]) => new THREE.Color(hex).multiplyScalar(power)));

/** 축마다 켜진 차량 신호(빨강, 노랑, 초록). 신호등을 그리는 모든 재질이 함께 읽는다. */
export const signalOn = { value: [new THREE.Vector3(), new THREE.Vector3()] };
const shownLights = [-1, -1];
/** `seconds` 의 신호를 재질에 적는다. 불이 바뀔 때만 적는다. */
export function tickSignals(seconds) {
  for (let axis = 0; axis < 2; axis++) {
    const light = signalAt(seconds, axis);
    if (light === shownLights[axis]) continue;
    shownLights[axis] = light;
    signalOn.value[axis].set(light === red ? 1 : 0, light === amber ? 1 : 0, light === green ? 1 : 0);
  }
}
tickSignals(0);

/** 축은 인스턴스가 바라보는 쪽(`toRoad`)으로 고른다(signal-clock.js 의 `axisOf`). 꺼진 불은 어둡게 두고 빛을 내지 않는다. */
const signals = `
      int boxCode = int(boxFinish.w * 255. + .5);
      if (boxCode == ${glows.red} || boxCode == ${glows.green} || boxCode >= ${glows.amber}) {
        vec3 on = vec3(0., 0., 1.);
#ifdef USE_INSTANCING
        on = signalOn[abs(instanceMatrix[2].x) > abs(instanceMatrix[2].z) ? 1 : 0];
#endif
        float lit = boxCode == ${glows.red} ? on.x : boxCode == ${glows.amber} ? on.y : boxCode == ${glows.green} ? on.z : boxCode == ${glows.pedGreen} ? on.x : boxCode == ${glows.pedRed} ? 1. - on.x : 1.;
        if (boxCode == ${glows.head}) boxGlow = boxLights[on.x > .5 ? ${glows.red} : on.y > .5 ? ${glows.amber} : ${glows.green}];
        if (lit < .5) boxGlow = vec3(0.);
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
        if (lit < .5) vColor.rgb *= .18;
        if (boxCode == ${glows.head}) vColor.rgb = boxGlow / max(max(boxGlow.r, boxGlow.g), max(boxGlow.b, .001)) * .6;
#endif
      }`;
/** 가로등의 밝기를 따르는 번호와 실내의 불을 따르는 번호. */
const street = new Set([glows.lamp, glows.lampFar, glows.sign]), indoor = new Set([glows.shelter, glows.own, glows.warm]);
const byte = value => Math.round(Math.min(1, Math.max(0, value)) * 255);

/** 꼭짓점이나 인스턴스에 적는 네 바이트. `env` 는 하늘이 비치는 세기다(자동차 도장 1.5). */
export const finishOf = ({ rough = .8, metal = 0, glow = 0, env = 1 } = {}) => [byte(rough), byte(metal), byte(env / 2), glow];

/** 재질이 `boxFinish` 를 읽게 한다. `shape` 는 꼭짓점 셰이더에 더할 글, `lean` 은 면의 방향을 고칠 글, `power` 는 세기를 적은 값의 이름이다. */
export function readFinish(material, key, { declare = '', shape = '', lean = '', power = '1.' } = {}) {
  const glow = { value: lights.map(() => new THREE.Color(0)) };
  patchMaterial(material, key, shader => {
    shader.uniforms.boxLights = glow;
    shader.uniforms.signalOn = signalOn;
    shader.vertexShader = `attribute vec4 boxFinish; ${declare} uniform vec3 boxLights[${lights.length}], signalOn[2]; varying vec3 boxLook, boxGlow;\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${shape}
      boxLook = vec3(boxFinish.xy, boxFinish.z * 2.);
      boxGlow = boxLights[int(boxFinish.w * 255. + .5)];
#ifdef USE_INSTANCING_COLOR
      if (boxFinish.w * 255. > ${glows.sign - .5} && boxFinish.w * 255. < ${glows.own + .5}) boxGlow *= vColor.rgb;
#endif
      if (boxFinish.w * 255. > ${glows.own - .5} && boxFinish.w * 255. < ${glows.warm + .5}) boxGlow *= ${power};${signals}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n      ${lean}`);
    // 하늘이 비치는 세기는 재질의 균일 값이라, 그것을 읽는 자리마다 적힌 값을 곱한다.
    shader.fragmentShader = 'varying vec3 boxLook, boxGlow;\n' + shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('envMapIntensity', '(envMapIntensity * boxLook.z)'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = boxLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = boxLook.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += boxGlow;');
  });
  /** `level` 은 가로등이, `inside` 는 정류장의 등이 켜진 정도다. */
  const light = (level, inside = level) => lights.forEach((full, i) => glow.value[i].copy(full).multiplyScalar(street.has(i) ? level : indoor.has(i) ? inside : 1));
  light(0);
  return { light, glow };
}

/** 가로등, 신호등, 울타리가 함께 쓰는 재질. `userData.light(정도)` 로 켜고 끈다. */
export function fixturePaint(name) {
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, side: THREE.DoubleSide });
  Object.assign(material.userData, readFinish(material, 'street-fixtures'));
  return material;
}

/** 부품 하나에 색과 칠을 적는다. 이렇게 적은 부품은 하나로 합칠 수 있다. */
export function painted(geometry, hex, finish) {
  const { count } = geometry.attributes.position, { r, g, b } = new THREE.Color(hex), colors = new Float32Array(count * 3), finishes = new Uint8Array(count * 4), look = finishOf(finish);
  for (let i = 0; i < count; i++) { colors.set([r, g, b], i * 3); finishes.set(look, i * 4); }
  geometry.deleteAttribute('uv');
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('boxFinish', new THREE.BufferAttribute(finishes, 4, true));
  return geometry;
}
