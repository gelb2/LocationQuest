// 정본: [공용 값 묶음](../../../design/RENDERING-STRATEGY-CANON.md#공용-값-묶음)
import * as THREE from 'three';

/** 묶음에 담는 점광의 수. */
export const lampSlots = 8;
/** 전투가 켜는 점광의 수: 전차의 포구 화염 셋과 방해등, 적의 포구 화염. */
export const battleLamps = 5;
const samples = 5, few = 3;

// 자리는 std140 규칙으로 센 실수 번호다. 아래 선언의 순서와 같다.
const at = { view: 0, eye: 16, shadow: 20, lamps: 36, aim: 36 + lampSlots * 8 };
at.coverNow = at.aim + 4;
at.coverEye = at.coverNow + 4;
at.coverAim = at.coverEye + samples * 4;
at.coverFew = at.coverAim + samples * 4;
at.coverLevels = at.coverFew + few * 4;
export const frameFloats = at.coverLevels + few * 4;

const block = `
#if defined( FRAME_VALUES ) && defined( FRAME_SURFACE )
	#define FRAME_SHARED
	layout( std140 ) uniform FrameValues {
		highp mat4 frameView;
		highp vec3 frameEye;
		highp mat4 frameShadow;
		highp vec4 frameLamps[ ${lampSlots * 2} ];
		highp vec3 drawAim;
		highp float drawEnd;
		highp vec3 coverNow;
		highp float coverRadius2;
		highp vec3 coverEye[ ${samples} ];
		highp vec3 coverAim[ ${samples} ];
		highp vec4 coverFew[ ${few} ];
		highp vec4 coverLevels[ ${few} ];
	};
	#define viewMatrix frameView
	#define cameraPosition frameEye
#endif
`;

const swap = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`three ${THREE.REVISION}: 공용 값을 넣을 부분을 찾지 못했습니다: ${from}`);
  return text.replace(from, to);
};

const chunks = THREE.ShaderChunk;
chunks.common += block;
chunks.shadowmap_pars_vertex = swap(chunks.shadowmap_pars_vertex, 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];', `#ifndef FRAME_SHARED
			uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		#endif`);
chunks.shadowmap_vertex = swap(chunks.shadowmap_vertex, 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;', `#ifdef FRAME_SHARED
				vDirectionalShadowCoord[ i ] = frameShadow * shadowWorldPosition;
			#else
				vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
			#endif`);
chunks.lights_pars_begin = swap(chunks.lights_pars_begin, 'uniform PointLight pointLights[ NUM_POINT_LIGHTS ];', `#ifndef FRAME_SHARED
		uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	#endif`);
chunks.lights_fragment_begin = swap(chunks.lights_fragment_begin, 'pointLight = pointLights[ i ];', `#ifdef FRAME_SHARED
			pointLight.position = frameLamps[ UNROLLED_LOOP_INDEX * 2 ].xyz;
			pointLight.distance = frameLamps[ UNROLLED_LOOP_INDEX * 2 ].w;
			pointLight.color = frameLamps[ UNROLLED_LOOP_INDEX * 2 + 1 ].xyz;
			pointLight.decay = frameLamps[ UNROLLED_LOOP_INDEX * 2 + 1 ].w;
		#else
			pointLight = pointLights[ i ];
		#endif`);
// 깊이와 그림자 재질은 그림자 카메라의 값을 따로 받는다. 화면에 색을 내는 재질만 묶음을 읽는다.
for (const name of ['standard', 'physical', 'lambert', 'basic']) for (const stage of ['vertexShader', 'fragmentShader']) THREE.ShaderLib[name][stage] = '#define FRAME_SURFACE\n' + THREE.ShaderLib[name][stage];

/** 묶음이 있으면 그 값을 읽고 없으면 따로 받는 선언. `#include <common>` 뒤에 둔다. */
export const orShared = declarations => `#include <common>\n#ifndef FRAME_SHARED\n${declarations}\n#endif\n`;

const lamps = new Set();
let given = {};
/** 점광과 그림자를 던지는 해는 만든 곳에서 등록한다. */
export function frameLight(light) { lamps.add(light); return light; }
export function forgetLight(light) { lamps.delete(light); }
/** 그림마다 읽을 값의 자리. `{ value }` 를 그대로 받아 그릴 때 읽는다. */
export function giveFrame(values) { given = { ...given, ...values }; }

const color = new THREE.Color(), place = new THREE.Vector3();
function shown(light, scene, camera) {
  if (!light.layers.test(camera.layers)) return false;
  let node = light;
  while (node !== scene) { if (!node?.visible) return false; node = node.parent; }
  return true;
}
const stands = (light, scene) => { for (let node = light; node !== scene; node = node.parent) if (!node?.visible) return false; return true; };
/** 전투의 점광이 꺼진 동안 그 자리를 채우는 세기 0의 점광. three.js는 점광의 수를 셰이더의 열쇠에 넣는다. 수가 늘 같아야 탐색과 전투가 셰이더 한 벌을 나눠 쓴다. 세기가 0이면 표면의 빛을 계산하지 않는다(surface-light.js). */
export function restingLamps(scene, count = battleLamps) {
  const group = new THREE.Group();
  function lit() {
    let on = 0;
    for (const light of lamps) if (light.isPointLight && stands(light, scene)) on++;
    return on;
  }
  for (let i = 0; i < count; i++) {
    const seat = new THREE.Group(), lamp = new THREE.PointLight('#000', 0);
    Object.defineProperty(seat, 'visible', { get: () => i >= lit(), set() {} });
    group.add(seat.add(lamp));
  }
  scene.add(group);
  return { dispose() { group.removeFromParent(); for (const seat of group.children) seat.children[0].dispose(); } };
}
const put = (out, from, { x, y, z }) => { out[from] = x; out[from + 1] = y; out[from + 2] = z; };

/** `camera` 로 `scene` 을 그릴 때의 값을 `out` 에 적는다. */
export function writeFrame(out, scene, camera) {
  const view = camera.matrixWorldInverse, world = camera.matrixWorld.elements;
  out.set(view.elements, at.view);
  out[at.eye] = world[12]; out[at.eye + 1] = world[13]; out[at.eye + 2] = world[14];
  let lamp = 0;
  for (const light of lamps) {
    if (!shown(light, scene, camera)) continue;
    if (light.isDirectionalLight) { if (light.castShadow) out.set(light.shadow.matrix.elements, at.shadow); continue; }
    if (lamp === lampSlots) throw new Error('점광이 공용 값의 자리보다 많습니다');
    const from = at.lamps + lamp++ * 8;
    put(out, from, place.setFromMatrixPosition(light.matrixWorld).applyMatrix4(view));
    out[from + 3] = light.distance;
    color.copy(light.color).multiplyScalar(light.intensity);
    out[from + 4] = color.r; out[from + 5] = color.g; out[from + 6] = color.b;
    out[from + 7] = light.decay;
  }
  out.fill(0, at.lamps + lamp * 8, at.aim);
  const { drawAim, drawEnd, coverNow, coverRadius2, coverEye, coverAim, coverFew, coverLevels } = given;
  if (drawAim) { put(out, at.aim, drawAim.value); out[at.aim + 3] = drawEnd.value; }
  if (coverNow) {
    put(out, at.coverNow, coverNow.value);
    out[at.coverNow + 3] = coverRadius2.value;
    for (let i = 0; i < samples; i++) { put(out, at.coverEye + i * 4, coverEye.value[i]); put(out, at.coverAim + i * 4, coverAim.value[i]); }
    for (let i = 0; i < few; i++) { coverFew.value[i].toArray(out, at.coverFew + i * 4); coverLevels.value[i].toArray(out, at.coverLevels + i * 4); }
  }
  return out;
}

/**
 * 모든 재질이 함께 쓰는 값(카메라, 점광, 해의 그림자, 그리는 끝, 옅어지는 건물)을 그림마다 한 번만 올린다.
 * three.js 는 셰이더를 바꿀 때마다 같은 값을 다시 올린다.
 */
export function shareFrame(renderer, turns = 24) {
  const gl = renderer.getContext(), { render, renderBufferDirect } = renderer, source = gl.shaderSource, out = new Float32Array(frameFloats);
  // GPU 가 읽고 있는 버퍼를 고치면 Safari 는 앞 그림이 끝날 때까지 멈춘다. 여러 개를 돌려 쓴다.
  const buffers = Array.from({ length: turns }, () => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, out.byteLength, gl.DYNAMIC_DRAW);
    return buffer;
  });
  let turn = 0, scene, camera, due = false;
  // 셰이더의 묶음은 따로 정하지 않으면 0번 자리를 읽는다. 이 화면에서 묶음은 하나뿐이다.
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffers[0]);
  gl.shaderSource = (shader, text) => source.call(gl, shader, text.replace('#version 300 es\n', '#version 300 es\n#define FRAME_VALUES\n'));
  renderer.render = (from, eye) => {
    const outer = scene, seen = camera;
    scene = from; camera = eye; due = true;
    try { render.call(renderer, from, eye); } finally {
      scene = outer; camera = seen;
      // 그림 안에서 다른 그림(거울, 그림자)을 그렸으면 바깥 그림의 값을 다시 올린다.
      due = Boolean(outer);
    }
  };
  renderer.renderBufferDirect = (eye, from, geometry, material, object, group) => {
    // 그림자는 `from` 이 비어 있다. 색을 내는 첫 물체에서 올린다. 해의 그림자 행렬은 그때 정해져 있다.
    if (due && from) {
      due = false;
      turn = (turn + 1) % turns;
      writeFrame(out, scene, camera);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffers[turn]);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, out);
    }
    renderBufferDirect(eye, from, geometry, material, object, group);
  };
  return { dispose() { for (const buffer of buffers) gl.deleteBuffer(buffer); Object.assign(renderer, { render, renderBufferDirect }); gl.shaderSource = source; } };
}
