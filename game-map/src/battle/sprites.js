// 연기와 불꽃(원본의 Sprite)을 드로우콜 하나로 그린다. 크기·회전·색·불투명도는 원본이 프레임마다 적는 값을 그대로 읽는다.
// 그림은 전투의 것을 쓴다: 연기는 뭉게구름(dust.js), 더하기로 섞는 불꽃과 불티는 날아가는 쪽으로 뾰족한 불길(flames.js)이다. 둥근 점을 그리지 않는다.
import * as T from 'three';
import { Color } from './three.js';
import { flameGlsl } from './flames.js';
import { unitLayer } from './host.js';

const most = 400;
export function makeSprites() {
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), tone = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), kind = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3), go = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  for (const each of [place, tone, kind, go]) each.setUsage(T.DynamicDrawUsage);
  quad.setAttribute('place', place); quad.setAttribute('tone', tone); quad.setAttribute('kind', kind); quad.setAttribute('go', go);
  // 보통 섞기와 더하기 섞기를 한 번에 그린다: 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { cloud: { value: null }, noise: { value: null }, sun: { value: new T.Vector3(0, 1, 0) }, day: { value: 1 } },
    // kind: 회전·더하기인지·씨앗, go: 속도
    vertexShader: `uniform vec3 sun; attribute vec4 place, tone; attribute vec3 kind, go; varying vec2 at, along; varying vec4 color; varying vec2 mode; varying vec3 ray;
      void main() {
        color = tone; mode = kind.yz; along = vec2(position.x + .5, position.y * 2.); ray = vec3(0.);
        float cell = floor(fract(kind.z * 7.31) * 8.);
        at = (position.xy + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
        vec4 p = viewMatrix * vec4(place.xyz, 1.);
        if (kind.y > .5) {
          vec2 way = (viewMatrix * vec4(go, 0.)).xy; float fast = length(way);
          way = fast > .05 ? way / fast : vec2(cos(kind.x), sin(kind.x));
          float span = place.w * (1.5 + min(2.2, length(go) * .09)), wide = place.w * .72;
          p.xy += way * position.x * max(span * clamp(fast / (length(go) + .01) * 1.3, .5, 1.), wide * 1.3) + vec2(-way.y, way.x) * position.y * wide;
        } else {
          float c = cos(kind.x), s = sin(kind.x); mat2 spin = mat2(c, s, -s, c);
          p.xy += spin * position.xy * place.w;
          vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz); ray = vec3(toSun.xy * spin, toSun.z);
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at, along; varying vec4 color; varying vec2 mode; varying vec3 ray;
      ${flameGlsl}
      void main() {
        if (mode.x > .5) {
          vec4 fire = flame(along, mode.y, .16 + (1. - min(1., color.a)) * .5, 1., vec3(0.));
          float a = fire.a * color.a;
          if (a < .01) discard;
          gl_FragColor = vec4(mix(fire.rgb, color.rgb * 2.4, .45) * a, 0.);
          return;
        }
        vec4 texel = texture2D(cloud, at, 1.6);
        // 원본은 톤을 입힌 화면 위에 섞고, 지도는 톤을 입히기 전의 빛 위에 섞는다. 같은 농도로 보이도록 밝은 연기는 옅게, 어두운 연기는 짙게 한다.
        float tone = dot(color.rgb, vec3(.3, .59, .11)), a = pow(smoothstep(.05, .8, texel.a) * color.a, .62 + 1.25 * tone);
        if (a < .006) discard;
        vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy)));
        float lit = smoothstep(-.55, .95, dot(normalize(face), ray));
        gl_FragColor = vec4(color.rgb * mix(vec3(.42, .43, .47), vec3(1.3, 1.22, 1.08), lit) * mix(.55, 1.08, texel.b) * .8 * day * a, a);
      }`,
  });
  const mesh = new T.Mesh(quad, material);
  mesh.name = 'Battle sprites';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.layers.set(unitLayer);
  const live = new Set(), free = [], drawn = [], eye = new T.Vector3(), ahead = new T.Vector3();
  return {
    mesh,
    add(sprite) { live.add(sprite); },
    remove(sprite) { const had = live.delete(sprite); if (had && sprite.light) free.push(sprite); return had; },
    /** 장면 나무에 들지 않는 가벼운 연기 하나. 쓰고 난 것을 다시 준다. */
    take(map, color, opacity, additive) {
      const sprite = free.pop() ?? { isSprite: true, light: true, position: new T.Vector3(), scale: new T.Vector3(1, 1, 1), material: { color: new Color(), dispose() {} }, userData: {},};
      sprite.seed = Math.random(); sprite.vel = undefined;
      sprite.visible = true;
      Object.assign(sprite.material, { map, opacity, rotation: 0, blending: additive ? T.AdditiveBlending : T.NormalBlending });
      sprite.material.color.setHex(color);
      return sprite;
    },
    get count() { return quad.instanceCount; },
    sync(camera) {
      camera.getWorldDirection(ahead);
      eye.copy(camera.position);
      drawn.length = 0;
      for (const sprite of live) {
        if (!sprite.visible || sprite.material.opacity <= .002) continue;
        sprite.depth = (sprite.position.x - eye.x) * ahead.x + (sprite.position.y - eye.y) * ahead.y + (sprite.position.z - eye.z) * ahead.z;
        if (sprite.depth > -sprite.scale.x) drawn.push(sprite);
      }
      drawn.sort((a, b) => b.depth - a.depth);
      const n = Math.min(most, drawn.length);
      for (let i = 0; i < n; i++) {
        const { position: p, scale, material: m } = drawn[i];
        place.setXYZW(i, p.x, p.y, p.z, scale.x);
        tone.setXYZW(i, m.color.r, m.color.g, m.color.b, m.opacity);
        kind.setXYZ(i, m.rotation, m.blending === T.AdditiveBlending ? 1 : 0, drawn[i].seed ?? 0);
        const v = drawn[i].vel; if (v) go.setXYZ(i, v.x, v.y, v.z); else go.setXYZ(i, 0, 0, 0);
      }
      quad.instanceCount = n;
      mesh.visible = n > 0;
      if (!n) return;
      for (const each of [place, tone, kind, go]) { each.clearUpdateRanges(); each.addUpdateRange(0, n * each.itemSize); each.needsUpdate = true; }
    },
    /** 뭉게구름 그림·해 방향·잡음 그림을 먼지와 함께 쓴다. */
    share({ cloud, sun, day }, noise) { Object.assign(material.uniforms, { cloud, sun, day, noise: { value: noise } }); },
  };
}
