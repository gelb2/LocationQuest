// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// 한 묶음은 모형 여덟 개와 꼬리·불꽃을 두 번에 그린다. 모형과 꼬리가 같은 시간과 위치 버퍼를 쓴다.
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';

export const streaks = 8;
const crowns = 3, firstBurst = streaks - crowns;
const petals = 16, strips = streaks + crowns * petals, segments = 18;
export const travel = 1, interval = .105, spread = .52, finish = travel + (streaks - 1) * interval + spread;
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
varying vec2 tex;
varying vec3 face;
void main() {
  float u = (age - origin.w) / ${travel.toFixed(2)};
  if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 along = normalize(tangentAt(u, 9.));
  vec3 across = normalize(cross(vec3(0., 1., 0.), along));
  mat3 pose = mat3(across, cross(along, across), along);
  vec3 p = bandPosition(u, 9.) + pose * (position * 4.2);
  face = pose * normal;
  tex = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const modelFragment = `
uniform sampler2D paint;
uniform float day;
uniform vec3 sun;
varying vec2 tex;
varying vec3 face;
void main() {
  vec3 base = texture2D(paint, tex).rgb;
  vec3 n = normalize(face);
  float lit = max(dot(n, sun), 0.);
  float rim = pow(1. - abs((mat3(viewMatrix) * n).z), 3.);
  float orange = smoothstep(.36, .8, base.r - base.b);
  vec3 color = base * (.38 + (.42 + 1.45 * lit) * day) + vec3(.17, .21, .22) * rim;
  color += vec3(.82, .21, .018) * orange;
  gl_FragColor = vec4(color, 1.);
}`;
const vertexShader = `
${bandPath}
varying vec2 at;
varying float faint, spark, frame;
void main() {
  spark = tip.w;
  frame = floor(origin.w / ${interval} + .5);
  float duration = mix(${travel.toFixed(2)}, ${spread}, spark);
  float time = (age - origin.w) / duration;
  float length1 = mix(.34, .48, spark);
  float u = clamp(time - position.y * length1, 0., 1.);
  // 처음에는 낮은 활 모양으로 들어오고 불꽃은 둥글게 부풀어 오른다.
  float arch = mix(9., 11., spark);
  vec3 p = bandPosition(u, arch);
  vec3 slope = tangentAt(u, arch);
  vec4 view = viewMatrix * vec4(p, 1.);
  vec3 d = mat3(viewMatrix) * slope;
  vec2 tangent = d.xy * -view.z + view.xy * d.z;
  vec2 side = vec2(-tangent.y, tangent.x) / max(.0001, length(tangent));
  float thickness = mix(1.25 + position.y * 1.5, .52 * (1. - .7 * position.y), spark);
  view.xy += side * position.x * thickness;
  at = position.xy;
  faint = smoothstep(0., .04, time) * (1. - smoothstep(1., 1. + length1, time));
  gl_Position = projectionMatrix * view;
}`;
const fragmentShader = `
uniform sampler2D cloud;
uniform float day;
varying vec2 at;
varying float faint, spark, frame;
void main() {
  float x = abs(at.x), along = at.y;
  float head = 1. - smoothstep(.03, .13, along);
  float core = 1. - smoothstep(.03, .24 + .16 * head, x);
  float halo = (1. - x) * (1. - x);
  float fade = faint * (1. - along);
  vec3 edge = mix(vec3(.19, .37, .56), vec3(1., .19, .025), spark);
  vec3 flame = mix(vec3(1., .49, .11), vec3(1., .25, .05), spark);
  vec3 light = mix(flame, vec3(2.7, 2.5, 1.7), head + .35 * core * (1. - head));
  vec3 color = mix(edge, light, core);
  float a = min(1., halo * .8 + core * .7) * fade;
  if (spark < .5) {
    vec2 cell = vec2(mod(frame, 4.), mod(floor(frame / 4.), 2.));
    vec2 tile = .5 + .48 * vec2(at.x, 2. * fract(4. * along) - 1.);
    float smoke = texture2D(cloud, (cell + tile) / vec2(4., 2.)).a;
    float dust = (smoke * .54 + .12) * fade * (1. - x) * smoothstep(.06, .28, along);
    color = mix(color, vec3(.53, .55, .57) * (.32 + day), smoothstep(.12, .52, along));
    a = min(1., a * (1. - .68 * along) + dust);
  }
  gl_FragColor = vec4(color * a, a);
}`;

export function salvoArt(model, paint, { day, sun, cloud }) {
  const geometry = new T.InstancedBufferGeometry();
  const band = [], faces = [];
  for (let i = 0; i <= segments; i++) {
    const j = 2 * i, along = i / segments;
    band.push(-1, along, 0, 1, along, 0);
    if (i) faces.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  const origin = new T.InstancedBufferAttribute(new Float32Array(strips * 4), 4).setUsage(T.DynamicDrawUsage);
  const tip = new T.InstancedBufferAttribute(new Float32Array(strips * 4), 4).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(faces);
  geometry.setAttribute('position', new T.Float32BufferAttribute(band, 3));
  geometry.setAttribute('origin', origin);
  geometry.setAttribute('tip', tip);
  geometry.instanceCount = strips;
  const age = { value: -1 };
  const material = new T.ShaderMaterial({
    name: 'Salvo ribbons', uniforms: { age, cloud, day }, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Salvo ribbons';
  mesh.frustumCulled = mesh.visible = false;
  mesh.layers.set(unitLayer);
  mesh.renderOrder = 4;
  // 모형과 그림은 네 칸이 공유한다. 줄기마다 별도 물체를 만들지 않는다.
  const hull = new T.InstancedBufferGeometry();
  for (const key of ['position', 'normal', 'uv']) hull.setAttribute(key, model.getAttribute(key));
  hull.setAttribute('origin', origin);
  hull.setAttribute('tip', tip);
  hull.instanceCount = streaks;
  const body = new T.Mesh(hull, new T.ShaderMaterial({
    name: 'Salvo models', uniforms: { age, paint: { value: paint }, day, sun },
    vertexShader: modelVertex, fragmentShader: modelFragment,
  }));
  body.name = 'Salvo models';
  body.layers.set(unitLayer);
  body.frustumCulled = body.visible = false;
  function place(i, fromX, fromY, fromZ, end) {
    const delay = i * interval;
    origin.setXYZW(i, fromX, fromY, fromZ, delay);
    tip.setXYZW(i, end.x, end.y, end.z, 0);
  }
  function move(i, end) {
    if (tip.getX(i) === Math.fround(end.x) && tip.getY(i) === Math.fround(end.y) && tip.getZ(i) === Math.fround(end.z)) return;
    tip.setXYZ(i, end.x, end.y, end.z);
    tip.needsUpdate = true;
  }
  function burst(i, end) {
    if (i < firstBurst) return;
    const delay = i * interval;
    for (let k = 0; k < petals; k++) {
      const j = streaks + (i - firstBurst) * petals + k;
      const turn = k * Math.PI * 2 / petals + i * 1.3, r = 9 + 4 * Math.sin(k * 5 + i);
      const x = end.x + r * Math.cos(turn), z = end.z + r * Math.sin(turn);
      origin.setXYZW(j, end.x, end.y, end.z, delay + travel);
      tip.setXYZW(j, x, end.y, z, 1);
    }
    origin.needsUpdate = tip.needsUpdate = true;
  }
  function show() {
    origin.needsUpdate = tip.needsUpdate = true;
    age.value = 0;
    mesh.visible = body.visible = true;
  }
  return { mesh, body, place, move, burst, show, age };
}
