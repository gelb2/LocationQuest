// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// 한 묶음의 모형 여덟 개, 배기 불꽃과 명중 불꽃, 지나간 자리의 연기를 그린다. 셋이 같은 시간을 쓴다. 불꽃과 연기는 줄기마다 골라 보이는 것만 보낸다. 모형은 거리 단계마다 묶고 먼 것은 그림판이 맡는다(salvo-body.js).
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';
import { rules, screenDither } from '../world-real/lod.js';
import { stageGlsl, stages, view } from '../render/effect-view.js';
import { seeRim } from '../render/puff-rim.js';
import { arch as lift, long, missileBodies, pathAt } from './salvo-body.js';
import { sheet } from './salvo-paint.js';

export const streaks = 8;
const crowns = 3, firstBurst = streaks - crowns;
const petals = 16, strips = streaks + crowns * petals, segments = 18;
export const travel = 1, interval = .105, spread = .52, finish = travel + (streaks - 1) * interval + spread;
// 연기 한 줄기의 마디 수와 한 자리의 연기가 남는 시간(초). 마지막 자리가 흩어지면 칸을 돌려준다.
const bends = 72, linger = 3.4;
export const cleared = travel + (streaks - 1) * interval + linger;
// 몸 가운데에서 노즐까지의 거리(m)
const stern = long * .462;
/** 아직 터지지 않은 불꽃 줄의 시작 시각(초). 어느 발동의 시각도 여기에 닿지 않는다. */
const unlit = 1e9;
/** 결을 읽지 않는 가는 연기가 쓰는 결의 값. 덮는 넓이가 결을 읽은 그림과 같아지는 값이다. */
const mean = .57;
/** 줄기의 두 끝에서 활처럼 솟고, 바람에 밀리고, 넓어진 연기와 퍼지는 불꽃까지 닿는 거리(m): 옆, 아래, 위. */
const spans = { side: 18, below: 9, above: 13 };
/** 들어오는 미사일의 가장 큰 빠르기(m/초). 내리꽂는 끝에서 372m/초다. */
const fastest = 380 / travel;
const bandPath = `
attribute vec4 origin, tip;
uniform float age;
vec3 bandPosition(float u, float arch) {
  vec3 p = mix(origin.xyz, tip.xyz, u);
  p.y += arch * (4. * u * (1. - u));
  return p;
}
vec3 tangentAt(float u, float arch) {
  return tip.xyz - origin.xyz + vec3(0., arch * (4. - 8. * u), 0.);
}`;
const modelVertex = `
${bandPath}
attribute float share;
flat varying float shown;
varying vec2 tex;
varying vec3 face, eye;
varying float back;
void main() {
  float u = (age - origin.w) / ${travel.toFixed(2)};
  shown = share;
  // tip.w 가 음수면 길의 1 + tip.w 에서 건물에 막혀 멈춘다.
  if (u < 0. || u >= 1. + min(0., tip.w)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 along = normalize(tangentAt(u, ${lift.toFixed(1)}));
  vec3 across = normalize(cross(vec3(0., 1., 0.), along));
  // 날개를 조금씩 기울이며 들어온다.
  float lean = .34 * sin(origin.w * 23. + u * 3.4), c = cos(lean), s = sin(lean);
  vec3 up = cross(along, across);
  mat3 pose = mat3(across * c + up * s, up * c - across * s, along);
  vec3 p = bandPosition(u, ${lift.toFixed(1)}) + pose * (position * ${long.toFixed(1)});
  face = pose * normal;
  tex = uv;
  back = position.z;
  eye = cameraPosition - p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const at = value => (value / sheet.size).toFixed(4);
const modelFragment = `
flat varying float shown;
${screenDither}
uniform sampler2D paint;
uniform float day;
uniform vec3 sun;
varying vec2 tex;
varying vec3 face, eye;
varying float back;
void main() {
  // 단계를 바꾸는 동안 두 단계가 화면의 점을 나눠 그린다. 음수는 나가는 단계다.
  if (shown < 0. ? screenDither() < -shown : shown < 1. && screenDither() >= shown) discard;
  vec3 base = texture2D(paint, tex).rgb;
  vec2 fire = step(vec2(${at(sheet.fire[0] - 4)}, 1. - ${at(sheet.fire[1] + sheet.fire[3] + 4)}), tex) * step(tex, vec2(${at(sheet.fire[0] + sheet.fire[2] + 4)}, 1. - ${at(sheet.fire[1] - 4)}));
  if (fire.x * fire.y > .5) { gl_FragColor = vec4(base * 3.2, 1.); return; }
  vec3 n = normalize(face), look = normalize(eye);
  float lit = max(dot(n, sun), 0.), sky = .5 + .5 * n.y;
  float gloss = pow(max(dot(n, normalize(sun + look)), 0.), 42.);
  float rim = pow(1. - clamp(dot(n, look), 0., 1.), 3.);
  // 하늘빛은 위에서, 땅에 되비친 빛은 아래에서 온다.
  vec3 around = mix(vec3(.3, .27, .23), vec3(.5, .6, .74), sky);
  vec3 light = around * (.3 + .6 * day) + vec3(1.18, 1.09, .95) * lit * day;
  vec3 color = base * light + vec3(1., .95, .84) * gloss * .85 * day + mix(vec3(.2, .25, .32), vec3(.5, .62, .78), sky) * rim * (.22 + .5 * day);
  // 꼬리 쪽 면에 배기 불빛이 비친다.
  color += vec3(1.5, .52, .13) * base * (1. - smoothstep(-.46, -.16, back)) * (.5 + .5 * (1. - smoothstep(-.8, .2, n.y)));
  gl_FragColor = vec4(color, 1.);
}`;
const vertexShader = `
${bandPath}
varying vec2 at;
varying float faint, spark, frame;
void main() {
  spark = max(0., tip.w);
  float stop = 1. + min(0., tip.w);
  frame = floor(origin.w / ${interval} + .5);
  float duration = mix(${travel.toFixed(2)}, ${spread}, spark);
  float time = (age - origin.w) / duration, reach = max(1., length(tip.xyz - origin.xyz));
  if (time < 0. || time >= mix(stop, 1.48, spark)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // 배기 불꽃은 노즐에서 나와 21m 안에서 사그라든다. 불꽃 줄기는 명중 자리에서 퍼진다.
  float flicker = 1. + .16 * sin(age * 91. + frame * 2.1) + .1 * sin(age * 173. + frame);
  // 처음에는 낮은 활 모양으로 들어오고 불꽃은 둥글게 부풀어 오른다.
  float arch = mix(${lift.toFixed(1)}, 11., spark);
  // 노즐은 몸 가운데에서 m 로 떨어져 있어, 그 자리의 빠르기로 길의 몫을 셈한다.
  float nozzle = ${stern.toFixed(2)} / max(1., length(tangentAt(clamp(time, 0., 1.), arch)));
  float length1 = mix(21. * flicker / reach, .48, spark), first = mix(nozzle, 0., spark);
  float u = clamp(time - first - position.y * length1, 0., 1.);
  vec3 p = bandPosition(u, arch);
  vec3 slope = tangentAt(u, arch);
  vec4 view = viewMatrix * vec4(p, 1.);
  vec3 d = mat3(viewMatrix) * slope;
  vec2 tangent = d.xy * -view.z + view.xy * d.z;
  vec2 side = vec2(-tangent.y, tangent.x) / max(.0001, length(tangent));
  float thickness = mix(.62 + .5 * sin(min(1., position.y * 3.) * 1.57) - .7 * position.y, .52 * (1. - .7 * position.y), spark);
  view.xy += side * position.x * thickness;
  at = position.xy;
  faint = spark > .5 ? smoothstep(0., .04, time) * (1. - smoothstep(1., 1.48, time)) : step(.0, time) * (1. - step(1., time));
  gl_Position = projectionMatrix * view;
}`;
const fragmentShader = `
varying vec2 at;
varying float faint, spark, frame;
void main() {
  // 데스크톱은 화소마다 네 점을 찍는다. 얇게 접힌 띠의 가장자리 화소에는 띠 밖으로 늘여 셈한 값이 들어와, 묶지 않으면 식은 불꽃 자리에서 밝기가 만 배로 튄다.
  float x = min(1., abs(at.x)), along = clamp(at.y, 0., 1.);
  float head = 1. - smoothstep(.03, .13, along);
  float core = 1. - smoothstep(.03, .24 + .16 * head, x);
  float halo = (1. - x) * (1. - x);
  float fade = faint * (1. - along);
  if (spark > .5) {
    vec3 light = mix(vec3(1., .25, .05), vec3(2.7, 2.5, 1.7), head + .35 * core * (1. - head));
    float a = min(1., halo * .8 + core * .7) * fade;
    gl_FragColor = vec4(mix(vec3(1., .19, .025), light, core) * a, a);
    return;
  }
  // 노즐 바로 뒤는 희고, 뒤로 갈수록 주황에서 붉은빛으로 식는다. 겹친 마디는 배기의 충격파다.
  float hot = exp(-along * 5.), knots = .5 + .5 * cos(along * 46.) * exp(-along * 7.);
  vec3 color = mix(vec3(1.7, .3, .03), vec3(3.2, 1.75, .62), hot * (.35 + .65 * core)) * (.75 + .5 * knots);
  float a = (halo * .55 + core * .85) * fade * fade;
  gl_FragColor = vec4(color * a, a * .35);
}`;
// 연기. 지나간 길 전체를 잇는 띠 하나다. 자리마다 미사일이 지난 시각부터 나이를 먹어 넓어지고, 바람에 휘며, 결대로 뜯겨 사라진다.
const smokeVertex = `
${bandPath}
uniform vec3 sun;
uniform float tall;
varying vec2 at, grain, stage;
varying vec3 ray;
varying float old, wide, thick, seed, rest;
${stageGlsl}
void main() {
  float row = floor(origin.w / ${interval} + .5), reach = max(1., length(tip.xyz - origin.xyz)), stop = 1. + min(0., tip.w);
  float time = (age - origin.w) / ${travel.toFixed(2)}, gap = ${stern.toFixed(2)} / max(1., length(tangentAt(clamp(time, 0., stop), ${lift.toFixed(1)})));
  seed = fract(sin(row * 12.9898 + 4.1) * 43758.5453);
  // 아직 지나지 않은 자리는 노즐에 접어 둔다. 띠의 끝이 늘 노즐에 붙는다.
  float head = time - gap, u = min(position.y, clamp(head, 0., max(0., stop - gap)));
  if (head <= 0. || age - origin.w >= ${(travel + linger).toFixed(2)}) { gl_Position = vec4(2., 2., 2., 1.); return; }
  old = max(0., age - origin.w - ${travel.toFixed(2)} * (u + gap));
  float along = u * reach;
  vec3 p = bandPosition(u, ${lift.toFixed(1)}), way = normalize(tangentAt(u, ${lift.toFixed(1)}));
  vec3 across = normalize(cross(vec3(0., 1., 0.), way)), up = cross(way, across);
  float loose = 1. - exp(-.9 * old);
  // 휘어짐은 뒤로 갈수록 커진다. 마디마다 다른 물결 셋을 겹쳐 되풀이가 보이지 않게 한다.
  p += across * loose * (1.7 * sin(along * .11 + seed * 40.) + 1.1 * sin(along * .23 - age * .8 + seed * 17.));
  p += up * loose * (1.3 * sin(along * .15 + seed * 23. + age * .5) + .8 * sin(along * .31 + seed * 9.));
  p += vec3(1.5, .55, .8) * old * old / (1. + .55 * old);
  rest = max(0., stop - gap - u) * reach;
  wide = (.7 + 5.6 * (1. - exp(-.95 * old))) * (1. + .22 * loose * sin(along * .19 + seed * 31.));
  vec4 view = viewMatrix * vec4(p, 1.);
  stage = stageAt(wide * 2., view.xyz);
  vec3 d = mat3(viewMatrix) * way;
  vec2 tangent = d.xy * -view.z + view.xy * d.z;
  vec2 side = vec2(-tangent.y, tangent.x) / max(.0001, length(tangent));
  view.xy += side * position.x * wide;
  at = vec2(along, position.x);
  grain = vec2(along - old * 2.4, position.x * wide);
  vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz);
  ray = vec3(dot(toSun.xy, vec2(side.y, -side.x)), dot(toSun.xy, side), toSun.z);
  // 줄기를 끝에서 똑바로 보면 옆으로 편 띠가 부챗살처럼 겹친다. 그 마디는 옅게 한다.
  float aside = length(cross(d, normalize(view.xyz)));
  thick = smoothstep(0., .09, position.y) * smoothstep(8., 26., -view.z) * step(.001, head) * smoothstep(.05, .45, aside);
  gl_Position = projectionMatrix * view;
}`;
const smokeFragment = `
uniform sampler2D noise;
uniform float day;
varying vec2 at, grain, stage;
varying vec3 ray;
varying float old, wide, thick, seed, rest;
float lumps(vec2 p) { return texture2D(noise, p / 47. + seed).r * .68 + texture2D(noise, p / 23. - seed).g * .32; }
void main() {
  float worn = max(0., old) / ${linger.toFixed(1)}, slow = worn * worn;
  if (worn >= 1.) discard;
  // 가는 줄기는 굵은 결과 잔결을 한 번에 읽고, 더 가늘면 결의 평균만 쓴다. 두 그림은 여유 안에서 섞인다.
  float here = ${mean.toFixed(3)}, often = min(1., stage.x);
  float fold = here;
  vec2 p = grain;
  if (stage.y > 0. && often < 1.) { vec3 once = texture2D(noise, grain / 47. + seed).rgb; here = mix(here, once.r * .68 + once.b * .32, min(1., stage.y)); }
  if (often > 0.) {
    // 식을수록 결을 더 크게 휘어 덩어리가 실오라기로 풀린다.
    vec2 curl = texture2D(noise, grain / 61. - seed).rg - .5;
    p += vec2(curl.y, -curl.x) * (2. + 9. * worn);
    fold = lumps(p);
    here = mix(here, fold, often);
  }
  // 결의 높낮이가 가장자리를 밀고 당겨 뭉게뭉게한 윤곽을 만든다.
  // 다 지난 줄기의 끝도 같은 결로 둥글게 닫는다.
  float loose = 1. - exp(-1.6 * old), cap = max(0., 1. - rest / max(.1, wide * 1.5)) * smoothstep(0., .2, old);
  float edge = length(vec2(at.y, cap)) + (.5 - here) * (.25 + .95 * loose);
  float body = 1. - smoothstep(.3 - .3 * loose, .95, edge);
  // 얇은 가장자리부터 사라지고 두꺼운 가운데가 가장 늦게 풀린다.
  float full = body * (.45 + .9 * here), torn = smoothstep(worn * .45, worn * .45 + .6 + .9 * worn, full + .12);
  float a = body * torn * thick * (1. - slow) * mix(.94, .78, loose);
  if (a < .006) discard;
  // 원통의 둥근 면에 결의 기울기를 더해 빛을 받는다.
  float rise = 1. + 1.6 * loose * (1. - worn);
  vec2 slope = vec2(0.);
  if (often > 0.) slope = vec2(fold - lumps(p + vec2(1.6, 0.)), fold - lumps(p + vec2(0., 1.6))) * often;
  vec3 n = normalize(vec3(slope.x * 2.1 * rise, at.y * .9 + slope.y * 2.1 * rise, sqrt(max(.08, 1. - at.y * at.y))));
  float lit = smoothstep(-.9, 1.1, dot(n, ray));
  vec3 color = vec3(.82, .83, .85) * mix(vec3(.3, .34, .42), vec3(1.3, 1.22, 1.08), lit) * mix(.72, 1.08, smoothstep(.2, .75, here)) * day * (.55 + .45 * day);
  // 막 나온 연기는 배기 불빛을 받는다.
  color += vec3(1.7, .62, .16) * exp(-max(0., old) * 8.) * (.35 + .65 * here);
  gl_FragColor = vec4(color * a, a);
}`;
const layered = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };

/** 폭 -1~1, 길이 0~1 의 띠. 앞의 두 줄에서 다음 두 줄로 잇는다. */
function strip(count) {
  const geometry = new T.BufferGeometry(), corners = [], faces = [];
  for (let i = 0; i <= count; i++) {
    const j = 2 * i, along = i / count;
    corners.push(-1, along, 0, 1, along, 0);
    if (i) faces.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  geometry.setIndex(faces);
  geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
  return geometry;
}
/** 줄기 `i` 의 길에서 `u0`~`u1` 까지를 담고 `side`, `below`, `above` m 넓힌 네모를 적는다. 길은 `arch` m 솟는다. */
function pathBox(box, { array: from }, { array: to }, i, u0, u1, arch, side, below, above) {
  for (let k = 0; k < 3; k++) {
    const a = from[i * 4 + k], span = to[i * 4 + k] - a, rise = k === 1 ? arch * 4 : 0, p = a + span * u0 + rise * u0 * (1 - u0), q = a + span * u1 + rise * u1 * (1 - u1);
    box[k] = Math.min(p, q) - (k === 1 ? below : side); box[k + 3] = Math.max(p, q) + (k === 1 ? above : side);
  }
  // 가운데가 두 끝보다 높이 솟는다.
  if (u0 < .5 && u1 > .5) box[4] = Math.max(box[4], (from[i * 4 + 1] + to[i * 4 + 1]) / 2 + arch + above);
  return true;
}
const lengthOf = ({ array: from }, { array: to }, i) => Math.max(1, Math.hypot(to[i * 4] - from[i * 4], to[i * 4 + 1] - from[i * 4 + 1], to[i * 4 + 2] - from[i * 4 + 2]));
/** 줄기 `i` 가 `u` 에서 멈추기까지의 몫. 건물에 막힌 줄기만 1보다 작다. */
const stopOf = ({ array: to }, i) => 1 + Math.min(0, to[i * 4 + 3]);
/** 줄기 `i` 의 `u` 에서 길의 접선 길이(m). tangentAt 과 같다. */
function speed({ array: from }, { array: to }, i, u, arch = lift) {
  const k = i * 4;
  return Math.max(1, Math.hypot(to[k] - from[k], to[k + 1] - from[k + 1] + arch * (4 - 8 * u), to[k + 2] - from[k + 2]));
}
/** 몸 가운데와 노즐 사이의 길의 몫. `time` 은 떠난 뒤의 길의 몫이다. */
const gapAt = (origin, tip, i, time) => stern / speed(origin, tip, i, Math.max(0, Math.min(stopOf(tip, i), time)));
/** 지금 연기가 남은 줄기면 그 네모를 적는다. 노즐을 떠나기 전과 끝자리까지 흩어진 뒤에는 그리지 않는다. */
function smokeBox(box, origin, tip, i, age) {
  // 자리를 받지 않은 줄은 두 끝이 같다.
  if (lengthOf(origin, tip, i) <= 1) return false;
  const time = age - origin.array[i * 4 + 3], gap = gapAt(origin, tip, i, time / travel), head = time / travel - gap;
  if (head <= 0 || time >= travel + linger) return false;
  return pathBox(box, origin, tip, i, 0, Math.min(head, Math.max(0, stopOf(tip, i) - gap)), lift, spans.side, spans.below, spans.above);
}
/**
 * 연기 줄기 `i` 가 여섯 면 `sides` 안에 조금이라도 드는가. 비스듬한 300m 줄기는 네모의 모서리만 화면에 걸치는 일이 잦아, 띠의 마디(smokeVertex)를 따라가며 본다.
 * 한 면이라도 모든 마디가 그 밖이면 화면 밖이다. 면마다 처음 드는 마디에서 멈춘다.
 * 물결은 씨앗의 소수가 기기마다 달라 가장 큰 값으로 잡는다. 띠의 폭은 눈을 보고 펴지므로 본 화면(`camera`)에서는 펴지는 쪽으로만 잡고, 물결이 그 쪽을 돌릴 수 있는 만큼 더한다.
 */
function smokeInside(sides, camera, origin, tip, i, age) {
  const { array: a } = origin, { array: b } = tip, k = i * 4, time = age - a[k + 3], gap = gapAt(origin, tip, i, time / travel), front = Math.max(0, Math.min(time / travel - gap, stopOf(tip, i) - gap));
  const dx = b[k] - a[k], dy = b[k + 1] - a[k + 1], dz = b[k + 2] - a[k + 2], level = Math.hypot(dx, dz) || 1, ax = dz / level, az = -dx / level, m = camera?.matrixWorld.elements;
  for (let s = 0; s < 24; s += 4) {
    const nx = sides[s], ny = sides[s + 1], nz = sides[s + 2];
    let met = false;
    for (let j = 0; j <= bends && !met; j++) {
      const u = Math.min(j / bends, front), old = Math.max(0, time - travel * (u + gap)), blown = old * old / (1 + .55 * old), loose = 1 - Math.exp(-.9 * old);
      const x = a[k] + dx * u + 1.5 * blown, y = a[k + 1] + dy * u + 4 * lift * u * (1 - u) + .55 * blown, z = a[k + 2] + dz * u + .8 * blown;
      const rise = dy + lift * (4 - 8 * u), long = Math.hypot(level, rise), wx = dx / long, wy = rise / long, wz = dz / long;
      // across = (ax, 0, az), up = way × across
      const wave = loose * (2.8 * Math.abs(nx * ax + nz * az) + 2.1 * Math.abs(nx * wy * az + ny * (wz * ax - wx * az) - nz * wy * ax));
      let turned = 1;
      if (m) {
        const vx = x - m[12], vy = y - m[13], vz = z - m[14], cx = vy * wz - vz * wy, cy = vz * wx - vx * wz, cz = vx * wy - vy * wx;
        const right = cx * m[0] + cy * m[1] + cz * m[2], above = cx * m[4] + cy * m[5] + cz * m[6], size = Math.hypot(right, above) || 1e-4;
        turned = Math.min(1, (Math.abs(right * (nx * m[0] + ny * m[1] + nz * m[2]) + above * (nx * m[4] + ny * m[5] + nz * m[6])) + 7 * loose) / size);
      }
      const wide = (.7 + 5.6 * (1 - Math.exp(-.95 * old))) * (1 + .22 * loose);
      met = nx * x + ny * y + nz * z + sides[s + 3] + wave + wide * turned + .1 >= 0;
      // 나머지 마디는 노즐에 접혀 있다.
      if (u >= front) break;
    }
    if (!met) return false;
  }
  return true;
}
/** 지금 타는 배기 불꽃이나 퍼지는 명중 불꽃이면 그 네모를 적는다. */
function fireBox(box, origin, tip, i, age) {
  const spark = tip.array[i * 4 + 3] > .5, time = (age - origin.array[i * 4 + 3]) / (spark ? spread : travel), long = lengthOf(origin, tip, i);
  if (time < 0 || time >= (spark ? 1.48 : stopOf(tip, i))) return false;
  if (spark) return pathBox(box, origin, tip, i, Math.max(0, time - .48), Math.min(1, time), 11, 1, 1, 1);
  const front = Math.max(0, time - gapAt(origin, tip, i, time));
  return pathBox(box, origin, tip, i, Math.max(0, front - 21 * 1.26 / long), front, lift, 2, 2, 2);
}
/**
 * 불꽃의 네모가 걸친 면에서만 띠의 마디를 대조한다. vertexShader와 같은 시각과 길이로
 * 두 가장자리의 중점을 구한다. 어느 쪽으로 펴져도 닿는 최대 반폭과 반올림 여유 10cm를 남긴다.
 * 한 면 밖에 마디가 모두 있으면 그 사이를 잇는 삼각형도 그 면 밖에 있다.
 */
export function flameInside(sides, camera, origin, tip, i, age, box) {
  let first, span, bend, width;
  const k = i * 4, a = origin.array, b = tip.array;
  for (let s = 0; s < 24; s += 4) {
    const nx = sides[s], ny = sides[s + 1], nz = sides[s + 2], d = sides[s + 3];
    if (nx * box[nx > 0 ? 0 : 3] + ny * box[ny > 0 ? 1 : 4] + nz * box[nz > 0 ? 2 : 5] + d >= 0) continue;
    if (first === undefined) {
      const spark = b[k + 3] > .5, reach = lengthOf(origin, tip, i), frame = Math.floor(a[k + 3] / interval + .5);
      const time = (age - a[k + 3]) / (spark ? spread : travel);
      first = time - (spark ? 0 : stern / speed(origin, tip, i, Math.max(0, Math.min(1, time))));
      span = spark ? .48 : 21 * (1 + .16 * Math.sin(age * 91 + frame * 2.1) + .1 * Math.sin(age * 173 + frame)) / reach;
      bend = 4 * (spark ? 11 : lift);
      width = spark ? .52 : 1.12;
    }
    const m = camera?.matrixWorld.elements;
    const across = m ? Math.hypot(nx * m[0] + ny * m[1] + nz * m[2], nx * m[4] + ny * m[5] + nz * m[6]) : 1;
    const margin = width * across + .1;
    const start = nx * a[k] + ny * a[k + 1] + nz * a[k + 2] + d;
    const step = nx * (b[k] - a[k]) + ny * (b[k + 1] - a[k + 1]) + nz * (b[k + 2] - a[k + 2]);
    let met = false;
    for (let j = 0; j <= segments; j++) {
      const u = Math.max(0, Math.min(1, first - j / segments * span));
      if (start + step * u + ny * bend * u * (1 - u) >= -margin) { met = true; break; }
      if (u === 0) break;
    }
    if (!met) return false;
  }
  return true;
}
/** 줄 `most` 개 가운데 그리는 그림에 드는 것만 앞에 모아 보낸다. `boxOf` 는 지금 그릴 줄이면 네모를 적고 참을 준다. `shape` 를 주면 네모가 화면에 걸친 줄을 제 모양으로 한 번 더 본다. */
function pickRows(mesh, origin, tip, most, age, boxOf, shape) {
  let row = 0;
  const inside = shape && ((sides, camera) => shape(sides, camera, origin, tip, row, age.value, box));
  const { geometry } = mesh, box = new Float64Array(6), fresh = () => new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage), starts = fresh(), ends = fresh();
  geometry.setAttribute('origin', starts); geometry.setAttribute('tip', ends);
  mesh.intersectsFrustum = from => {
    let n = 0, other = false;
    for (let i = 0; i < most; i++) {
      row = i;
      if (!view.rehearsing && !(boxOf(box, origin, tip, i, age.value) && view.drawn(from, box[0], box[1], box[2], box[3], box[4], box[5], stages.salvo.end, fastest, inside))) continue;
      for (let k = 0, to = n * 4, at = i * 4; k < 4; k++) {
        if (starts.array[to + k] !== origin.array[at + k]) { starts.array[to + k] = origin.array[at + k]; other = true; }
        if (ends.array[to + k] !== tip.array[at + k]) { ends.array[to + k] = tip.array[at + k]; other = true; }
      }
      n++;
    }
    if (other) starts.needsUpdate = ends.needsUpdate = true;
    geometry.instanceCount = n;
    return n > 0;
  };
}
/** 네 칸이 함께 쓰는 띠 둘. 하나는 불꽃, 하나는 연기다. */
export const salvoStrips = () => ({ flame: strip(segments), plume: strip(bends) });

export function salvoArt(model, { flame, plume }, paint, { day, sun, noise }) {
  const origin = new T.InstancedBufferAttribute(new Float32Array(strips * 4), 4).setUsage(T.DynamicDrawUsage);
  const tip = new T.InstancedBufferAttribute(new Float32Array(strips * 4), 4).setUsage(T.DynamicDrawUsage);
  const age = { value: -1 }, tall = { value: 1 };
  // 모형과 그림, 띠는 네 칸이 공유한다. 줄기마다 별도 물체를 만들지 않는다.
  const shared = (source, keys, count) => {
    const each = new T.InstancedBufferGeometry();
    if (source.index) each.setIndex(source.index);
    for (const key of keys) each.setAttribute(key, source.getAttribute(key));
    each.setAttribute('origin', origin);
    each.setAttribute('tip', tip);
    each.instanceCount = count;
    return each;
  };
  const mesh = new T.Mesh(shared(flame, ['position'], strips), new T.ShaderMaterial({ name: 'Salvo flames', uniforms: { age }, vertexShader, fragmentShader, side: T.DoubleSide, forceSinglePass: true, ...layered }));
  mesh.name = 'Salvo flames';
  mesh.renderOrder = 4;
  const flight = missileBodies({ model, flame: mesh, origin, tip, age, travel, fastest, count: streaks, end: rules.missile.end.m, name: 'Salvo models', paint: new T.ShaderMaterial({
    name: 'Salvo models', uniforms: { age, paint: { value: paint }, day, sun }, vertexShader: modelVertex, fragmentShader: modelFragment,
  }) }), bodies = flight.lists.map(({ mesh: each }) => each), [body] = bodies;
  const smoke = new T.Mesh(shared(plume, ['position'], streaks), new T.ShaderMaterial({ name: 'Salvo smoke', uniforms: { age, day, sun, noise, tall, stageEdges: stages.salvo.edges }, vertexShader: smokeVertex, fragmentShader: smokeFragment, side: T.DoubleSide, forceSinglePass: true, ...layered }));
  smoke.name = 'Salvo smoke';
  smoke.renderOrder = 3;
  const meshes = [mesh, ...bodies, smoke];
  seeRim(smoke, () => tall);
  for (const each of meshes) { each.layers.set(unitLayer); each.visible = false; }
  pickRows(mesh, origin, tip, strips, age, fireBox, flameInside); pickRows(smoke, origin, tip, streaks, age, smokeBox, smokeInside);
  function place(i, fromX, fromY, fromZ, end) {
    const delay = i * interval;
    origin.setXYZW(i, fromX, fromY, fromZ, delay);
    tip.setXYZW(i, end.x, end.y, end.z, 0);
    // 앞선 발동의 명중 불꽃이 남아 있으면 새 시각에 다시 타므로, 이 발의 불꽃 줄은 터질 때까지 시작을 미뤄 둔다.
    if (i >= firstBurst) for (let k = 0, j = streaks + (i - firstBurst) * petals; k < petals; k++, j++) {
      origin.setXYZW(j, 0, 0, 0, unlit);
      tip.setXYZW(j, 0, 0, 0, 0);
    }
    origin.needsUpdate = tip.needsUpdate = true;
  }
  /** 길의 `u` 에서 막힌 줄기는 몸체와 불꽃, 연기가 거기서 끝난다. */
  function stop(i, u) { tip.setW(i, u - 1); tip.needsUpdate = true; }
  const at = (i, u, out) => pathAt(out, origin.array, tip.array, i, u);
  /** 길을 훑는 걸음의 수를 정하는 위쪽 값. 접선은 `u` 에 대해 곧게 변해 두 끝 가운데 하나가 가장 길다. */
  const fastestAlong = i => Math.max(speed(origin, tip, i, 0), speed(origin, tip, i, 1));
  function move(i, end) {
    if (tip.getX(i) === Math.fround(end.x) && tip.getY(i) === Math.fround(end.y) && tip.getZ(i) === Math.fround(end.z)) return;
    tip.setXYZ(i, end.x, end.y, end.z);
    tip.needsUpdate = true;
  }
  function burst(i, end, u = 1) {
    if (i < firstBurst) return;
    const delay = i * interval + u * travel;
    for (let k = 0; k < petals; k++) {
      const j = streaks + (i - firstBurst) * petals + k;
      const turn = k * Math.PI * 2 / petals + i * 1.3, r = 9 + 4 * Math.sin(k * 5 + i);
      const x = end.x + r * Math.cos(turn), z = end.z + r * Math.sin(turn);
      origin.setXYZW(j, end.x, end.y, end.z, delay);
      tip.setXYZW(j, x, end.y, z, 1);
    }
    origin.needsUpdate = tip.needsUpdate = true;
  }
  function show(on = true) {
    if (on) { origin.needsUpdate = tip.needsUpdate = true; age.value = 0; }
    for (let i = 0; i < meshes.length; i++) meshes[i].visible = on;
  }
  return { mesh, body, smoke, meshes, place, move, stop, at, speed: fastestAlong, burst, show, age };
}
