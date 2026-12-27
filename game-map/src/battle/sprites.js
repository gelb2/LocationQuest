// 연기와 불꽃(원본의 Sprite)을 드로우콜 하나로 그린다. 크기·회전·색·불투명도는 원본이 프레임마다 적는 값을 그대로 읽는다.
// 그림은 전투의 것을 쓴다: 연기는 뭉게구름(dust.js), 더하기로 섞는 불꽃과 불티는 날아가는 쪽으로 뾰족한 불길(flames.js)이다. 둥근 점을 그리지 않는다.
import * as T from 'three';
import { Color } from './three.js';
import { flameGlsl } from './flames.js';
import { rimGlsl, rimShape, rimValues, seeRim } from './puff-rim.js';
import { unitLayer } from '../shared/unit-layers.js';

const most = 620; // effects/spawn.js가 준비하는 두 벌(보통 260, 로켓 360)
export function makeSprites() {
  const quad = rimShape(new T.InstancedBufferGeometry());
  const place = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), tone = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), kind = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3), go = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  for (const each of [place, tone, kind, go]) each.setUsage(T.DynamicDrawUsage);
  quad.setAttribute('place', place); quad.setAttribute('tone', tone); quad.setAttribute('kind', kind); quad.setAttribute('go', go);
  // 보통 섞기와 더하기 섞기를 한 번에 그린다: 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { cloud: { value: null }, noise: { value: null }, sun: { value: new T.Vector3(0, 1, 0) }, day: { value: 1 }, ...rimValues(new Uint8Array(4)) },
    // kind: 회전·더하기인지·씨앗, go: 속도
    vertexShader: `uniform vec3 sun; attribute vec4 place, tone; attribute vec3 kind, go; varying vec2 at, along; varying vec4 color; varying vec2 mode; varying vec3 ray;
      ${rimGlsl}
      void main() {
        color = tone; mode = kind.yz; along = vec2(position.x + .5, position.y * 2.); ray = vec3(0.); at = vec2(0.);
        vec4 p = viewMatrix * vec4(place.xyz, 1.);
        if (kind.y > .5) {
          vec2 way = (viewMatrix * vec4(go, 0.)).xy; float fast = length(way);
          way = fast > .05 ? way / fast : vec2(cos(kind.x), sin(kind.x));
          float span = place.w * (1.5 + min(2.2, length(go) * .09)), wide = place.w * .72;
          p.xy += way * position.x * max(span * clamp(fast / (length(go) + .01) * 1.3, .5, 1.), wide * 1.3) + vec2(-way.y, way.x) * position.y * wide;
        } else {
          float c = cos(kind.x), s = sin(kind.x); mat2 spin = mat2(c, s, -s, c);
          // 픽셀 셰이더가 남기는 가장 옅은 불투명도(.006)를 그림의 문턱으로 되돌린 값이다. 그림의 어디도 넘지 못하면 그리지 않는다.
          float cell = floor(fract(kind.z * 7.31) * 8.), need = pow(.006, 1. / (.62 + 1.25 * dot(tone.rgb, vec3(.3, .59, .11)))) / max(tone.a, .0001);
          if (need >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec2 edge = puffRim(cell, .05 + .75 * sqrt(need / 3.01), place.w, -p.z, 1.6);
          at = (edge + .5 + vec2(mod(cell, 4.), floor(cell / 4.))) / vec2(4., 2.);
          p.xy += spin * edge * place.w;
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
  const mesh = seeRim(new T.Mesh(quad, material), () => material.uniforms.tall);
  mesh.name = 'Battle sprites';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.layers.set(unitLayer);
  const entries = [], registered = new Map(), drawn = [], scratch = [];
  const eye = new T.Vector3(), ahead = new T.Vector3();
  const uploads = [place, tone, kind, go].map(attribute => ({ attribute, range: { start: 0, count: 0 } }));
  let active = 0, order = 0;
  function stop(sprite) {
    const entry = registered.get(sprite);
    if (!entry?.active) return;
    entry.active = false;
    if (--active === 0) { quad.instanceCount = 0; mesh.visible = false; }
  }
  // 가까운 것이 나중에 그려진다. 깊이가 같으면 물리 칸을 재사용해도 발사 순서를 지킨다.
  function byDepth(count) {
    let from = drawn, to = scratch;
    for (let width = 1; width < count; width *= 2) {
      for (let first = 0; first < count; first += width * 2) {
        const mid = Math.min(first + width, count), end = Math.min(mid + width, count);
        let i = first, j = mid;
        for (let k = first; k < end; k++) {
          const a = from[i], b = from[j];
          if (j >= end || (i < mid && (a.depth > b.depth || (a.depth === b.depth && a.order < b.order)))) to[k] = from[i++];
          else to[k] = from[j++];
        }
      }
      const old = from; from = to; to = old;
    }
    return from;
  }
  const unbound = { ...material.uniforms };
  return {
    mesh,
    add(sprite, ready = true) {
      if (registered.has(sprite)) return;
      const entry = { sprite, active: ready, order: ++order, depth: 0 };
      if (entry.active) active++;
      registered.set(sprite, entry);
      entries.push(entry);
      drawn.push(null); scratch.push(null);
    },
    stop,
    remove(sprite) {
      const entry = registered.get(sprite);
      if (!entry) return false;
      stop(sprite);
      registered.delete(sprite);
      entries.splice(entries.indexOf(entry), 1);
      drawn.pop(); scratch.pop();
      return true;
    },
    /** 외형은 로딩 때 한 번만 만들고, 불꽃의 씨앗은 발사 순간에 뽑는다. */
    create() {
      return { isSprite: true, light: true, position: new T.Vector3(), scale: new T.Vector3(1, 1, 1),
        material: { color: new Color(), map: null, opacity: 0, rotation: 0, blending: T.NormalBlending },
        userData: {}, visible: false, vel: undefined, seed: 0, depth: 0 };
    },
    start(sprite, map, color, opacity, additive) {
      const entry = registered.get(sprite);
      if (!entry.active) { entry.active = true; active++; }
      entry.order = ++order;
      sprite.seed = Math.random();
      sprite.depth = 0;
      sprite.visible = true;
      sprite.material.map = map;
      sprite.material.opacity = opacity;
      sprite.material.rotation = 0;
      sprite.material.blending = additive ? T.AdditiveBlending : T.NormalBlending;
      sprite.material.color.setHex(color);
    },
    get count() { return quad.instanceCount; },
    sync(camera) {
      camera.getWorldDirection(ahead);
      eye.copy(camera.position);
      let count = 0;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i], sprite = entry.sprite;
        if (!entry.active || !sprite.visible || sprite.material.opacity <= .002) continue;
        entry.depth = (sprite.position.x - eye.x) * ahead.x + (sprite.position.y - eye.y) * ahead.y + (sprite.position.z - eye.z) * ahead.z;
        sprite.depth = entry.depth;
        if (entry.depth > -sprite.scale.x) drawn[count++] = entry;
      }
      const sorted = byDepth(count), n = Math.min(most, count);
      for (let i = 0; i < n; i++) {
        const { position: p, scale, material: m, seed, vel: v } = sorted[i].sprite;
        place.setXYZW(i, p.x, p.y, p.z, scale.x);
        tone.setXYZW(i, m.color.r, m.color.g, m.color.b, m.opacity);
        kind.setXYZ(i, m.rotation, m.blending === T.AdditiveBlending ? 1 : 0, seed ?? 0);
        if (v) go.setXYZ(i, v.x, v.y, v.z); else go.setXYZ(i, 0, 0, 0);
      }
      drawn.fill(null, 0, count); scratch.fill(null, 0, count);
      quad.instanceCount = n;
      mesh.visible = n > 0;
      if (!n) return;
      for (let i = 0; i < uploads.length; i++) {
        const { attribute, range } = uploads[i];
        range.start = 0; range.count = n * attribute.itemSize;
        attribute.clearUpdateRanges();
        attribute.updateRanges.push(range);
        attribute.needsUpdate = true;
      }
    },
    /** 뭉게구름 그림·해 방향·잡음 그림을 먼지와 함께 쓴다. */
    share({ cloud, sun, day, rim }, noise) {
      const shared = { value: noise };
      Object.assign(material.uniforms, { cloud, sun, day, noise: shared, ...rim });
      return () => {
        if (material.uniforms.noise === shared) Object.assign(material.uniforms, unbound);
        shared.value = null;
      };
    },
  };
}
