// 부서질 때의 먼지와 잔조각, 벽의 금. 로딩 때 만든 버퍼(먼지 560, 조각 1400, 금 64)를 돌려 쓴다.
// 먼지와 조각의 움직임은 버텍스 셰이더가 시각으로 셈하고, 프로세서는 보이는 폭발의 값만 적어 보낸다(effect-rows.js). 자리가 차면 가장 오래된 것부터 덮어쓴다.
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { atlas, billowPixels } from './billows.js';
import { effectRows } from './effect-rows.js';
import { stageGlsl, stages, view } from '../render/effect-view.js';
import { pieceStages, seePicture } from './piece-paint.js';
import { rimGlsl, rimShape, rimValues, seeRim } from './puff-rim.js';
import { unitLayer } from '../shared/unit-layers.js';
import { fitted } from '../pictures/fitted.js';
import { sizes } from '../world-real/picture-size.js';
import { wallCracks } from './wall-damage.js';

export const caps = { dust: 560, grit: 1400, cracks: 64 };
const pull = 14; // 조각이 떨어지는 가속도(m/s²). 원본 파편(24)보다 느려 쏟아지는 것이 눈에 남는다.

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
  return new T.CanvasTexture(fitted(canvas, sizes.cloud));
}

function billows(data) {
  const { across, down } = atlas, side = Math.sqrt(data.length / 4 / across / down), width = side * across;
  const texture = new T.DataTexture(data, width, side * down);
  texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
/** 모서리가 어긋난 콘크리트 덩어리. 면마다 제 법선을 든다. 꼭짓점 여덟 개를 함께 쓰면 그림자를 읽는 자리가 달라져 그림자의 경계가 바뀐다. */
export function chunkShape() {
  const box = new T.BoxGeometry(1, 1, 1).toNonIndexed(), at = box.attributes.position, moved = new Map(), chunk = new T.InstancedBufferGeometry();
  let state = 191;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647 - .5;
  for (let i = 0; i < at.count; i++) {
    const corner = [at.getX(i), at.getY(i), at.getZ(i)], key = corner.join();
    if (!moved.has(key)) moved.set(key, [random() * .24, random() * .2, random() * .24]);
    const [x, y, z] = moved.get(key);
    at.setXYZ(i, corner[0] + x, corner[1] + y, corner[2] + z);
  }
  box.computeVertexNormals();
  for (const name of ['position', 'normal']) chunk.setAttribute(name, box.attributes[name]);
  return chunk;
}

/** 화소마다 셈하던 덩이의 빛을 꼭짓점 여덟에서 셈한 값. 결의 평균은 가장자리로 갈수록 바깥을 본다(구름 그림 여덟 칸에서 잰 기울기). `edge` 는 -.5~.5 다. */
export const glowGlsl = 'float glowAt(vec2 edge, vec3 ray, float dark) { return smoothstep(dark, .95, dot(vec3(edge * 1.3, .88), ray)); }';
const bound = (box, x, y, z, across, low, high, r) => {
  box[0] = x + Math.min(0, across[0]) - r; box[1] = y + low - r; box[2] = z + Math.min(0, across[1]) - r;
  box[3] = x + Math.max(0, across[0]) + r; box[4] = y + high + r; box[5] = z + Math.max(0, across[1]) + r;
};
const across = [0, 0];
/** 먼지 한 덩이가 사라질 때까지 닿는 네모. 아래 셰이더의 움직임을 수명 끝까지 편 것이다. */
export function puffReach(row, i, box) {
  const vx = row[i + 4], vy = row[i + 5], vz = row[i + 6], life = row[i + 7], size = Math.max(row[i + 8], row[i + 9]), fire = row[i + 15] > .5;
  const drag = fire ? 1.7 : 1.7 + row[i + 15], far = drag > 1e-4 ? (1 - Math.exp(-drag * life)) / drag : life;
  across[0] = vx * far; across[1] = vz * far;
  const up = fire ? 0 : .22 * life * life / (1 + .4 * life), down = fire ? 4 * life * life : 0, streak = fire ? size * (.5 * (2.4 + Math.min(9, (Math.hypot(vx, vy, vz) + 8 * life) * .32)) + .375) : size * .7072;
  bound(box, row[i], row[i + 1], row[i + 2], across, Math.min(0, vy * far) - down, Math.max(0, vy * far) + up, streak + .02);
}
/** 카메라 앞을 덮는 먼지가 옅어지는 깊이(m)와, 그리지 않는 불투명도. */
const veil = [4, 18], least = .008, smooth = (low, high, value) => { const t = Math.min(1, Math.max(0, (value - low) / (high - low))); return t * t * (3 - 2 * t); };
/** 아래 셰이더가 통째로 지울 만큼 옅은 덩이인가. 카메라 뒤와 바로 앞의 먼지다. 셰이더와 같은 식이고, 소수의 오차만큼 덜 지운다. */
export function puffGone(row, i, now) {
  const life = row[i + 7], t = now - row[i + 3], u = t / life, kind = row[i + 15], fire = kind > .5, drag = fire ? 1.7 : 1.7 + kind;
  if (u < 0 || u >= 1) return false;
  const far = drag > 1e-4 ? (1 - Math.exp(-drag * t)) / drag : t, depth = view.depth(row[i] + row[i + 4] * far, row[i + 1] + row[i + 5] * far + (fire ? -4 * t * t : .22 * t * t / (1 + .4 * t)), row[i + 2] + row[i + 6] * far);
  return row[i + 11] * smooth(0, .07, u) * (1 - u * u) * smooth(veil[0], veil[1], depth) < least * .99;
}
/** 잔조각이 땅에 닿아 사라질 때까지 닿는 네모. */
export function chipReach(row, i, box) {
  const y = row[i + 1], vx = row[i + 4], vy = row[i + 5], vz = row[i + 6], land = (vy + Math.sqrt(vy * vy + 2 * pull * Math.max(0, y - row[i + 11]))) / pull, flown = Math.max(0, Math.min(row[i + 7], land));
  across[0] = vx * flown; across[1] = vz * flown;
  bound(box, row[i], y, row[i + 2], across, Math.min(0, vy * flown - pull / 2 * flown * flown), vy > 0 ? vy * vy / 2 / pull : 0, Math.hypot(row[i + 8], row[i + 9], row[i + 10]) * .62 + .02);
}

export function makeDust(pixels = billowPixels(sizes.cloud)) {
  const cloud = { value: billows(pixels) }, rim = rimValues(pixels), clock = { value: 0 }, day = { value: 1 }, sun = { value: new T.Vector3(0, 1, 0) }; // day: 햇빛의 세기. 밤의 먼지는 어둡다
  const quad = rimShape(new T.InstancedBufferGeometry());
  const mesh = new T.Mesh(quad, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { clock, day, sun, cloud, stageEdges: stages.blast.edges, ...rim },
    // from: 자리·태어난 시각, go: 속도·수명, look: 처음 크기·끝 크기·회전·농도, tint: 색·종류(1 은 불티, 0 아래는 먼지이고 작을수록 멀리 흐른다)
    vertexShader: `uniform float clock; uniform vec3 sun; attribute vec4 from, go, look, tint; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float fire, worn, thin, plain, glow;
      ${rimGlsl}
      ${stageGlsl}
      ${glowGlsl}
      void main() {
        float t = clock - from.w, u = go.w > 0. ? t / go.w : 2.;
        fire = tint.w; worn = u; color = vec4(0.); spot = position.xy * 2.; ray = vec3(0.); at = vec2(0.); plain = 2.; glow = 1.;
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
        }
        thin = look.w < .5 ? 3.2 : 1.1; // 옅은 먼지는 그림을 흐리게 읽어 덩이의 윤곽이 서지 않게 한다
        // 카메라 앞을 덮는 먼지는 옅게 해 화면을 가리지 않고, 채우는 화소도 줄인다.
        color = vec4(tint.rgb, look.w * smoothstep(0., .07, u) * (1. - u * u) * smoothstep(${veil.map(m => m.toFixed(1)).join()}, -eye.z));
        vec2 edge = vec2(0.);
        if (fire < .5) {
          // 가장 짙은 화소도 버릴 만큼 옅은 덩이는 그리지 않는다.
          if (color.a < ${least}) { gl_Position = vec4(2., 2., 2., 1.); return; }
          // 픽셀 셰이더가 남기는 가장 옅은 불투명도(.008)를 그림의 문턱으로 되돌린 값이다.
          float cell = floor(fract(look.z * 7.31) * 8.);
          edge = puffRim(cell, u * .5 + .85 * sqrt(.00266 / min(1., color.a)), size, -eye.z, thin);
          at = (edge + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
          plain = stageAt(max(look.x, look.y), eye.xyz).y;
          eye.xy += spin * edge * size;
        }
        vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz);
        ray = vec3(toSun.xy * spin, toSun.z);
        glow = glowAt(edge, ray, -.55);
        gl_Position = projectionMatrix * eye;
        // 깊이만 반지름만큼 앞으로 당긴다. 벽에 걸친 먼지 판이 세모로 잘리지 않는다.
        eye.z = min(eye.z + min(size * .5, 7.), -1.);
        vec4 ahead = projectionMatrix * eye;
        gl_Position.z = ahead.z / ahead.w * gl_Position.w;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float fire, worn, thin, plain, glow;
      void main() {
        if (fire > .5) { float glow = smoothstep(1., .1, abs(spot.x)) * smoothstep(1. - .75 * abs(spot.x), .0, abs(spot.y)) * color.a; if (glow < .01) discard; gl_FragColor = vec4(color.rgb * glow, 0.); return; }
        vec4 texel = texture2D(cloud, at, thin);
        // 사라질 때는 얇은 가장자리부터 뜯긴다.
        float a = smoothstep(worn * .5, worn * .5 + .85, texel.a) * min(1., color.a);
        if (a < .008) discard;
        float lit = glow;
        // 아주 작은 덩이는 꼭짓점에서 셈한 빛을 쓴다.
        if (plain > 0.) { vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy))); lit = mix(glow, smoothstep(-.55, .95, dot(normalize(face), ray)), min(1., plain)); }
        vec3 shade = mix(vec3(.36, .37, .41), vec3(1.5, 1.41, 1.25), lit) * mix(.45, 1.1, texel.b);
        gl_FragColor = vec4(color.rgb * shade * day * a, a);
      }`,
  }));
  mesh.name = 'Battle dust'; mesh.renderOrder = 2; seeRim(mesh, () => rim.tall);

  const chip = chunkShape();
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
        float gritLeft = gritPart < 0. || gritPart >= 1. ? 0. : 1. - smoothstep(.62, 1., gritPart);
        vec3 transformed = gritTurn * (position * look.xyz) * gritLeft;
        transformed += vec3(from.x + go.x * gritFlown, from.y + go.y * gritFlown - ${(pull / 2).toFixed(1)} * gritFlown * gritFlown, from.z + go.z * gritFlown);`);
    shader.fragmentShader = 'varying vec3 gritTone;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= gritTone;');
    // 다른 파편과 같은 단계다. 조각의 긴 변으로 화소를 잰다. 사라지며 줄어드는 조각은 지금 남은 크기로 잰다.
    pieceStages(material, shader, 'nearness = stageAt(max(look.x, max(look.y, look.z)) * gritLeft, mvPosition.xyz);');
  };
  material.customProgramCacheKey = () => 'battle-grit';
  const grit = new T.Mesh(chip, material);
  grit.name = 'Battle grit'; grit.receiveShadow = true; grit.onBeforeRender = seePicture;
  for (const each of [mesh, grit]) { each.visible = false; each.layers.set(unitLayer); }
  const puffs = effectRows(mesh, caps.dust, puffReach, stages.blast.end, { effect: 'dust', faint: { from: veil[1], gone: puffGone } }), chips = effectRows(grit, caps.grit, chipReach, stages.blast.end, { trim: true });

  const cracked = new T.MeshBasicMaterial({ name: 'Battle cracks', map: crackPicture(), transparent: true, depthWrite: false, forceSinglePass: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const plane = new T.PlaneGeometry(1, 1), cracks = new T.InstancedMesh(plane, cracked, caps.cracks);
  cracks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  cracks.name = 'Battle crack'; cracks.renderOrder = 1; cracks.count = 0; cracks.layers.set(unitLayer);
  const stand = new T.Matrix4();
  // 자세만 맡는 물체라 장면에 넣지 않는다.
  field.wallCracks = wallCracks(Array.from({ length: caps.cracks }, () => new T.Object3D()), cracks);

  const r = Math.random;
  /** 먼지 한 덩이. `tone` 은 밝기(0~1)나 색이고, `fire` 는 불티, `flow` 는 바닥으로 멀리 흐르는 정도(0~1.3)다. */
  field.puff = (x, y, z, vx, vy, vz, size, grown, life, opacity, tone = .5, fire = false, delay = 0, flow = 0) => {
    const shade = .85 + r() * .3, birth = clock.value + delay, rotation = r() * 6.3;
    if (fire) {
      puffs.put(x, y, z, birth, vx, vy, vz, life, size, grown, rotation, opacity, 2.6, 1.05, .22, 1);
      return;
    }
    const red = tone.length ? tone[0] : tone * 1.04, green = tone.length ? tone[1] : tone, blue = tone.length ? tone[2] : tone * .93;
    puffs.put(x, y, z, birth, vx, vy, vz, life, size, grown, rotation, opacity, red * shade, green * shade, blue * shade, -flow);
  };
  /** 떨어지는 잔조각 하나. 바닥에 멈췄다가 줄어들어 사라진다. `hue` 는 선형 색이고, `flat` 은 벽판이다. */
  field.grain = (x, y, z, vx, vy, vz, size, life, hue, flat = false) => {
    const tone = .75 + r() * .5, birth = clock.value, floor = field.land(x, z), thick = flat ? .22 + r() * .2 : size * (.35 + r() * .6);
    chips.put(x, y, z, birth, vx, vy, vz, life,
      size * (.6 + r() * .9), thick, size * (.6 + r() * .9), floor + thick * .5,
      hue[0] * tone, hue[1] * tone, hue[2] * tone, (r() - .5) * (size > 1 ? 5 : 16));
  };
  /** 벽에 금 하나를 붙인다. 떼어 낸 건물에 매달려 함께 떨리고 기운다. */
  field.crack = (b, x, y, z, nx, nz, size) => {
    if (!b.pivot) return;
    // 금이 난 층에 매단다. 층이 무너지면 함께 사라진다.
    const high = y - b.baseY, layer = Math.max(0, b.tiers.findIndex(each => high >= each.localY && high < each.localY + each.h));
    const tier = b.tiers[layer];
    if (!tier) return;
    const each = field.wallCracks.take(b, layer);
    each.position.set(x - b.x + nx * .07, high - tier.localY, z - b.z + nz * .07);
    each.rotation.set(0, Math.atan2(nx, nz), r() * 6.3, 'YXZ');
    each.scale.setScalar(size);
  };
  return {
    mesh, grit, cracks, shared: { clock, day, sun, cloud, rim },
    light(share, towards) { day.value = share; if (towards) sun.value.copy(towards); },
    update(now) { clock.value = now; },
    /** 카메라가 정해진 뒤 보이는 폭발만 보낸다. */
    look() { puffs.look(clock.value); chips.look(clock.value); },
    rehearse(spot) { puffs.rehearse(spot); chips.rehearse(spot); cracks.setMatrixAt(0, stand.setPosition(spot)); cracks.count = 1; },
    puffs, chips,
  };
}
