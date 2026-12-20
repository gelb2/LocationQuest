// 부서질 때의 먼지와 잔조각, 벽의 금. 로딩 때 만든 버퍼(먼지 420, 조각 1400, 금 64)를 돌려 쓴다.
// 먼지와 조각의 움직임은 버텍스 셰이더가 시각으로 셈하고, 프로세서는 새로 생긴 것의 값만 적어 보낸다. 자리가 차면 가장 오래된 것부터 덮어쓴다.
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { unitLayer } from './host.js';

export const caps = { dust: 420, grit: 1400, cracks: 64 };
const pull = 14; // 조각이 떨어지는 가속도(m/s²). 원본 파편(24)보다 느려 쏟아지는 것이 눈에 남는다.

/** 값 16개씩의 고리 버퍼. `put` 은 적고, `send` 는 새로 적은 구간만 올린다. */
export function ringBuffer(geometry, names, most) {
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(most * 16), 16).setUsage(T.DynamicDrawUsage);
  names.forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, i * 4)));
  geometry.instanceCount = most;
  let at = 0, first = -1, count = 0, until = -1;
  return {
    buffer,
    put(values, birth, life) { buffer.array.set(values, at * 16); if (first < 0) first = at; count++; at = (at + 1) % most; until = Math.max(until, birth + life); },
    send() {
      if (!count) return;
      buffer.clearUpdateRanges();
      if (count >= most) buffer.addUpdateRange(0, most * 16);
      else { const head = Math.min(count, most - first); buffer.addUpdateRange(first * 16, head * 16); if (count > head) buffer.addUpdateRange(0, (count - head) * 16); }
      buffer.needsUpdate = true;
      first = -1; count = 0;
    },
    alive: clock => clock < until,
  };
}

/** 가지를 친 금 한 무늬. */
function crackPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  let state = 913;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const walk = (x, y, way, wide, left) => {
    while (left-- > 0 && wide > .5) {
      const nx = x + Math.cos(way) * (7 + random() * 9), ny = y + Math.sin(way) * (7 + random() * 9);
      ctx.strokeStyle = `rgba(14,12,11,${Math.min(.95, .4 + wide * .12)})`; ctx.lineWidth = wide;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny; way += (random() - .5) * 1.3; wide *= .93;
      if (random() < .28) walk(x, y, way + (random() < .5 ? -1 : 1) * (.6 + random() * .7), wide * .7, left * .6);
    }
  };
  for (let i = 0; i < 7; i++) walk(128, 128, i / 7 * 6.28 + random() * .6, 6.5, 15);
  return new T.CanvasTexture(canvas);
}

export function makeDust(cloud) {
  const clock = { value: 0 }, day = { value: 1 }; // day: 햇빛의 세기. 밤의 먼지는 어둡다
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const puffs = ringBuffer(quad, ['from', 'go', 'look', 'tint'], caps.dust);
  const mesh = new T.Mesh(quad, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { clock, day, cloud: { value: cloud } },
    // from: 자리·태어난 시각, go: 속도·수명, look: 처음 크기·끝 크기·회전·농도, tint: 색·불티인지
    vertexShader: `uniform float clock; attribute vec4 from, go, look, tint; varying vec2 at; varying vec4 color; varying float fire;
      void main() {
        float t = clock - from.w, u = go.w > 0. ? t / go.w : 2.;
        at = position.xy + .5; fire = tint.w; color = vec4(0.);
        if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 p = from.xyz + go.xyz * (1. - exp(-1.7 * t)) / 1.7;
        p.y += fire > .5 ? -4. * t * t : .22 * t * t / (1. + .4 * t);
        vec4 eye = viewMatrix * vec4(p, 1.);
        float grown = 1. - (1. - u) * (1. - u), turn = look.z * (1. + .35 * t), c = cos(turn), s = sin(turn);
        eye.xy += mat2(c, s, -s, c) * position.xy * mix(look.x, look.y, grown);
        // 카메라 앞을 덮는 먼지는 옅게 해 화면을 가리지 않고, 채우는 화소도 줄인다.
        color = vec4(tint.rgb, look.w * smoothstep(0., .1, u) * pow(1. - u, 1.3) * smoothstep(4., 18., -eye.z));
        gl_Position = projectionMatrix * eye;
        // 깊이만 반지름만큼 앞으로 당긴다. 벽에 걸친 먼지 판이 세모로 잘리지 않는다.
        eye.z = min(eye.z + mix(look.x, look.y, grown) * .5, -1.);
        vec4 ahead = projectionMatrix * eye;
        gl_Position.z = ahead.z / ahead.w * gl_Position.w;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at; varying vec4 color; varying float fire;
      void main() {
        vec4 texel = texture2D(cloud, at);
        float a = 1. - pow(1. - min(1., texel.a * color.a), 2.2);
        if (a < .006) discard;
        gl_FragColor = vec4(texel.rgb * color.rgb * (fire > .5 ? 1. : day) * a, fire > .5 ? 0. : a);
      }`,
  }));
  mesh.name = 'Battle dust'; mesh.renderOrder = 2;

  const box = new T.BoxGeometry(1, 1, 1), chip = new T.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) chip.setAttribute(name, box.attributes[name]);
  chip.setIndex(box.index);
  const chips = ringBuffer(chip, ['from', 'go', 'look', 'tint'], caps.grit);
  const material = new T.MeshStandardMaterial({ name: 'Battle grit', roughness: .94 });
  material.onBeforeCompile = shader => {
    shader.uniforms.clock = clock;
    // look: 세 변의 길이·바닥 높이, tint: 색·도는 빠르기
    shader.vertexShader = `uniform float clock; attribute vec4 from, go, look, tint; varying vec3 gritTone;
      mat3 tumble(float a) { vec3 k = normalize(vec3(sin(from.x * 9.), .4 + fract(from.z), cos(from.w * 17.))); float c = cos(a), s = sin(a), d = 1. - c;
        return mat3(k.x*k.x*d+c, k.y*k.x*d+k.z*s, k.z*k.x*d-k.y*s, k.x*k.y*d-k.z*s, k.y*k.y*d+c, k.z*k.y*d+k.x*s, k.x*k.z*d+k.y*s, k.y*k.z*d-k.x*s, k.z*k.z*d+c); }\n` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `float gritAge = clock - from.w, gritPart = go.w > 0. ? gritAge / go.w : 2.;
        float gritDrop = max(0., from.y - look.w), gritLand = (go.y + sqrt(go.y * go.y + ${(2 * pull).toFixed(1)} * gritDrop)) / ${pull.toFixed(1)}, gritFlown = clamp(gritAge, 0., gritLand);
        mat3 gritTurn = tumble(tint.w * gritFlown);
        vec3 objectNormal = gritTurn * normal;`)
      .replace('#include <begin_vertex>', `gritTone = tint.rgb;
        vec3 transformed = gritTurn * (position * look.xyz) * (gritPart < 0. || gritPart >= 1. ? 0. : 1. - smoothstep(.62, 1., gritPart));
        transformed += vec3(from.x + go.x * gritFlown, from.y + go.y * gritFlown - ${(pull / 2).toFixed(1)} * gritFlown * gritFlown, from.z + go.z * gritFlown);`);
    shader.fragmentShader = 'varying vec3 gritTone;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= gritTone;');
  };
  material.customProgramCacheKey = () => 'battle-grit';
  const grit = new T.Mesh(chip, material);
  grit.name = 'Battle grit'; grit.receiveShadow = true;
  for (const each of [mesh, grit]) { each.frustumCulled = false; each.visible = false; each.layers.set(unitLayer); }

  const cracked = new T.MeshBasicMaterial({ name: 'Battle cracks', map: crackPicture(), transparent: true, depthWrite: false, forceSinglePass: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const plane = new T.PlaneGeometry(1, 1), cracks = Array.from({ length: caps.cracks }, () => { const each = new T.Mesh(plane, cracked); each.name = 'Battle crack'; each.layers.set(unitLayer); each.renderOrder = 1; return each; });
  let next = 0;

  const r = Math.random;
  /** 먼지 한 덩이. `tone` 은 밝기(0~1), `fire` 는 불티다. */
  field.puff = (x, y, z, vx, vy, vz, size, grown, life, opacity, tone = .5, fire = false, delay = 0) => {
    const shade = tone * (.85 + r() * .3), birth = clock.value + delay;
    puffs.put([x, y, z, birth, vx, vy, vz, life, size, grown, r() * 6.3, opacity, ...fire ? [2.6, 1.05, .22, 1] : [shade * 1.04, shade, shade * .93, 0]], birth, life);
  };
  /** 떨어지는 잔조각 하나. 바닥에 멈췄다가 줄어들어 사라진다. `hue` 는 선형 색이다. */
  field.grain = (x, y, z, vx, vy, vz, size, life, hue, floor = field.land(x, z)) => {
    const tone = .75 + r() * .5, birth = clock.value;
    chips.put([x, y, z, birth, vx, vy, vz, life, size * (.6 + r() * .9), size * (.35 + r() * .6), size * (.6 + r() * .9), floor + size * .2, hue[0] * tone, hue[1] * tone, hue[2] * tone, (r() - .5) * 16], birth, life);
  };
  /** 벽에 금 하나를 붙인다. 떼어 낸 건물에 매달려 함께 떨리고 기운다. */
  field.crack = (b, x, y, z, nx, nz, size) => {
    if (!b.pivot) return;
    const each = cracks[next];
    next = (next + 1) % cracks.length;
    // 금이 난 층에 매단다. 층이 무너지면 함께 사라진다.
    const high = y - b.baseY, tier = b.tiers.find(each => high >= each.localY && high < each.localY + each.h) ?? b.tiers[0];
    if (!tier) return;
    tier.grp.add(each);
    each.position.set(x - b.x + nx * .07, high - tier.localY, z - b.z + nz * .07);
    each.rotation.set(0, Math.atan2(nx, nz), r() * 6.3, 'YXZ');
    each.scale.setScalar(size);
  };
  return {
    mesh, grit, cracks,
    light(share) { day.value = share; },
    update(now) { clock.value = now; puffs.send(); chips.send(); mesh.visible = puffs.alive(now); grit.visible = chips.alive(now); },
  };
}
