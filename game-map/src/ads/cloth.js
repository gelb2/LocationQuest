// 정본: [광고 천의 펄럭임](../../../SKY-ADS-CANON.md#광고-천의-펄럭임)
// 천의 꼭짓점을 셰이더에서 움직인다. 자바스크립트는 시각과 비행기가 지나온 길의 점만 넘기고 꼭짓점 배열은 처음 한 번만 만든다.
// 1) 비행기가 끄는 현수막과 줄: 지나온 길을 따라 휘고, 뒤로 갈수록 커지는 물결이 앞에서 뒤로 흐른다.
// 2) 건물 외벽·광장 바닥·애드벌룬의 천: 자리마다 적은 높이 아홉 개를 따라 휘고, 묶인 가장자리는 두고 가운데가 일렁인다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { ofMainEye } from '../world-real/stage-pick.js';
import { inSun, pictureUniforms, readPicture } from './art.js';
import { sagOf, tow } from './flight.js';

/** 넘기는 길의 점 수. 꼬리에서 현수막 끝까지를 고르게 나눈다. */
export const pathPoints = 26;
/** 현수막의 가로·세로 칸. */
const across = 40, down = 4, ropeParts = 8;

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

/**
 * 끄는 현수막과 줄. `sheets`: 광고 그림 배열. `number.value`에 적은 번호의 그림을 건다. 돌려준 `group`을 장면에 넣고 매 프레임 `lay(flight, seconds)`를 부른다.
 * `size`: 현수막 가로·세로(m). 앞뒤 어느 쪽에서 보아도 글자가 바로 읽힌다.
 */
export function towedBanner({ sheets, size: [length, height], emissive = .25 }) {
  // towShape: 줄 길이, 현수막 가로, 세로, 처지는 기울기. towAir: 시각(초), 비행 속도(m/s), 길 점 사이 거리(m).
  const uniforms = { towPath: { value: new Float32Array(pathPoints * 3) }, towShape: { value: new THREE.Vector4(tow.line, length, height, 0) }, towAir: { value: new THREE.Vector3(0, 0, (tow.line + length + 2) / (pathPoints - 1)) }, adNumber: { value: 0 }, ...pictureUniforms(sheets) };
  const cloth = new THREE.PlaneGeometry(1, 1, across, down).translate(.5, 0, 0), rope = new THREE.BufferGeometry();
  const paint = new THREE.MeshStandardMaterial({ name: 'Sky ad banner', emissive: '#ffffff', emissiveIntensity: emissive, roughness: .7, side: THREE.DoubleSide });
  paint.customProgramCacheKey = () => 'sky-ad-banner';
  paint.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = towing + '\nvarying vec2 vTow;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 towHere = towCloth(position.xy);
  vec3 objectNormal = normalize(cross(towCloth(position.xy + vec2(.01, 0.)) - towHere, towCloth(position.xy + vec2(0., .1)) - towHere));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = towHere;\n  vTow = uv;');
    // 뒷면에서는 그림의 좌우를 바꿔 읽는다.
    shader.fragmentShader = `${readPicture}\nuniform float adNumber; varying vec2 vTow;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', 'vec3 towArt = adPicture(vec2(gl_FrontFacing ? vTow.x : 1. - vTow.x, vTow.y), adNumber);\n  diffuseColor.rgb *= towArt;')
      .replace(...inSun())
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= towArt;');
  };
  // 줄: 꼬리에서 현수막 앞대까지 여덟 도막, 앞대의 위아래로 갈라지는 두 도막, 앞대 하나. 꼭짓점은 (꼬리에서 거리, 현수막 가운데에서 높이의 몫).
  const spots = [], bridle = tow.line - 6;
  for (let i = 0; i < ropeParts; i++) spots.push([i / ropeParts * bridle, 0], [(i + 1) / ropeParts * bridle, 0]);
  spots.push([bridle, 0], [tow.line, -.5], [bridle, 0], [tow.line, .5], [tow.line, -.5], [tow.line, .5]);
  rope.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots.flatMap(([s, v]) => [s, v, 0])), 3));
  const cord = new THREE.LineBasicMaterial({ name: 'Sky ad tow line', color: '#30353b' });
  cord.customProgramCacheKey = () => 'sky-ad-tow-line';
  cord.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = towing + '\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = towAt(position.x) + vec3(0., position.y * towShape.z - towSag(position.x), 0.);');
  };
  const banner = new THREE.Mesh(cloth, paint), line = new THREE.LineSegments(rope, cord), group = new THREE.Group();
  banner.name = 'Sky ad banner'; line.name = 'Sky ad tow line';
  for (const object of [banner, line]) { object.matrixAutoUpdate = false; group.add(object); }
  // 꼭짓점은 셰이더가 길의 점을 따라 놓는다. 두 메시가 그 길을 담은 구 하나를 함께 쓴다.
  const room = new THREE.Box3(), spot = new THREE.Vector3(), ball = cloth.boundingSphere = rope.boundingSphere = new THREE.Sphere();
  group.visible = false;
  // 건물에 가린 현수막은 본 화면에서만 빼고, 물에 비친 그림에는 남긴다(sky-stages.js 의 기체와 같다).
  let hidden = false;
  for (const mesh of [banner, line]) {
    const inView = mesh.intersectsFrustum;
    mesh.intersectsFrustum = frustum => !(hidden && ofMainEye(frustum)) && inView.call(mesh, frustum);
  }
  return {
    group, uniforms, number: uniforms.adNumber,
    /** 지나온 길의 점을 적는다. `tail`: 기체 가운데에서 꼬리까지(m). */
    lay(flight, tail, seconds) {
      const { value } = uniforms.towPath, step = uniforms.towAir.value.z;
      for (let i = 0; i < pathPoints; i++) flight.behind(tail + i * step, value, i * 3);
      uniforms.towShape.value.w = sagOf(flight.spec);
      uniforms.towAir.value.x = seconds; uniforms.towAir.value.y = flight.spec.speed;
      room.makeEmpty();
      for (let i = 0; i < pathPoints; i++) room.expandByPoint(spot.fromArray(value, i * 3));
      // 줄은 끝에서 가장 많이 처지고, 물결은 옆으로 속도의 0.0207배(1.65 × 0.0125)까지 흔들린다.
      const wave = flight.spec.speed * .021;
      room.min.set(room.min.x - wave, room.min.y - tow.line * uniforms.towShape.value.w - height / 2, room.min.z - wave);
      room.max.set(room.max.x + wave, room.max.y + height / 2, room.max.z + wave);
      room.getBoundingSphere(ball);
    },
    /** 이 장의 카메라에서 현수막과 줄이 건물에 가렸는지 잰다. `lay` 다음에 부른다. `speed` 는 m/초다. */
    look(camera, speed) { const { min, max } = room; hidden = coveredByBuildings(camera, min.x, min.y, min.z, max.x, max.y, max.z, speed); },
    /** 물결을 뺀 현수막의 앞 끝과 뒤 끝 가운데 [x, y, z, x, y, z]. 노출 판정이 쓴다. */
    ends(flight, tail, out) {
      flight.behind(tail + tow.line, out, 0);
      flight.behind(tail + tow.line + length, out, 3);
      out[1] -= tow.line * sagOf(flight.spec); out[4] -= tow.line * sagOf(flight.spec);
      return out;
    },
    dispose() { cloth.dispose(); rope.dispose(); paint.dispose(); cord.dispose(); },
  };
}

/** 자리에 거는 천의 판. 가로 16칸, 세로 12칸. */
export const clothGeometry = () => new THREE.PlaneGeometry(1, 1, 16, 12);
/**
 * 자리에 거는 천의 꼭짓점 셰이더. `aBed0..2`: 아랫줄·가운뎃줄·윗줄의 높이 셋씩(판 앞쪽으로 m), `aSway`: 흔들리는 폭(m), 물결의 차례, 양옆이 풀려 있는가(위아래는 살에 묶인다).
 */
export const hanging = {
  declare: `attribute vec3 aBed0, aBed1, aBed2, aSway; uniform float adTime;
float hangAt(vec2 at, vec2 metres) {
  vec3 row = at.y < .5 ? mix(aBed0, aBed1, at.y * 2.) : mix(aBed1, aBed2, at.y * 2. - 1.);
  float bed = at.x < .5 ? mix(row.x, row.y, at.x * 2.) : mix(row.y, row.z, at.x * 2. - 1.);
  float hold = smoothstep(0., .2, at.y) * smoothstep(0., .2, 1. - at.y) * mix(smoothstep(0., .25, at.x) * smoothstep(0., .25, 1. - at.x), 1., aSway.z);
  vec2 p = at * metres;
  return bed + aSway.x * hold * (.6 * sin(p.y * .9 + p.x * .35 - adTime * 1.6 + aSway.y) + .4 * sin(p.x * 1.1 - adTime * 2.3 + aSway.y * 2.));
}`,
  normal: `vec2 hangSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  float hangHere = hangAt(uv, hangSize);
  vec3 objectNormal = normalize(vec3(-(hangAt(uv + vec2(.01, 0.), hangSize) - hangHere) / .01, -(hangAt(uv + vec2(0., .01), hangSize) - hangHere) / .01, 1.));`,
  begin: 'vec3 transformed = position + vec3(0., 0., hangHere);',
};
