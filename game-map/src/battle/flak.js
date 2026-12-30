// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 20mm 대공포의 검은 폭발. 크기와 방향이 다른 덩이 셋이 겹쳐 터지자마자 부풀고 천천히 흩어진다. 한 발에 조금 작은 폭발이 하나 더 따라 터진다.
// 버퍼는 로딩 때 만든다. 다섯 자리에 모두 달고 쉬지 않고 쏴도 먼저 나온 폭발이 끝까지 남는 칸 수다.
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { OWN_LIMIT, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { glowGlsl } from './dust.js';
import { effectRows } from './effect-rows.js';
import { stageGlsl, stages } from '../render/effect-view.js';
import { rimGlsl, rimShape, seeRim } from './puff-rim.js';
import { unitLayer } from '../shared/unit-layers.js';

/** 길이는 m, 시간은 초. `size` 는 덩이 한 장의 끝 크기, `apart` 는 덩이가 가운데서 벌어지는 거리다. */
export const flak = { lumps: 3, sparks: 3, life: 1.8, size: 10.8, apart: 3.3, second: { scale: .82, soon: .05, late: .2, near: 4, far: 8 } };
/** 짙은 연기가 이미 선 자리. `reach` m 안에서 `fresh` 초 안에 터진 온 폭발이 `enough` 번이면, 새 폭발은 같은 크기로 번쩍이고 `brief` 초 만에 뒤의 연기에 섞인다. */
export const crowd = { reach: 7, fresh: 1.1, enough: 4, brief: .36, kept: 96 };
/** 한 발이 쓰는 칸. */
export const perShot = flak.lumps * 2 + flak.sparks;
export const most = OWN_LIMIT * perShot * Math.ceil((flak.life * 1.1 + flak.second.late) / WEAPON_CATALOG.flak20.fireIntervalS);

/** 덩이나 파편 하나가 사라질 때까지 닿는 네모. */
export function flakReach(row, i, box) {
  const life = row[i + 7], size = row[i + 8], spark = row[i + 15] > .5, run = spark ? 1 - Math.exp(-5 * life) : 1, r = size * (spark ? 4 : .7072) + .02;
  for (let k = 0; k < 3; k++) { const go = row[i + 4 + k] * run; box[k] = row[i + k] + Math.min(0, go) - r; box[k + 3] = row[i + k] + Math.max(0, go) + r; }
  if (spark) box[1] -= 5 * life * life; else box[4] += .35 * life;
}

export function makeFlak({ clock, day, sun, cloud, rim }) {
  const quad = rimShape(new T.InstancedBufferGeometry());
  const mesh = new T.Mesh(quad, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { clock, day, sun, cloud, stageEdges: stages.blast.edges, ...rim },
    // from: 터진 자리·시각, go: 덩이가 벌어지는 쪽과 거리·수명, look: 끝 크기·회전·농도·불빛, tint: 색·종류(1 은 파편)
    vertexShader: `uniform float clock; uniform vec3 sun; attribute vec4 from, go, look, tint; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float worn, heat, plain, glow;
      ${rimGlsl}
      ${stageGlsl}
      ${glowGlsl}
      void main() {
        float t = clock - from.w, u = go.w > 0. ? t / go.w : 2.;
        color = vec4(0.); worn = u; heat = -1.; ray = vec3(0.); at = vec2(0.); plain = 2.; glow = 1.;
        vec2 box = .5411961 * vec2(cos((corner + .5) * .7853982), sin((corner + .5) * .7853982)); spot = box * 2.; // 파편은 고른 여덟모다
        if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        // 0.15초에 끝 크기의 4분의 3 남짓까지 터져 나오고, 나머지는 수명 내내 천천히 퍼진다.
        float burst = 1. - exp(-24. * t), swell = .76 * burst + .24 * (1. - (1. - u) * (1. - u));
        if (tint.w > .5) {
          vec4 eye = viewMatrix * vec4(from.xyz + go.xyz * (1. - exp(-5. * t)) - vec3(0., 5. * t * t, 0.), 1.);
          vec2 way = (viewMatrix * vec4(go.xyz, 0.)).xy; way = length(way) > .01 ? normalize(way) : vec2(1., 0.);
          eye.xy += way * box.x * look.x * 7. * (1. - .6 * u) + vec2(-way.y, way.x) * box.y * look.x;
          heat = 1. - u;
          gl_Position = projectionMatrix * eye;
          return;
        }
        vec4 eye = viewMatrix * vec4(from.xyz + go.xyz * swell + vec3(0., .35 * t, 0.), 1.);
        float shown = look.z * smoothstep(0., .025, t) * (1. - smoothstep(.5, 1., u)) * smoothstep(3., 14., -eye.z);
        if (shown < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float size = look.x * swell, turn = look.y * (1. + .04 * t), c = cos(turn), s = sin(turn), cell = floor(fract(look.y * 7.31) * 8.);
        mat2 spin = mat2(c, s, -s, c);
        vec2 edge = puffRim(cell, u * .55 + .62 * sqrt(.00266 / shown), size, -eye.z, 0.);
        spot = edge * 2.;
        at = (edge + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
        plain = stageAt(look.x, eye.xyz).y;
        eye.xy += spin * edge * size;
        vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz);
        ray = vec3(toSun.xy * spin, toSun.z);
        glow = glowAt(edge, ray, -.4);
        heat = -1. - look.w * exp(-42. * t);
        color = vec4(tint.rgb, shown);
        gl_Position = projectionMatrix * eye;
        eye.z = min(eye.z + min(size * .5, 5.), -1.); // 벽에 걸친 판이 잘리지 않게 깊이만 앞으로 당긴다
        vec4 ahead = projectionMatrix * eye;
        gl_Position.z = ahead.z / ahead.w * gl_Position.w;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at, spot; varying vec4 color; varying vec3 ray; varying float worn, heat, plain, glow;
      void main() {
        if (heat > -.5) { float glow = smoothstep(1., .1, abs(spot.x)) * smoothstep(1., .0, abs(spot.y)) * heat; if (glow < .01) discard; gl_FragColor = vec4(vec3(3.4, 1.7, .5) * glow, 0.); return; }
        vec4 texel = texture2D(cloud, at);
        float a = smoothstep(worn * .55, worn * .55 + .62, texel.a) * color.a;
        if (a < .008) discard;
        float lit = glow, flash = -1. - heat;
        if (plain > 0.) { vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy))); lit = mix(glow, smoothstep(-.4, .95, dot(normalize(face), ray)), min(1., plain)); }
        vec3 shade = mix(vec3(.4, .41, .45), vec3(1.7, 1.55, 1.35), lit) * mix(.4, 1.1, texel.b) * day;
        // 터진 순간의 불빛은 연기 안에서 비친다. 주름을 따라 밝기가 달라 둥근 공이나 고리로 보이지 않는다.
        float core = flash * smoothstep(.62, .0, length(spot) + (.6 - texel.b) * .7);
        gl_FragColor = vec4((color.rgb * shade + vec3(5.5, 2., .4) * core) * a, a);
      }`,
  }));
  if (rim) seeRim(mesh, () => rim.tall);
  mesh.name = 'Battle flak'; mesh.renderOrder = 2; mesh.visible = false; mesh.layers.set(unitLayer);
  const rows = effectRows(mesh, most, flakReach, stages.blast.end);

  const r = Math.random;
  // 끝까지 남는 폭발의 자리와 시각. 돌려 쓰는 표다.
  const stood = new Float64Array(crowd.kept * 4).fill(-99);
  let next = 0;
  /** 이 자리에 연기가 이미 짙으면 참. 아니면 이 폭발을 표에 적는다. */
  function thick(x, y, z, birth) {
    let near = 0;
    for (let i = 0; i < stood.length; i += 4) if (Math.abs(birth - stood[i + 3]) < crowd.fresh && Math.hypot(x - stood[i], y - stood[i + 1], z - stood[i + 2]) < crowd.reach && ++near >= crowd.enough) return true;
    stood[next] = x; stood[next + 1] = y; stood[next + 2] = z; stood[next + 3] = birth;
    next = (next + 4) % stood.length;
    return false;
  }
  /** 폭발 하나. 덩이는 가운데를 둘러 서로 다른 쪽으로 벌어진다. */
  function burst(x, y, z, scale, birth) {
    if (thick(x, y, z, birth)) {
      const shade = .8 + r() * .4;
      rows.put(x, y, z, birth, 0, 0, 0, crowd.brief, flak.size * scale * 1.3, r() * 6.3, .97, .3, .021 * shade, .021 * shade, .023 * shade, 0);
      return;
    }
    const turn = r() * 6.283;
    for (let i = 0; i < flak.lumps; i++) {
      const a = turn + i * 6.283 / flak.lumps + (r() - .5) * .9, apart = flak.apart * scale * (.7 + r() * .5), big = flak.size * scale * (i ? .78 + r() * .2 : 1.05), shade = .8 + r() * .4;
      rows.put(x, y, z, birth, Math.cos(a) * apart, (r() - .5) * 1.7 * apart, Math.sin(a) * apart, flak.life * (.9 + r() * .2),
        big, r() * 6.3, .97, i ? .12 : 1, .021 * shade, .021 * shade, .023 * shade, 0);
    }
  }
  /** 대공포탄 하나가 터진다. */
  field.flak = ({ x, y, z }) => {
    const now = clock.value, { scale, soon, late, near, far } = flak.second;
    burst(x, y, z, 1, now);
    for (let i = 0; i < flak.sparks; i++) {
      const a = r() * 6.283, up = r() * 1.6 - .8, flat = Math.sqrt(1 - up * up), v = 9 + r() * 7;
      rows.put(x, y, z, now, Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v, .3 + r() * .25, .16 + r() * .1, 0, 1, 1, 0, 0, 0, 1);
    }
    const a = r() * 6.283, up = r() * 1.2 - .6, flat = Math.sqrt(1 - up * up), off = near + r() * (far - near);
    burst(x + Math.cos(a) * flat * off, y + up * off, z + Math.sin(a) * flat * off, scale, now + soon + r() * (late - soon));
  };
  return { mesh, rows, look() { rows.look(clock.value); }, rehearse: rows.rehearse };
}
