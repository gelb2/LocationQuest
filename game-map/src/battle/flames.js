// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 방향과 길이가 있는 불길. 빛 공을 겹치는 대신 뻗는 쪽으로 길게 그리고, 잡음 그림으로 가장자리를 찢는다.
// 흰 노랑에서 주황, 검붉음을 거쳐 그을음으로 식는다(포구의 섬광은 붉어지기 전에 사라진다). 열이 없는 것은 흙 줄기다. 버퍼는 로딩 때 만들고 움직임은 버텍스 셰이더가 셈한다.
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { effectRows } from '../render/effect-rows.js';
import { stageGlsl, stages } from '../render/effect-view.js';
import { flamePictureGlsl, flameSheet, sheetCellGlsl } from './flame-sheet.js';
import { seeRim } from '../render/puff-rim.js';
import { unitLayer } from '../shared/unit-layers.js';

export const most = 240;

/** 이어 붙는 잡음 한 장: 빨강은 굵은 결, 초록은 잔결이다. 파랑은 두 배 촘촘한 잔결이라, 굵은 결을 읽는 자리에서 잔결까지 한 번에 읽는다. */
export function noiseMap() {
  const side = 128, data = new Uint8Array(side * side * 4);
  let state = 5381;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const layer = cells => { const grid = Float32Array.from({ length: cells * cells }, random), ease = t => t * t * (3 - 2 * t); return (x, y) => { const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j), at = (p, q) => grid[q % cells * cells + p % cells]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const mix = sizes => { const layers = sizes.map(layer); return (x, y) => layers.reduce((sum, one, i) => sum + one(x, y) / 2 ** i, 0) / layers.reduce((sum, _, i) => sum + 1 / 2 ** i, 0); };
  const coarse = mix([4, 8, 16, 32]), fine = mix([12, 24, 48]);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const at = (y * side + x) * 4, sharp = v => 255 * Math.max(0, Math.min(1, (v - .5) * 2.1 + .5)); data[at] = sharp(coarse(x / side, y / side)); data[at + 1] = sharp(fine(x / side, y / side)); data[at + 2] = sharp(fine(x * 2 / side, y * 2 / side)); data[at + 3] = 255; }
  const texture = new T.DataTexture(data, side, side);
  texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

/** 뻗는 불길의 모양과 색. 스프라이트의 불꽃(sprites.js)도 같은 식을 쓴다. `at` 은 (뿌리 0 → 끝 1, 가운데 0 → 가장자리 ±1), `stage` 는 정점이 정한 단계다(effect-view.js).
 * 덮는 몫을 곱한 색을 준다. 작은 것은 잡음을 한 번만 읽고, 아주 작은 것은 구운 그림을 한 번 읽는다. */
export const flameGlsl = `uniform sampler2D noise;
  ${flamePictureGlsl}
  // heat 가 1 보다 크면 포구의 섬광이다: 흰 노랑일 때만 보이고 주황·빨강으로 식기 전에 사라진다.
  vec4 burning(vec2 at, float seed, float age, float heat, vec3 soot, float often) {
    float flash = step(1.01, heat); heat -= flash;
    vec4 wave = texture2D(noise, vec2(at.x * .85 - age * 1.6 + seed, at.y * .42 + seed * 3.7));
    float coarse = wave.r, fine = wave.b;
    if (often > 0.) fine = mix(fine, texture2D(noise, vec2(at.x * 1.9 - age * 2.6 + seed * 5.1, at.y * .9 - seed)).g, min(1., often));
    float body = pow(max(at.x, 0.), .42) * pow(max(1. - at.x, 0.), .72) * 1.62;
    // 끝으로 갈수록 결이 깊게 파여 여러 갈래로 갈라진다.
    float edge = body * (.42 + 1.05 * coarse) - abs(at.y + (fine - .5) * .5 * at.x) - smoothstep(.3, 1., at.x) * (1. - fine) * .62 - age * .34;
    if (heat < .01) edge = body * (.3 + 1.25 * coarse) - abs(at.y + (fine - .5) * 1.1 * at.x) - (1. - fine) * (.18 + .75 * at.x) - age * .3;
    float hot = clamp((edge * 1.9 + (1. - at.x) * .32) * (1. - min(1., age * 2.1)) * heat, 0., 1.);
    // 식은 자리는 연기처럼 옅고 가장자리가 풀린다. 흙 줄기(heat 0)는 그대로 짙다.
    float cold = heat > .01 ? 1. - smoothstep(.03, .22, hot) : 0.;
    float a = smoothstep(0., .13 + .5 * cold + (heat > .01 ? 0. : .16), edge) * (1. - smoothstep(.72, 1., age)) * (1. - .55 * cold * smoothstep(.25, .8, age));
    a *= mix(1., smoothstep(.36, .6, hot), flash);
    vec3 tone = mix(soot, vec3(.62, .07, .012), smoothstep(.02, .16, hot));
    tone = mix(tone, vec3(2.3, .62, .07), smoothstep(.14, .38, hot));
    tone = mix(tone, vec3(3.3, 1.75, .42), smoothstep(.36, .66, hot));
    tone = mix(tone, vec3(3.9, 3.1, 1.9), smoothstep(.68, .95, hot));
    return vec4(tone * a, a);
  }
  vec4 flame(vec2 at, float seed, float age, float heat, vec3 soot, vec2 stage, vec2 cell) {
    // 두 그림을 함께 읽지 않게, 여유 안에서는 불길마다 다른 자리에서 바뀐다.
    return stage.y <= fract(seed * 91.7) ? flamePicture(at, cell, soot) : burning(at, seed, age, heat, soot, stage.x);
  }`;

/** 불길 하나가 사라질 때까지 닿는 네모. 옆으로 벌어지거나 뒤로 뭉치는 것까지 뿌리를 둘러싼 공으로 잡고, 떨어져 나가는 거리와 처지는 높이를 더한다. */
export function flameReach(row, i, box) {
  const life = row[i + 7], long = row[i + 8], wide = row[i + 9] * 1.3, drop = row[i + 15] * life * life, away = long * .5;
  const r = Math.hypot(1.01 * Math.max(long + .45 * Math.abs(drop), 2.4 * wide), .5 * wide) + .02;
  for (let k = 0; k < 3; k++) { const run = row[i + 4 + k] * away; box[k] = row[i + k] + Math.min(0, run) - r; box[k + 3] = row[i + k] + Math.max(0, run) + r; }
  box[1] -= .55 * Math.max(0, drop); box[4] += .55 * Math.max(0, -drop);
}

/** `noise` 는 `noiseMap`, `sheet` 는 그것으로 구운 그림이다. */
export function makeFlames(light, noise, sheet = noise && flameSheet(noise)) {
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([0, -.5, 0, 1, -.5, 0, 1, .5, 0, 0, .5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const tall = light.rim?.tall ?? { value: 1 };
  const mesh = new T.Mesh(quad, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { clock: light.clock, day: light.day, noise: { value: noise }, sheet: { value: sheet }, tall, stageEdges: stages.blast.edges },
    // from: 뿌리·태어난 시각, go: 방향·수명, look: 길이·폭·씨앗·열, tint: 그을음이나 흙의 색·무게(끝이 처지는 정도)
    vertexShader: `uniform float clock, tall; attribute vec4 from, go, look, tint; varying vec2 at, stage, cell; varying vec4 state; varying vec3 soot; varying float far;
      ${stageGlsl}
      ${sheetCellGlsl}
      void main() {
        float t = clock - from.w, u = go.w > 0. ? t / go.w : 2.;
        at = vec2(position.x, position.y * 2.); state = vec4(look.z, u, look.w, 1.); soot = tint.rgb; far = 0.; stage = vec2(-1.); cell = sheetCell(u, look.z, look.w);
        if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float grown = 1. - exp(-11. * u), size = look.x * grown / .99999;
        // 뿌리는 잠시 붙어 있다가 앞으로 떨어져 나간다.
        vec3 root = from.xyz + go.xyz * look.x * .5 * smoothstep(.25, 1., u);
        vec3 tip = root + go.xyz * size; tip.y -= tint.w * t * t; root.y -= tint.w * t * t * .55;
        vec4 a = viewMatrix * vec4(root, 1.), b = viewMatrix * vec4(tip, 1.);
        vec2 way = b.xy - a.xy; float seen = length(way);
        // 시선과 나란히 뻗는 것은 겹쳐 둥글게 뭉친다. 그만큼 가늘게 하고 저마다 다른 쪽으로 벌려 뾰족한 별 모양이 되게 한다.
        float end = 1. - smoothstep(.2, .75, seen / max(size, .01)), fan = (fract(look.z * 17.3) - .5) * 4.6 * end, fc = cos(fan), fs = sin(fan);
        way = mat2(fc, fs, -fs, fc) * (seen > .001 ? way / seen : vec2(1., 0.));
        float wide = look.y * (.55 + .75 * grown) * (1. - .5 * end), reach = max(seen, wide * 2.4);
        vec4 eye = mix(a, b, position.x);
        eye.xy = a.xy + way * reach * (position.x * 1.04 - .03) + vec2(-way.y, way.x) * position.y * wide;
        // 다 자랐을 때 화면에서 차지하는 길이로 단계를 정한다. 시선 쪽으로 뻗는 것은 짧게 보인다.
        far = -eye.z; stage = stageAt(max(look.x * length((viewMatrix * vec4(go.xyz, 0.)).xy), look.y * 3.12 * (1. - .5 * end)), a.xyz);
        gl_Position = projectionMatrix * eye;
        eye.z = min(eye.z + min(wide, 3.), -1.); // 벽이나 땅에 잘려 곧은 선이 생기지 않게 앞으로 당긴다
        vec4 ahead = projectionMatrix * eye;
        gl_Position.z = ahead.z / ahead.w * gl_Position.w;
      }`,
    fragmentShader: `uniform float day; varying vec2 at, stage, cell; varying vec4 state; varying vec3 soot; varying float far;
      ${flameGlsl}
      void main() {
        vec4 fire = flame(at, state.x, state.y, state.z, soot * day, stage, cell) * smoothstep(2.5, 9., far);
        if (fire.a < .01) discard;
        gl_FragColor = fire;
      }`,
  }));
  mesh.name = 'Battle flames'; mesh.renderOrder = 3; mesh.visible = false; mesh.layers.set(unitLayer); seeRim(mesh, () => tall);
  // 건카메라는 본 화면 밖의 불길도 그린다. 같은 버퍼를 끝까지 읽는다.
  const sight = new T.Mesh(new T.InstancedBufferGeometry().copy(quad), mesh.material);
  sight.name = 'Battle flames'; sight.renderOrder = 3; sight.layers = mesh.layers;
  const rows = effectRows(mesh, most, flameReach, stages.blast.end, { sight, effect: 'flame' });

  const r = Math.random, spread = n => (r() - .5) * n, clock = light.clock;
  const d = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), skyward = new T.Vector3(0, 1, 0);
  const defaults = {}, smoke = [.075, .064, .056], settings = {}, tint = [0, 0, 0];
  // 방향과 마찬가지로 색과 옵션도 flame 또는 puff가 바로 읽고 그 자리에서 버퍼에 쓴다.
  function options(heat, soot = smoke, drop = 0, delay = 0) {
    settings.heat = heat; settings.soot = soot; settings.drop = drop; settings.delay = delay;
    return settings;
  }
  function color(red, green, blue) {
    tint[0] = red; tint[1] = green; tint[2] = blue;
    return tint;
  }
  /** 불길 하나: 뿌리 (x, y, z) 에서 방향 `dir` 로 `long` 미터. `heat` 0 은 흙이나 연기 줄기다. */
  field.flame = (x, y, z, dir, long, wide, life, { heat = 1, soot = smoke, drop = 0, delay = 0 } = defaults) => {
    const birth = clock.value + delay, length = Math.hypot(dir.x, dir.y, dir.z) || 1;
    rows.put(x, y, z, birth, dir.x / length, dir.y / length, dir.z / length, life,
      long, wide, r(), heat, soot[0], soot[1], soot[2], drop);
  };
  /** 다음 cone 호출 전에 버퍼에 기록하는 임시 방향. */
  function cone(axis, open, around = r() * 6.283) {
    d.copy(axis).normalize();
    side.set(d.y, -d.x, 0); if (side.lengthSq() < .01) side.set(0, d.z, -d.y); side.normalize(); up.crossVectors(d, side);
    return d.multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open) * Math.cos(around)).addScaledVector(up, Math.sin(open) * Math.sin(around));
  }
  const earthy = () => { const share = .62 + r() * .6; return color(earth[0] * share, earth[1] * share, earth[2] * share); };
  const wallTone = hue => color(.16 + hue[0] * .8, .16 + hue[1] * .8, .16 + hue[2] * .8);
  const earth = [.27, .205, .135], grime = [.11, .092, .078], ash = [.06, .054, .05];
  const wall = [.36, .34, .31], plaster = [.4, .375, .33], powder = [.2, .155, .125], soil = [.42, .37, .3];

  /** 주포: 앞으로 뻗는 불길과 앞질러 나가는 가는 줄기, 제퇴기 양옆으로 갈라지는 불길, 이어진 포연. */
  field.muzzle = (at, dir, right, above) => {
    const put = (way, long, wide, life, off, more) => field.flame(at.x + dir.x * off, at.y + dir.y * off, at.z + dir.z * off, way, long, wide, life, more);
    put(cone(dir, .03), 8.5, 2.9, .22, .1, options(2));
    for (let i = 0; i < 2; i++) put(cone(dir, .1 + r() * .1), 6 + r() * 2.4, 1.9 + r() * .6, .18 + r() * .05, .2, options(2, smoke, 0, r() * .02));
    for (let i = 0; i < 5; i++) put(cone(dir, .14 + r() * .26), 5 + r() * 4, .55 + r() * .5, .14 + r() * .06, .4, options(1.95));
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const way = d.copy(right).multiplyScalar(s).addScaledVector(dir, i ? .55 : -.3).addScaledVector(above, spread(.5)); put(way, 3.6 + r() * 1.7, 1 + r() * .5, .18 + r() * .07, -.05, options(1.95)); }
    put(d.copy(above).addScaledVector(dir, .35).addScaledVector(right, spread(.6)), 2.8 + r(), .9, .17, 0, options(1.9));
    for (let i = 0; i < 16; i++) {
      const far = i / 16, v = 4 + (1 - far) * 10 + r() * 6, off = .8 + far * 12 + spread(1.6), a = r() * 6.283, w = .4 + far * 1.5;
      const x = at.x + dir.x * off + (right.x * Math.cos(a) + above.x * Math.sin(a)) * w, y = at.y + dir.y * off + Math.sin(a) * w, z = at.z + dir.z * off + (right.z * Math.cos(a) + above.z * Math.sin(a)) * w, out = 1.5 + r() * 2.5;
      field.puff(x, y, z, dir.x * v + right.x * Math.cos(a) * out, dir.y * v + Math.sin(a) * out + .9, dir.z * v + right.z * Math.cos(a) * out, 1.7 + far * 1.3, 5.6 + r() * 3.4 + far * 2, 1.7 + r() * 1.6, .62 + r() * .25, r() < .35 ? powder : .26 + r() * .24, false, .05 + far * .05 + r() * .06, .5);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const v = 6 + r() * 11, on = -2.4 + i * 1.1 + spread(.8), back = -5 + i * 3.4 + spread(3); field.puff(at.x + dir.x * on, at.y + dir.y * on + spread(.6), at.z + dir.z * on, right.x * s * v + dir.x * back, spread(2.6) + .6, right.z * s * v + dir.z * back, .8, 2.2 + r() * 2.2, .5 + r() * .6, .42, .34 + r() * .16, false, .04 + r() * .06); }
    for (let i = 0; i < 14; i++) { const way = cone(dir, r() * .34), v = 24 + r() * 34; field.puff(at.x + dir.x, at.y + dir.y, at.z + dir.z, way.x * v, way.y * v, way.z * v, .16, .04, .35 + r() * .45, 1, 1, true, .02); }
    // 포구 앞바닥에서 양옆과 앞으로 밀려나는 흙먼지. 방향마다 세기가 다르다.
    const gx = at.x + dir.x * 3, gz = at.z + dir.z * 3, gy = field.height(gx, gz, at.y);
    if (at.y - gy < 9) for (let i = 0; i < 9; i++) { const a = r() < .75 ? (r() < .5 ? -1 : 1) * (1.1 + r() * .7) : spread(1.2), c = Math.cos(a), s = Math.sin(a), v = (5 + r() * 12) * (.5 + .5 * Math.abs(Math.sin(a * 2.3 + at.x))); field.puff(gx + spread(3), gy + .5, gz + spread(3), (dir.x * c - dir.z * s) * v, .5 + r() * 1.2, (dir.x * s + dir.z * c) * v, 1.3, 4.2 + r() * 3.2, 1.3 + r() * 1.2, .44, soil, false, r() * .08, .5); }
  };
  /** 짧고 뾰족한 총구 불꽃: 앞으로 하나, 옆으로 갈라진 작은 것 둘. */
  field.spit = (at, dir, size) => {
    field.flame(at.x, at.y, at.z, cone(dir, r() * .06), size * (2.2 + r()), size * .62, .07 + r() * .03, options(2));
    for (let i = 0; i < 2; i++) field.flame(at.x, at.y, at.z, cone(dir, .45 + r() * .5), size * (.8 + r() * .6), size * .3, .05 + r() * .03, options(1.9));
  };

  const wallNormal = new T.Vector3(), impactNormal = new T.Vector3();
  let struck;
  /** 포탄이 맞은 순간(원본 update.js 의 onHit 자리). 무엇에 어느 쪽으로 맞았는지 적어 둔다. */
  field.strike = (what, normal, b) => { struck = { what, normal: normal ? impactNormal.copy(normal) : undefined, b, at: field.clock }; };
  /** 벽에서 가장 가까운 변의 바깥 방향. 지붕에 맞으면 위다. */
  function outward(b, p) {
    const out = wallNormal.set(0, 1, 0);
    if (p.y > b.baseY + b.h - .6) return out;
    let least = Infinity;
    for (let i = 1; i < b.ring.length; i++) { const [ax, az] = b.ring[i - 1], dx = b.ring[i][0] - ax, dz = b.ring[i][1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / l)), gap = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t); if (gap < least) { least = gap; out.set(dz, 0, -dx).normalize(); } }
    return out;
  }
  function surface(p) {
    if (struck && field.clock - struck.at < .02) { const now = struck; struck = undefined; return now; }
    const b = field.near(p.x, p.z, 2).find(o => !o.isDeck && field.gap(o, p.x, p.z) < 1.1 && p.y < o.baseY + o.h + 1 && (!o.over || p.y > o.baseY - 1.5) && o.state === 'intact');
    if (b) return { what: '건물', normal: outward(b, p), b };
    return { what: p.y - field.height(p.x, p.z, p.y) > .6 ? '차량' : '땅' };
  }
  field.outward = outward;
  /** 폭발 하나(원본 spawnImpactExplosion 자리). 맞은 것에 따라 불길이 뻗는 쪽과 튀는 것이 다르다. */
  field.blast = (p, scale) => {
    const { what, normal, b } = surface(p), s = Math.max(.45, scale), { x, y, z } = p;
    const many = (n, run) => { for (let i = Math.max(1, Math.round(n * Math.min(1.25, .35 + s * .65))); i > 0; i--) run(i); };
    const spark = (axis, open, n, speed) => many(n, () => { const way = cone(axis, r() * open), v = speed * (.4 + r() * .8); field.puff(x + way.x * .4, y + way.y * .4, z + way.z * .4, way.x * v, way.y * v + 2, way.z * v, .15, .04, .35 + r() * .5, 1, 1, true); });
    if (what === '건물') {
      const n = normal, hue = b?.hue ?? wall;
      many(3, () => field.flame(x, y, z, cone(n, r() * .3), (5 + r() * 3) * s, (1.7 + r() * .9) * s, .24 + r() * .1));
      many(7, () => field.flame(x, y, z, cone(n, .6 + r() * .75), (2.8 + r() * 3) * s, (.6 + r() * .6) * s, .18 + r() * .1, options(.9)));
      many(9, () => field.flame(x, y, z, cone(n, .25 + r() * .95), (4 + r() * 5) * s, (.5 + r() * .7) * s, .5 + r() * .35, options(0, plaster, 5 + r() * 4)));
      many(4, () => field.flame(x + n.x, y, z + n.z, cone(n, .3 + r() * .4), (4 + r() * 3) * s, (2 + r()) * s, .5 + r() * .2, options(.36, grime, 0, .05)));
      many(13, i => { const way = cone(n, r() * 1.2), v = (3 + r() * 10) * s; field.puff(x + way.x, y + way.y, z + way.z, way.x * v, way.y * v + .4, way.z * v, 1.5 * s, (5 + r() * 4) * s, 1.9 + r() * 1.7, .68, i < 5 ? .13 : r() < .6 ? .48 : wallTone(hue), false, .03 + r() * .08); });
      spark(n, 1, 14, 22);
      return;
    }
    if (what === '땅') {
      many(5, () => field.flame(x + spread(s), y, z + spread(s), cone(skyward, r() * .42), (5 + r() * 4) * s, (1.4 + r() * .9) * s, .26 + r() * .12));
      many(3, () => field.flame(x, y + .2, z, cone(skyward, .7 + r() * .5), (2.6 + r() * 2) * s, (.6 + r() * .4) * s, .17 + r() * .08, options(.9)));
      // 흙 줄기는 불보다 높이, 오래 선다.
      many(16, () => field.flame(x + spread(2 * s), y - .3, z + spread(2 * s), cone(skyward, .06 + r() * .8), (5 + r() * 7) * s, (1.3 + r() * 1.5) * s, .6 + r() * .5, options(0, earthy(), 6 + r() * 5, r() * .05)));
      many(12, i => { const a = r() * 6.283, v = (1 + r() * 5) * s; field.puff(x + Math.cos(a) * r() * 1.6 * s, y + .4 + r(), z + Math.sin(a) * r() * 1.6 * s, Math.cos(a) * v, (2 + r() * 7) * s, Math.sin(a) * v, 1.3 * s, (4 + r() * 3.6) * s, 1.7 + r() * 1.6, .6, i < 4 ? .1 : color(.36 + r() * .08, .31 + r() * .06, .25), false, .04 + r() * .1); });
      many(26, () => { const way = cone(skyward, r() * .9), v = (6 + r() * 12) * s; field.grain(x, y + .3, z, way.x * v, way.y * v, way.z * v, .1 + r() * r() * .5, 2.4 + r() * 1.6, earth); });
      spark(skyward, .8, 10, 18);
      return;
    }
    many(4, () => field.flame(x + spread(s), y - .3, z + spread(s), cone(skyward, r() * .5), (4.6 + r() * 3.4) * s, (1.5 + r()) * s, .3 + r() * .14));
    many(7, () => field.flame(x, y, z, cone(skyward, .8 + r() * .8), (3 + r() * 3.4) * s, (.7 + r() * .8) * s, .2 + r() * .12, options(.95)));
    many(6, () => field.flame(x + spread(s), y, z + spread(s), cone(skyward, r() * .6), (5 + r() * 4) * s, (2 + r() * 1.2) * s, .7 + r() * .4, options(.5, ash, 0, .05 + r() * .06)));
    many(10, () => { const a = r() * 6.283, v = (1 + r() * 3) * s; field.puff(x + Math.cos(a) * s, y + r(), z + Math.sin(a) * s, Math.cos(a) * v, (2.4 + r() * 5) * s, Math.sin(a) * v, 1.2 * s, (4.2 + r() * 3.6) * s, 2 + r() * 2, .66, r() < .7 ? .06 + r() * .05 : .16, false, .06 + r() * .16); });
    spark(skyward, 1.3, 20, 22);
  };
  return { mesh, sight, sheet, rows, look() { rows.look(clock.value); }, rehearse: rows.rehearse };
}
