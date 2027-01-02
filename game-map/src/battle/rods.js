// 정본: [신의 지팡이](../../../design/BATTLE-CANON.md#신의-지팡이)
// 궤도에서 떨어지는 백열 기둥 한 발. 물체·재질·목록은 로딩 때 두 벌을 만들어 번갈아 쓰고, 발동하지 않은 동안에는 그리지 않는다.
// 화구와 버섯구름은 같은 뭉게구름 조각이 부풀고 식으며 이어진다. 움직임은 버텍스 셰이더가 시각으로 셈한다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { unitLayer } from '../shared/unit-layers.js';
import { pickAtDraw, stageGlsl, stages } from '../render/effect-view.js';
import { rimGlsl, rimShape, seeRim } from '../render/puff-rim.js';
import { pickLumps } from './rod-lumps.js';

/** 원문에 없는 값은 모두 여기에 둔다. 길이는 m, 시간은 초다. `flash`·`cloud`의 시각은 착탄부터 센다. */
export const rods = {
  radius: 82, // 살상반경. 버섯구름 갓의 가장 넓은 너비 71m보다 15% 크다(2026-12-24 사용자 지시)
  ceiling: 26, // 공중 적이 맞는 높이(착탄점 기준). 빈 땅 위의 헬기는 23.4m까지, 전투기는 29m부터 난다
  building: 640, // 착탄점의 피해. 살상반경 끝까지 곧게 준다
  front: 110, // 충격파가 퍼지는 빠르기(m/s)
  fall: .45, // 기둥이 땅에 닿기까지
  drop: 420, // 떨어지기 시작하는 높이
  trail: .9, // 착탄 뒤 기둥이 사라지기까지
  fireball: 17, // 화구의 반지름
  flash: { from: .16, rise: .12, hold: .14, fall: .9, peak: .94, calm: .22, gap: 3 }, // calm 은 동작 줄이기를 켠 기기의 밝기 상한, gap 안에 또 쏘면 섬광을 내지 않는다
  cloud: { grow: 1.25, height: 34, cap: 13, roll: 7.5, stem: 4.2, base: 34, life: 11 },
  push: { debris: 26, lift: 9, wreck: 11, lasts: .9 },
  tilt: { most: .26, ease: .7, until: 6.5 }, // 떨어질 때부터 카메라 자리는 그대로 두고 시선만 올리는 각(라디안)
};
const lumps = { cap: 52, stem: 16, base: 44 }, count = lumps.cap + lumps.stem + lumps.base;
/** 착탄점에서 구름이 사라질 때까지 닿는 곳(m): 옆, 아래, 위. 기둥은 폭 `wide` 의 띠다. */
const spans = { side: 76, below: 13, above: 84, wide: 16 };
const slots = 4, most = { buildings: 160, pushes: 48 };
const { fall, front, radius, flash: glare, cloud, push, tilt } = rods;

/** 흰 섬광의 밝기. 한 번 켜지고 잠깐 머문 뒤 꺼진다. */
export function flashAt(t, calm = false) {
  const s = t - glare.from, after = s - glare.rise - glare.hold;
  const shape = s <= 0 ? 0 : s < glare.rise ? s / glare.rise : after < 0 ? 1 : Math.max(0, 1 - after / glare.fall) ** 1.6;
  return shape * (calm ? glare.calm : glare.peak);
}
export const enemyDamage = d => d <= radius ? 9999 : 0;
export const buildingDamage = d => d >= radius ? 0 : rods.building * (1 - d / radius);

function lumpShape() {
  const quad = new T.InstancedBufferGeometry(), look = new Float32Array(count * 4), form = new Float32Array(count * 4);
  let state = 40127;
  const r = () => (state = state * 16807 % 2147483647) / 2147483647;
  rimShape(quad);
  // look: 종류(0 갓, 1 기둥, 2 바닥)·방향·몫·깊이, form: 크기·씨앗·늦음·밝기
  for (let i = 0; i < count; i++) {
    const kind = i < lumps.cap ? 0 : i < lumps.cap + lumps.stem ? 1 : 2, part = i - (kind ? kind === 1 ? lumps.cap : lumps.cap + lumps.stem : 0);
    const turn = part * 2.39996 + r() * .7;
    if (kind === 0) look.set([0, turn, r(), part % 4 === 0 ? r() * .4 : .75 + r() * .3], i * 4);
    else if (kind === 1) look.set([1, turn, (part + r() * .6) / lumps.stem, r()], i * 4);
    // 바닥 먼지는 한 줄로 늘어서지 않게 안쪽부터 바깥까지 고루 섞는다.
    else look.set([2, r() * 6.283, .1 + .9 * Math.sqrt((part + r()) / lumps.base), r()], i * 4);
    form.set([kind === 0 ? 11 + r() * 6 : kind === 1 ? 8 + r() * 3 : 7 + r() * 7, r(), r() * .3, .93 + r() * .14], i * 4);
  }
  quad.setAttribute('look', new T.InstancedBufferAttribute(look, 4));
  quad.setAttribute('form', new T.InstancedBufferAttribute(form, 4));
  quad.instanceCount = count;
  return quad;
}

// 덩이의 자리, 크기, 도는 각은 rod-lumps.js 도 같은 식으로 셈해 화면에 드는 덩이를 고른다.
const cloudVertex = `uniform float age, way; uniform vec3 spot; uniform vec3 sun; attribute vec4 look, form;
varying vec2 at; varying vec3 ray, core; varying vec3 tone; varying float worn, hot, thin;
${rimGlsl}
void main() {
  float t = age, kind = look.x, turn = look.y, part = look.z, deep = look.w;
  vec2 side = vec2(cos(turn), sin(turn));
  float grown = 1. - exp(-9. * t), ball = ${rods.fireball.toFixed(1)} * grown;
  // 화구: 덩이들이 공 모양으로 부푼다.
  float up = part * 1.7 - .55, flat1 = sqrt(max(0., 1. - up * up));
  vec3 fire = vec3(side.x * flat1, up, side.y * flat1) * ball * (kind < .5 ? min(1., deep) : .5) * .74 + vec3(0., ball * .62, 0.);
  // 갓: 안쪽은 솟고 바깥은 말려 내려온다.
  float late = max(0., t - .3), rise = 1. - exp(-late * .95), high = mix(ball * .62, ${cloud.height.toFixed(1)} + late * .55, rise);
  float roll = part * 6.283 - 2.6 * log(1. + late * .7), wide = ${cloud.cap.toFixed(1)} * (.5 + .5 * rise) + late * .35, thick = ${cloud.roll.toFixed(1)} * deep;
  vec3 cap = vec3(side.x * (wide + thick * cos(roll)), high + thick * .8 * sin(roll) + (1. - deep) * 4., side.y * (wide + thick * cos(roll)));
  if (deep < .45) cap = vec3(side.x * wide * deep * 1.9, high + 5. - deep * 5., side.y * wide * deep * 1.9);
  // 기둥: 아래와 위가 벌어진다.
  float waist = ${cloud.stem.toFixed(1)} * (.45 + 1.1 * pow(abs(part - .45) * 1.6, 2.)), sway = sin(part * 4. + way + t * .22) * 1.3 * part;
  vec3 stem = vec3(side.x * waist * deep + sway, 2. + part * max(0., high - 5.), side.y * waist * deep + sway * .5);
  // 바닥 먼지: 방향마다 나가는 거리가 달라 가장자리가 들쭉날쭉하다.
  float gust = .62 + .2 * sin(turn * 2. + way) + .16 * sin(turn * 5. - way * 2.) + .12 * sin(turn * 9. + way * 3.);
  float out1 = ${cloud.base.toFixed(1)} * part * gust * (1. - exp(-1.9 * max(0., t - .08))) + part * gust * t * .8;
  float size = form.x, own = t - form.z * .35, gone;
  vec3 p;
  if (kind < .5) { p = mix(fire, cap, smoothstep(.25, 1.7, t)); size *= .55 + .45 * grown + .035 * t; gone = smoothstep(${(cloud.life * .52).toFixed(2)}, ${cloud.life.toFixed(1)}, t + form.y * .8); }
  else if (kind < 1.5) { p = mix(fire, stem, smoothstep(.2, 1.1, t)); size *= (.45 + .55 * grown) * (.8 + .5 * abs(part - .45)); gone = smoothstep(${(cloud.life * .46).toFixed(2)}, ${(cloud.life * .92).toFixed(2)}, t + part * -1.2 + form.y); }
  else { size *= .35 + .95 * (1. - exp(-1.5 * max(0., t))) ; p = vec3(side.x * out1, size * (.16 + .16 * deep) + .35 * t * deep, side.y * out1); gone = smoothstep(${(cloud.life * .34).toFixed(2)}, ${(cloud.life * .8).toFixed(2)}, t + form.y * 1.6); }
  p *= ${cloud.grow}; size *= ${cloud.grow};
  worn = gone;
  at = vec2(0.);
  if (t <= 0. || own <= 0. && kind > 1.5 || gone >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 eye = viewMatrix * vec4(spot + p, 1.);
  float spin = form.y * 40. + t * (form.y - .5) * .35, c = cos(spin), s = sin(spin);
  mat2 around = mat2(c, s, -s, c);
  // 픽셀 셰이더는 불투명도가 .04 를 넘지 않으면 늘 버린다. 그 값을 그림의 문턱으로 되돌린 것이다.
  float cell = floor(form.y * 7.99);
  vec2 edge = puffRim(cell, .15 + gone * .75, size, -eye.z, 0.);
  at = (edge + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
  eye.xy += around * edge * size;
  ray = normalize((viewMatrix * vec4(sun, 0.)).xyz); ray = vec3(ray.xy * around, ray.z);
  // 화구가 식는 동안 구름의 속이 안에서 밝다.
  vec3 heart = (viewMatrix * vec4(normalize(vec3(0., kind < .5 ? high : 8., 0.) * ${cloud.grow} - p + vec3(0., .01, 0.)), 0.)).xyz; core = vec3(heart.xy * around, heart.z);
  hot = kind < .5 ? exp(-max(0., t - .22) * (.98 + .16 * form.y)) : kind < 1.5 ? exp(-max(0., t - .16) * 1.15) : .32 * exp(-max(0., t - .05) * 1.5) * (1. - part);
  tone = (kind < .5 ? vec3(.5, .46, .42) : kind < 1.5 ? vec3(.44, .39, .335) : vec3(.42, .365, .295)) * form.w;
  // 카메라 바로 앞의 덩이는 성기게 해 화면을 막지 않는다.
  thin = smoothstep(5., 20., -eye.z);
  gl_Position = projectionMatrix * eye;
  // 깊이만 앞으로 당겨 땅과 벽에 걸친 판이 곧은 선으로 잘리지 않게 한다.
  eye.z = min(eye.z + min(size * .4, 5.), -1.);
  vec4 ahead = projectionMatrix * eye;
  gl_Position.z = ahead.z / ahead.w * gl_Position.w;
}`;
// 불투명하게 그리고 가장자리만 점으로 성기게 한다. 오려 내는 화소는 셰이더의 맨 끝에서 버린다(Safari 의 깊이 남김).
const cloudFragment = `uniform sampler2D cloud; uniform float day; varying vec2 at; varying vec3 ray, core; varying vec3 tone; varying float worn, hot, thin;
void main() {
  vec4 texel = texture2D(cloud, at);
  float a = smoothstep(.1 + worn * .75, .55 + worn * .75, texel.a) * thin * (1. - smoothstep(.75, 1., worn));
  vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy)));
  face = normalize(face);
  // 덩이의 면에 구름 전체의 둥근 면을 섞어 판과 판의 경계가 서지 않게 한다. 얇은 가장자리는 주름으로 보지 않는다.
  float lit = smoothstep(-.6, .95, dot(normalize(face * .8 - core * .6), ray)), inner = smoothstep(-.35, .9, dot(face, core)), fold = mix(.8, texel.b, smoothstep(.35, .9, texel.a));
  vec3 color = tone * mix(vec3(.36, .37, .41), vec3(1.5, 1.41, 1.25), lit) * mix(.5, 1.1, fold) * day * mix(.62, 1., day);
  // 주름 속이 늦게 식는다.
  float heat = clamp(hot * (1.25 + .5 * inner) - (fold - .55) * (1. - hot) * .9, 0., 1.4) * step(.02, hot);
  vec3 glow = mix(vec3(0.), vec3(.55, .06, .01), smoothstep(.05, .22, heat));
  glow = mix(glow, vec3(2.1, .56, .07), smoothstep(.2, .5, heat));
  glow = mix(glow, vec3(3.2, 1.8, .55), smoothstep(.5, .85, heat));
  glow = mix(glow, vec3(4.2, 3.7, 2.9), smoothstep(.85, 1.2, heat));
  color = mix(color, glow * mix(.55, 1.05, fold), smoothstep(.04, .3, heat)) + tone * vec3(1.5, .5, .12) * inner * hot * .6;
  gl_FragColor = vec4(color, 1.);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  if (a <= grain * .92 + .04) discard;
}`;

const beamVertex = `uniform float head, life, tall; uniform vec3 spot; varying vec2 at, often; varying float high;
${stageGlsl}
void main() {
  vec4 low = viewMatrix * vec4(spot + vec3(0., head, 0.), 1.), top = viewMatrix * vec4(spot + vec3(0., head + ${rods.drop.toFixed(1)}, 0.), 1.);
  vec4 eye = mix(low, top, position.y);
  vec2 way = normalize(top.xy - low.xy + vec2(0., .0001));
  eye.xy += vec2(way.y, -way.x) * position.x * ${spans.wide.toFixed(1)};
  // 하늘까지 선 기둥은 한 자리의 거리가 없어 깊이로 잰다.
  often = stageAt(${spans.wide.toFixed(1)}, vec3(0., 0., eye.z));
  at = vec2(position.x * ${spans.wide.toFixed(1)}, position.y * ${rods.drop.toFixed(1)}); high = position.y;
  gl_Position = projectionMatrix * eye;
}`;
const beamFragment = `uniform sampler2D noise; uniform float age, life; varying vec2 at, often; varying float high;
void main() {
  // 멀어서 가는 기둥은 잔결을 한 번만 읽고, 더 멀면 흐르는 결 대신 그 평균(불길 그림의 평균 .56, .513)으로 그린다.
  float wave = .06, fine = .513;
  if (often.y > 0.) {
    vec3 grain = texture2D(noise, vec2(at.x * .07 + .3, at.y * .012 + age * 5.)).rgb;
    wave = mix(wave, grain.r - .5, min(1., often.y)); fine = mix(fine, grain.b, min(1., often.y));
  }
  if (often.x > 0.) fine = mix(fine, texture2D(noise, vec2(at.x * .16, at.y * .05 + age * 9.)).g, min(1., often.x));
  float off = abs(at.x + wave * 1.1), slim = .35 + .65 * life;
  // 땅에 가까운 끝은 뾰족하게 모인다.
  float tip = smoothstep(0., 14., at.y + 3.);
  float heart = 1. - smoothstep(.7 * slim * tip, 1.7 * slim * tip, off), sheath = (1. - smoothstep(.9 * slim, 6.5 * slim, off + fine * 2.6)) * tip;
  // 겉은 푸른 플라즈마가 뒤를 덮어, 밝은 낮 하늘 앞에서도 흰 심의 테두리가 선다.
  float shell = sheath * sheath, shown = life * life * (1. - smoothstep(.55, 1., high));
  vec3 color = mix(vec3(.16, .42, 1.5) * shell, vec3(6., 6.2, 6.6), heart);
  gl_FragColor = vec4(color, max(heart, shell * .8)) * shown;
}`;

/** 로딩 때 한 번 부른다. `shared` 는 먼지의 유니폼, `noise` 는 불길의 잡음 그림이다. */
export function makeRods({ shared, noise }, {
  ready, land, near, gap, flame, grain, puff, quake,
  getBlame, setBlame, getShake, setShake, installRods, clearRods,
  enemies, crushedWrecks, concreteDebris, fracturedChunks,
  damageEnemy, damageBuilding, spawnImpactExplosion, playRodDescent, playRodImpact,
}) {
  const lumpGeometry = lumpShape(), quad = new T.PlaneGeometry(1, 1).translate(0, .5, 0);
  // 셰이더가 착탄점 둘레에 펴는 만큼 감싼다. 메시도 그 자리에 둔다.
  lumpGeometry.boundingSphere = new T.Sphere(new T.Vector3(0, (spans.above - spans.below) / 2, 0), Math.hypot(spans.side, spans.side, (spans.above + spans.below) / 2));
  quad.boundingSphere = new T.Sphere(new T.Vector3(0, rods.drop / 2, 0), Math.hypot(rods.drop, spans.wide) / 2);
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
  const point = new T.Vector3(), way = new T.Vector3(), ahead = new T.Vector3(), live = [], nearby = [];
  const shove = Array.from({ length: most.pushes }, () => ({ wreck: null, root: null, vx: 0, vz: 0, left: 0 }));
  let now = 0, flashed = -Infinity, veil = 0, lean = 0;

  function prepare() {
    const tall = shared.rim?.tall ?? { value: 1 }, spot = { value: new T.Vector3() }, age = { value: 0 }, life = { value: 0 }, head = { value: 0 }, turn = { value: 0 };
    const mass = new T.Mesh(lumpGeometry, new T.ShaderMaterial({ name: 'Rod cloud', uniforms: { age, spot, way: turn, sun: shared.sun, day: shared.day, cloud: shared.cloud, ...shared.rim }, vertexShader: cloudVertex, fragmentShader: cloudFragment }));
    const beam = new T.Mesh(quad, new T.ShaderMaterial({ name: 'Rod beam', transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      uniforms: { spot, tall, stageEdges: stages.rod.edges, age: { value: 0 }, life, head, noise: { value: noise } }, vertexShader: beamVertex, fragmentShader: beamFragment }));
    for (const mesh of [mass, beam]) seeRim(mesh, () => tall);
    mass.name = 'Rod cloud'; beam.name = 'Rod beam'; beam.renderOrder = 4;
    pickAtDraw(mass, stages.rod.end, front, box => { const { x, y, z } = spot.value, { side, below, above } = spans; box[0] = x - side; box[1] = y - below; box[2] = z - side; box[3] = x + side; box[4] = y + above; box[5] = z + side; });
    pickAtDraw(beam, stages.rod.end, rods.drop / fall, box => { const { x, y, z } = spot.value, half = spans.wide / 2, low = y + head.value; box[0] = x - half; box[1] = low; box[2] = z - half; box[3] = x + half; box[4] = low + rods.drop; box[5] = z + half; });
    pickLumps(mass, lumpGeometry, rods, { spot, age, way: turn, rim: shared.rim });
    for (const mesh of [mass, beam]) { mesh.visible = false; mesh.layers.set(unitLayer); }
    return { mass, beam, spot, age, life, head, turn, time: 0, struck: false, white: true, hit: new Set(), list: new Array(most.buildings).fill(null), gaps: new Float32Array(most.buildings), count: 0, next: 0 };
  }
  function unlist(each) {
    const i = live.indexOf(each);
    if (i >= 0) { live.copyWithin(i, i + 1); live.pop(); }
    each.mass.visible = each.beam.visible = false;
    each.hit.clear(); each.list.fill(null); each.count = each.next = 0;
  }
  // 칸이 모자라 앞선 타격을 거둘 때도 남은 피해는 준다.
  const pool = new ReusePool(slots, prepare, each => { if (!each.struck) impact(each); reach(each, radius, most.buildings); unlist(each); });

  /** 우리 편의 타격으로 센다. 피해를 주는 동안에만 적는다. */
  function hitEnemy(enemy, damage, point) {
    const was = getBlame();
    setBlame('rodsFromGod');
    try { damageEnemy(enemy, damage, point); } finally { setBlame(was); }
  }

  function hitBuilding(building, damage, point, direction) {
    const was = getBlame();
    setBlame('rodsFromGod');
    try { damageBuilding(building, damage, point, direction); } finally { setBlame(was); }
  }
  const away = (each, x, z) => Math.hypot(x - each.spot.value.x, z - each.spot.value.z);

  function impact(each) {
    const { x, y, z } = each.spot.value, r = Math.random;
    each.struck = true;
    each.white = now - flashed >= glare.gap;
    if (each.white) flashed = now;
    nearby.length = 0;
    for (const b of near(x, z, radius)) if (!b.lasting && b.state === 'intact') nearby.push(b);
    for (const b of nearby) b.rodGap = gap(b, x, z);
    nearby.sort((a, b) => a.rodGap - b.rodGap);
    for (const b of nearby) if (b.rodGap < radius && each.count < most.buildings) { each.gaps[each.count] = b.rodGap; each.list[each.count++] = b; }
    nearby.length = 0;
    playRodImpact();
    spawnImpactExplosion(point.set(x, y + .4, z), 1.42, true);
    setShake(Math.min(.6, getShake() + .45));
    quake();
    // 화구 밖으로 뻗는 흙 줄기와 파편. 방향마다 세기가 다르다.
    for (let i = 0; i < 16; i++) { const a = r() * 6.283, open = .55 + r() * .6; way.set(Math.cos(a) * open, 1, Math.sin(a) * open); flame(x + way.x * 5, y, z + way.z * 5, way, 13 + r() * 13, 2.6 + r() * 2.4, .9 + r() * .7, dirt); }
    for (let i = 0; i < 90; i++) { const a = r() * 6.283, v = 9 + r() * 24; grain(x + Math.cos(a) * 3, y + .6, z + Math.sin(a) * 3, Math.cos(a) * v, 7 + r() * 17, Math.sin(a) * v, .16 + r() * r() * .9, 2.6 + r() * 1.8, dirt.soot); }
    for (let i = 0; i < 12; i++) { const a = r() * 6.283, v = (13 + r() * 22) * (.6 + .4 * Math.sin(a * 3 + x)); puff(x + Math.cos(a) * 9, y + 1, z + Math.sin(a) * 9, Math.cos(a) * v, 1 + r() * 2, Math.sin(a) * v, 4, 10 + r() * 5, 2.4 + r() * 1.4, .4, dirt.dust, false, .06 + r() * .1, .9); }
  }

  /** 충격파가 `far` 까지 왔을 때 새로 닿은 것에 피해와 미는 힘을 준다. 건물은 한 걸음에 `share` 채까지다. */
  function reach(each, far, share) {
    const { x, y, z } = each.spot.value;
    point.set(x, y + 1, z);
    // 잡힌 적은 목록에서 빠질 수 있어 뒤에서부터 본다.
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e?.alive || !e.root.visible || each.hit.has(e)) continue;
      const at = e.root.position, d = away(each, at.x, at.z);
      if (d > far) continue;
      each.hit.add(e);
      if (e.kind === 'air' && at.y - y > rods.ceiling) continue; // 충격파가 밑으로 지나갔다
      const dmg = enemyDamage(d);
      if (dmg > 0) hitEnemy(e, dmg, point);
    }
    for (; share > 0 && each.next < each.count && each.gaps[each.next] <= far; each.next++) {
      const b = each.list[each.next];
      if (b.state !== 'intact') continue;
      way.set(b.x - x, 0, b.z - z);
      if (way.lengthSq() < .01) way.set(1, 0, 0);
      way.normalize();
      ahead.set(b.x - way.x * each.gaps[each.next], b.baseY + Math.min(b.h * .5, 5), b.z - way.z * each.gaps[each.next]);
      hitBuilding(b, buildingDamage(each.gaps[each.next]), ahead, way);
      share--;
    }
    for (let i = 0; i < concreteDebris.length; i++) {
      const piece = concreteDebris[i];
      if (!each.hit.has(piece)) sweep(each, piece, piece.mesh.position, far);
    }
    for (let i = 0; i < fracturedChunks.length; i++) {
      const chunk = fracturedChunks[i], at = chunk.mesh?.position;
      if (at && !each.hit.has(chunk) && sweep(each, chunk, at, far)) chunk.settled = false;
    }
    for (let i = 0; i < crushedWrecks.length; i++) {
      const w = crushedWrecks[i], at = w.root.position;
      if (each.hit.has(w)) continue;
      const d = away(each, at.x, at.z);
      if (d > far) continue;
      each.hit.add(w);
      const force = 1 - d / radius, dx = d > .1 ? (at.x - x) / d : 1, dz = d > .1 ? (at.z - z) / d : 0;
      if (w.isFallingAir && !w.crashed) { w.vel.x += dx * push.wreck * force; w.vel.z += dz * push.wreck * force; continue; }
      for (const item of shove) if (!item.wreck) { item.wreck = w; item.root = w.root; item.vx = dx * push.wreck * force; item.vz = dz * push.wreck * force; item.left = push.lasts; break; }
    }
  }
  function sweep(each, piece, at, far) {
    const { x, z } = each.spot.value, d = away(each, at.x, at.z);
    if (d > far) return false;
    each.hit.add(piece);
    const force = 1 - d / radius, dx = d > .1 ? (at.x - x) / d : 1, dz = d > .1 ? (at.z - z) / d : 0;
    piece.vel.x += dx * push.debris * force; piece.vel.z += dz * push.debris * force; piece.vel.y += push.lift * force;
    return true;
  }
  /** 땅에 선 잔해는 원래 움직이지 않는다. 짧게 밀려나고, 건물에 닿으면 멈춘다. */
  function slide(dt) {
    for (const item of shove) {
      const { wreck } = item;
      if (!wreck) continue;
      item.left -= dt;
      if (item.left <= 0 || wreck.root !== item.root) { item.wreck = item.root = null; continue; }
      const at = wreck.root.position, ease = item.left / push.lasts, px = at.x + item.vx * ease * dt, pz = at.z + item.vz * ease * dt;
      if (near(px, pz, wreck.radius).some(b => !b.isDeck && !b.over && b.state === 'intact' && gap(b, px, pz) < wreck.radius * .6)) { item.wreck = item.root = null; continue; }
      const rest = at.y - land(at.x, at.z);
      at.set(px, land(px, pz) + rest, pz);
      wreck.baseY = at.y;
    }
  }

  function strike(x, z) {
    if (!ready() || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const each = pool.dequeue();
    each.time = 0; each.struck = false;
    each.spot.value.set(x, land(x, z), z);
    each.mass.position.copy(each.spot.value); each.beam.position.copy(each.spot.value);
    each.turn.value = Math.random() * 6.283;
    live.push(each);
    playRodDescent();
    return true;
  }
  function step(dt) {
    now += dt; veil = 0;
    if (!live.length) return;
    for (let i = live.length - 1; i >= 0; i--) {
      const each = live[i];
      each.time += dt;
      const t = each.time - fall;
      if (t >= 0 && !each.struck) impact(each);
      if (t >= 0 && (each.next < each.count || t * front < radius + front * .5)) reach(each, Math.min(radius, t * front), 1);
      each.head.value = Math.max(0, rods.drop * (1 - Math.max(0, each.time) / fall));
      each.beam.position.y = each.spot.value.y + each.head.value;
      each.life.value = t < 0 ? 1 : Math.max(0, 1 - t / rods.trail);
      each.beam.material.uniforms.age.value = each.time;
      each.age.value = Math.max(0, t);
      each.beam.visible = each.life.value > 0;
      each.mass.visible = t > 0 && t < cloud.life;
      if (each.white && t >= 0) veil = Math.max(veil, flashAt(t, calm.matches));
      if (t >= cloud.life) { pool.release(each); unlist(each); }
    }
    slide(dt);
  }
  /** 구름이 화면 위로 잘릴 때만 시선을 올린다. 자리는 그대로라 땅이나 건물에 들어가지 않는다. */
  function aim(camera, dt) {
    let want = 0;
    const last = live.at(-1), t = last ? last.time - fall : -1;
    if (last && !calm.matches && t < tilt.until) {
      way.copy(last.spot.value).sub(camera.position);
      camera.getWorldDirection(ahead);
      const d = Math.hypot(way.x, way.z), flat = Math.hypot(ahead.x, ahead.z);
      if (d > 1 && flat > .5 && (way.x * ahead.x + way.z * ahead.z) / (d * flat) > .5)
        want = Math.min(tilt.most, Math.max(0, Math.atan2(way.y + (cloud.height + 12) * cloud.grow, d) - Math.asin(ahead.y) - camera.fov * Math.PI / 360));
    }
    lean += (want - lean) * Math.min(1, dt / tilt.ease * 2.2);
    if (lean < .0005) { lean = 0; return; }
    camera.rotateX(lean);
    camera.updateMatrixWorld();
  }
  /** 멈춘 동안에는 흰 막을 걷는다. 이어지면 `step` 이 지난 시간에 맞춰 다시 셈한다. */
  function pause() { veil = 0; }
  function clear() {
    for (const each of [...live]) { pool.release(each); unlist(each); }
    for (const item of shove) item.wreck = item.root = null;
    veil = lean = 0; flashed = -Infinity;
  }

  // 흰 섬광은 다 그린 화면 위의 네모 한 장이다. 밝기가 0이면 그리지 않는다.
  const white = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ name: 'Rod flash', transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { bright: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float bright; void main() { gl_FragColor = vec4(1., 1., .985, bright); }' }));
  // 움직이지 않는 정투영 카메라 앞을 늘 다 덮는다.
  white.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 2);
  const lens = new T.Camera();
  let primed = false;
  function draw(renderer) {
    // 첫 장은 투명하게 한 번 그려 셰이더를 로딩 화면 뒤에서 준비한다.
    if (veil <= 0 && primed) return;
    white.material.uniforms.bright.value = veil;
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(white, lens);
    renderer.autoClear = clears;
    // 버퍼에 그린 셰이더는 화면에 그릴 때 쓰지 못한다. 화면에 그린 때만 준비된 것으로 본다.
    primed ||= renderer.getRenderTarget() === null;
  }

  const made = {
    meshes: pool.items.flatMap(each => [each.mass, each.beam]), strike, step, aim, pause, clear, draw,
    warm(on) { for (const each of pool.items) each.mass.visible = each.beam.visible = on; },
    get veil() { return veil; }, get lean() { return lean; }, live, counts: () => pool.counts(),
    dispose() {
      clear();
      clearRods(made);
      for (const { mass, beam } of pool.items) { mass.geometry.dispose(); mass.material.dispose(); beam.material.dispose(); }
      lumpGeometry.dispose(); quad.dispose(); white.geometry.dispose(); white.material.dispose();
    },
  };
  installRods(made);
  return made;
}
const dirt = { heat: 0, soot: [.24, .19, .135], drop: 7, delay: 0, dust: [.42, .37, .3] };

/** 신의 지팡이를 (x, z)에 떨어뜨린다. 전투가 열려 있지 않으면 false 다. */
export function rodStrike(battlefield, x, z) { return battlefield.rods?.strike(x, z) ?? false; }
