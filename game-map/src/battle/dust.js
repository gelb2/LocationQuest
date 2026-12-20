// 부서질 때의 먼지와 잔조각, 벽의 금. 로딩 때 만든 버퍼(먼지 560, 조각 1400, 금 64)를 돌려 쓴다.
// 먼지와 조각의 움직임은 버텍스 셰이더가 시각으로 셈하고, 프로세서는 새로 생긴 것의 값만 적어 보낸다. 자리가 차면 가장 오래된 것부터 덮어쓴다.
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { unitLayer } from './host.js';

export const caps = { dust: 560, grit: 1400, cracks: 64 };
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

/** 뭉게구름 여덟 장. 큰 공에 작은 공을 거듭 붙여 만든 덩이를 앞에서 본 그림이다. 빨강·초록은 면의 방향, 파랑은 주름의 밝기, 투명도는 두께다. */
const atlas = { side: 256, across: 4, down: 2 };
function billows() {
  const { side, across, down } = atlas, width = side * across, data = new Uint8Array(width * side * down * 4);
  let state = 7321;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const high = new Float32Array(side * side), nx = new Float32Array(side * side), ny = new Float32Array(side * side), soft = new Float32Array(side * side);
  const blur = (from, reach) => {
    const out = new Float32Array(side * side), line = new Float32Array(side * side);
    for (let y = 0; y < side; y++) { let sum = 0; for (let x = -reach; x < side; x++) { if (x + reach < side) sum += from[y * side + x + reach]; if (x - reach > 0) sum -= from[y * side + x - reach - 1]; if (x >= 0) line[y * side + x] = sum / (reach * 2 + 1); } }
    for (let x = 0; x < side; x++) { let sum = 0; for (let y = -reach; y < side; y++) { if (y + reach < side) sum += line[(y + reach) * side + x]; if (y - reach > 0) sum -= line[(y - reach - 1) * side + x]; if (y >= 0) out[y * side + x] = sum / (reach * 2 + 1); } }
    return out;
  };
  for (let cell = 0; cell < across * down; cell++) {
    for (const each of [high, nx, ny, soft]) each.fill(0);
    const balls = [], long = .7 + random() * .6;
    const add = (x, y, z, r, lean, level) => {
      const out = Math.hypot(x, y) + r;
      if (out > .485) { const pull = (.485 - r) / Math.hypot(x, y); x *= pull; y *= pull; }
      balls.push([x, y, z, r, lean]);
      if (level < 2) for (let i = level ? 5 : 8; i > 0; i--) { const a = random() * 6.28, up = random() * .9, flat = Math.sqrt(1 - up * up), size = r * (.34 + random() * .26); add(x + Math.cos(a) * flat * r * .9, y + Math.sin(a) * flat * r * .9, z + up * r * .8, size, [Math.cos(a) * flat, Math.sin(a) * flat], level + 1); }
    };
    for (let i = 0; i < 6; i++) { const a = random() * 6.28, d = Math.sqrt(random()) * .2; add(Math.cos(a) * d * long, Math.sin(a) * d / long, random() * .08, .11 + random() * .08, [Math.cos(a) * d * 3, Math.sin(a) * d * 3], 0); }
    for (const [x, y, z, r, lean] of balls) {
      const cx = (x + .5) * side, cy = (y + .5) * side, reach = r * side;
      for (let v = Math.max(0, Math.ceil(cy - reach)); v <= Math.min(side - 1, cy + reach); v++) for (let u = Math.max(0, Math.ceil(cx - reach)); u <= Math.min(side - 1, cx + reach); u++) {
        const dx = (u - cx) / reach, dy = (v - cy) / reach, rest = 1 - dx * dx - dy * dy;
        if (rest <= 0) continue;
        const at = v * side + u, top = z + r * Math.sqrt(rest);
        if (top <= high[at]) continue;
        high[at] = top; nx[at] = dx * .62 + lean[0] * .38; ny[at] = dy * .62 + lean[1] * .38;
      }
    }
    for (let i = 0; i < soft.length; i++) soft[i] = Math.min(1, high[i] / .12);
    const thick = blur(blur(soft, 5), 5), wide = blur(high, 11), sx = blur(nx, 2), sy = blur(ny, 2), ox = cell % across * side, oy = Math.floor(cell / across) * side;
    for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) {
      const at = v * side + u, to = ((oy + v) * width + ox + u) * 4, edge = Math.min(1, Math.min(u, v, side - 1 - u, side - 1 - v) / 8);
      data[to] = 127.5 + 127 * Math.max(-1, Math.min(1, sx[at])); data[to + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, sy[at]));
      data[to + 2] = 255 * Math.max(.3, Math.min(1, .86 + (high[at] - wide[at]) * 5)); data[to + 3] = 255 * Math.min(1, thick[at]) * edge;
    }
  }
  const texture = new T.DataTexture(data, width, side * down);
  texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
/** 모서리가 어긋난 콘크리트 덩어리. */
function chunkShape() {
  const box = new T.BoxGeometry(1, 1, 1).toNonIndexed(), at = box.attributes.position, moved = new Map();
  let state = 191;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647 - .5;
  for (let i = 0; i < at.count; i++) { const key = [at.getX(i), at.getY(i), at.getZ(i)].join(); if (!moved.has(key)) moved.set(key, [random() * .24, random() * .2, random() * .24]); const [x, y, z] = moved.get(key); at.setXYZ(i, at.getX(i) + x, at.getY(i) + y, at.getZ(i) + z); }
  box.computeVertexNormals();
  return box;
}

export function makeDust() {
  const cloud = { value: billows() }, clock = { value: 0 }, day = { value: 1 }, sun = { value: new T.Vector3(0, 1, 0) }; // day: 햇빛의 세기. 밤의 먼지는 어둡다
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const puffs = ringBuffer(quad, ['from', 'go', 'look', 'tint'], caps.dust);
  const mesh = new T.Mesh(quad, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { clock, day, sun, cloud },
    // from: 자리·태어난 시각, go: 속도·수명, look: 처음 크기·끝 크기·회전·농도, tint: 색·종류(1 은 불티, 0 아래는 먼지이고 작을수록 멀리 흐른다)
    vertexShader: `uniform float clock; uniform vec3 sun; attribute vec4 from, go, look, tint; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float fire, worn, thin;
      void main() {
        float t = clock - from.w, u = go.w > 0. ? t / go.w : 2.;
        fire = tint.w; worn = u; color = vec4(0.); spot = position.xy * 2.; ray = vec3(0.);
        float cell = floor(fract(look.z * 7.31) * 8.);
        at = (position.xy + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
        if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float drag = fire > .5 ? 1.7 : 1.7 + fire;
        vec3 p = from.xyz + go.xyz * (1. - exp(-drag * t)) / drag;
        p.y += fire > .5 ? -4. * t * t : .22 * t * t / (1. + .4 * t);
        vec4 eye = viewMatrix * vec4(p, 1.);
        float grown = 1. - (1. - u) * (1. - u), size = mix(look.x, look.y, grown), turn = look.z * (1. + .1 * t), c = cos(turn), s = sin(turn);
        mat2 spin = mat2(c, s, -s, c);
        if (fire > .5) {
          // 불티는 날아가는 쪽으로 늘인 줄기다.
          vec2 way = (viewMatrix * vec4(go.xyz * exp(-drag * t) + vec3(0., -8. * t, 0.), 0.)).xy; float fast = length(way); way = fast > .01 ? way / fast : vec2(1., 0.);
          eye.xy += way * position.x * size * (2.4 + min(9., fast * .32)) + vec2(-way.y, way.x) * position.y * size * .75;
        } else eye.xy += spin * position.xy * size;
        vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz);
        ray = vec3(toSun.xy * spin, toSun.z);
        thin = look.w < .5 ? 3.2 : 1.1; // 옅은 먼지는 그림을 흐리게 읽어 덩이의 윤곽이 서지 않게 한다
        // 카메라 앞을 덮는 먼지는 옅게 해 화면을 가리지 않고, 채우는 화소도 줄인다.
        color = vec4(tint.rgb, look.w * smoothstep(0., .07, u) * (1. - u * u) * smoothstep(4., 18., -eye.z));
        gl_Position = projectionMatrix * eye;
        // 깊이만 반지름만큼 앞으로 당긴다. 벽에 걸친 먼지 판이 세모로 잘리지 않는다.
        eye.z = min(eye.z + min(size * .5, 7.), -1.);
        vec4 ahead = projectionMatrix * eye;
        gl_Position.z = ahead.z / ahead.w * gl_Position.w;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float fire, worn, thin;
      void main() {
        if (fire > .5) { float glow = smoothstep(1., .1, abs(spot.x)) * smoothstep(1. - .75 * abs(spot.x), .0, abs(spot.y)) * color.a; if (glow < .01) discard; gl_FragColor = vec4(color.rgb * glow, 0.); return; }
        vec4 texel = texture2D(cloud, at, thin);
        // 사라질 때는 얇은 가장자리부터 뜯긴다.
        float a = smoothstep(worn * .5, worn * .5 + .85, texel.a) * min(1., color.a);
        if (a < .008) discard;
        vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy)));
        float lit = smoothstep(-.55, .95, dot(normalize(face), ray));
        vec3 shade = mix(vec3(.36, .37, .41), vec3(1.5, 1.41, 1.25), lit) * mix(.45, 1.1, texel.b);
        gl_FragColor = vec4(color.rgb * shade * day * a, a);
      }`,
  }));
  mesh.name = 'Battle dust'; mesh.renderOrder = 2;

  const box = chunkShape(), chip = new T.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) chip.setAttribute(name, box.attributes[name]);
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
  /** 먼지 한 덩이. `tone` 은 밝기(0~1)나 색이고, `fire` 는 불티, `flow` 는 바닥으로 멀리 흐르는 정도(0~1.3)다. */
  field.puff = (x, y, z, vx, vy, vz, size, grown, life, opacity, tone = .5, fire = false, delay = 0, flow = 0) => {
    const shade = .85 + r() * .3, birth = clock.value + delay, [red, green, blue] = tone.length ? tone : [tone * 1.04, tone, tone * .93];
    puffs.put([x, y, z, birth, vx, vy, vz, life, size, grown, r() * 6.3, opacity, ...fire ? [2.6, 1.05, .22, 1] : [red * shade, green * shade, blue * shade, -flow]], birth, life);
  };
  /** 떨어지는 잔조각 하나. 바닥에 멈췄다가 줄어들어 사라진다. `hue` 는 선형 색이고, `flat` 은 벽판이다. */
  field.grain = (x, y, z, vx, vy, vz, size, life, hue, flat = false) => {
    const tone = .75 + r() * .5, birth = clock.value, floor = field.land(x, z), thick = flat ? .22 + r() * .2 : size * (.35 + r() * .6);
    chips.put([x, y, z, birth, vx, vy, vz, life, size * (.6 + r() * .9), thick, size * (.6 + r() * .9), floor + thick * .5, hue[0] * tone, hue[1] * tone, hue[2] * tone, (r() - .5) * (size > 1 ? 5 : 16)], birth, life);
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
    mesh, grit, cracks, shared: { clock, day, sun, cloud },
    light(share, towards) { day.value = share; if (towards) sun.value.copy(towards); },
    update(now) { clock.value = now; puffs.send(); chips.send(); mesh.visible = puffs.alive(now); grit.visible = chips.alive(now); },
  };
}
