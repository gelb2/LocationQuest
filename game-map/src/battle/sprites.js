// 연기와 불꽃(원본의 Sprite)을 드로우콜 하나로 그린다. 크기·회전·색·불투명도는 원본이 프레임마다 적는 값을 그대로 읽는다.
// 그림은 전투의 것을 쓴다: 연기는 뭉게구름(dust.js), 더하기로 섞는 불꽃과 불티는 날아가는 쪽으로 뾰족한 불길(flames.js)이다. 둥근 점을 그리지 않는다.
import * as T from 'three';
import { Color } from '../render/three.js';
import { glowGlsl } from '../render/glow.js';
import { stageGlsl, stages, view } from '../render/effect-view.js';
import { sheetCellGlsl } from './flame-sheet.js';
import { flameGlsl } from './flames.js';
import { rimGlsl, rimShape, rimValues, seeRim } from '../render/puff-rim.js';
import { unitLayer } from '../shared/unit-layers.js';

const most = 620; // effects/spawn.js가 준비하는 두 벌(보통 260, 로켓 360)

/** 가까이 모인 그림을 한 폭발로 보고 보이는지 고른다. `side` m 칸마다 그 안의 그림을 모두 담는 네모 하나다. 표는 돌려 쓴다. */
function clusters(side = 16, slots = 1024) {
  const boxes = new Float64Array(slots * 6), seen = new Uint8Array(slots), marked = new Int32Array(slots).fill(-1), used = new Int16Array(slots), fastest = new Float64Array(slots), cells = new Int32Array(slots * 3);
  let turn = 0, count = 0;
  return {
    begin() { turn++; count = 0; },
    /** 가운데 (x, y, z), 반지름 `r`, 빠르기 `speed` m/초인 그림을 넣고 칸의 번호를 준다. */
    put(x, y, z, r, speed) {
      const cx = Math.floor(x / side), cy = Math.floor(y / side), cz = Math.floor(z / side);
      let slot = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & slots - 1;
      // 멀리 떨어진 칸이 같은 자리에 걸리면 다음 빈 자리를 쓴다. 함께 담으면 보이지 않는 그림까지 보낸다.
      for (let tries = 0; tries < slots && marked[slot] === turn && (cells[slot * 3] !== cx || cells[slot * 3 + 1] !== cy || cells[slot * 3 + 2] !== cz); tries++) slot = slot + 1 & slots - 1;
      const k = slot * 6;
      if (marked[slot] !== turn) { marked[slot] = turn; used[count++] = slot; fastest[slot] = 0; cells[slot * 3] = cx; cells[slot * 3 + 1] = cy; cells[slot * 3 + 2] = cz; boxes.fill(Infinity, k, k + 3); boxes.fill(-Infinity, k + 3, k + 6); }
      if (x - r < boxes[k]) boxes[k] = x - r; if (y - r < boxes[k + 1]) boxes[k + 1] = y - r; if (z - r < boxes[k + 2]) boxes[k + 2] = z - r;
      if (x + r > boxes[k + 3]) boxes[k + 3] = x + r; if (y + r > boxes[k + 4]) boxes[k + 4] = y + r; if (z + r > boxes[k + 5]) boxes[k + 5] = z + r;
      if (speed > fastest[slot]) fastest[slot] = speed;
      return slot;
    },
    /** 칸마다 고르고, 보이는 것만 감싸는 공을 `ball` 에, 모두 감싸는 공을 `whole` 에 적는다. */
    choose(end, ball, whole) {
      for (let i = 0; i < count; i++) { const k = used[i] * 6; seen[used[i]] = view.sees(boxes[k], boxes[k + 1], boxes[k + 2], boxes[k + 3], boxes[k + 4], boxes[k + 5], end, fastest[used[i]]) ? 1 : 0; }
      around(ball, true); around(whole, false);
    },
    shows: slot => seen[slot] === 1,
  };
  function around(ball, only) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < count; i++) {
      const k = used[i] * 6;
      if (only && !seen[used[i]]) continue;
      x0 = Math.min(x0, boxes[k]); y0 = Math.min(y0, boxes[k + 1]); z0 = Math.min(z0, boxes[k + 2]);
      x1 = Math.max(x1, boxes[k + 3]); y1 = Math.max(y1, boxes[k + 4]); z1 = Math.max(z1, boxes[k + 5]);
    }
    if (!(x1 >= x0)) return;
    ball.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    ball.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
  }
}

export function makeSprites() {
  const quad = rimShape(new T.InstancedBufferGeometry());
  const place = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), tone = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), kind = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3), go = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  for (const each of [place, tone, kind, go]) each.setUsage(T.DynamicDrawUsage);
  quad.setAttribute('place', place); quad.setAttribute('tone', tone); quad.setAttribute('kind', kind); quad.setAttribute('go', go);
  // 보통 섞기와 더하기 섞기를 한 번에 그린다: 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { cloud: { value: null }, noise: { value: null }, sheet: { value: null }, sun: { value: new T.Vector3(0, 1, 0) }, day: { value: 1 }, stageEdges: stages.blast.edges, ...rimValues(new Uint8Array(4)) },
    // kind: 회전·더하기인지·씨앗, go: 속도
    vertexShader: `uniform vec3 sun; attribute vec4 place, tone; attribute vec3 kind, go; varying vec2 at, along, stage, cell; varying vec4 color; varying vec3 mode; varying vec3 ray; varying float glow;
      ${rimGlsl}
      ${stageGlsl}
      ${glowGlsl}
      ${sheetCellGlsl}
      void main() {
        // mode: 더하기인지·씨앗·불꽃의 나이
        color = tone; mode = vec3(kind.yz, .16 + (1. - min(1., tone.a)) * .5); along = vec2(position.x + .5, position.y * 2.); ray = vec3(0.); at = vec2(0.); stage = vec2(2.); glow = 1.; cell = sheetCell(mode.z, kind.z, 1.);
        vec4 p = viewMatrix * vec4(place.xyz, 1.);
        if (kind.y > .5) {
          vec2 way = (viewMatrix * vec4(go, 0.)).xy; float fast = length(way);
          way = fast > .05 ? way / fast : vec2(cos(kind.x), sin(kind.x));
          float span = place.w * (1.5 + min(2.2, length(go) * .09)), wide = place.w * .72;
          float drawn = max(span * clamp(fast / (length(go) + .01) * 1.3, .5, 1.), wide * 1.3);
          stage = stageAt(drawn, p.xyz);
          p.xy += way * position.x * drawn + vec2(-way.y, way.x) * position.y * wide;
        } else {
          float c = cos(kind.x), s = sin(kind.x); mat2 spin = mat2(c, s, -s, c);
          // 픽셀 셰이더가 남기는 가장 옅은 불투명도(.006)를 그림의 문턱으로 되돌린 값이다. 그림의 어디도 넘지 못하면 그리지 않는다.
          float part = floor(fract(kind.z * 7.31) * 8.), need = pow(.006, 1. / (.62 + 1.25 * dot(tone.rgb, vec3(.3, .59, .11)))) / max(tone.a, .0001);
          if (need >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec2 edge = puffRim(part, .05 + .75 * sqrt(need / 3.01), place.w, -p.z, 1.6);
          at = (edge + .5 + vec2(mod(part, 4.), floor(part / 4.))) / vec2(4., 2.);
          p.xy += spin * edge * place.w;
          vec3 toSun = normalize((viewMatrix * vec4(sun, 0.)).xyz); ray = vec3(toSun.xy * spin, toSun.z);
          stage = stageAt(place.w, p.xyz); glow = glowAt(edge, ray, -.55);
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform sampler2D cloud; uniform float day; varying vec2 at, along, stage, cell; varying vec4 color; varying vec3 mode; varying vec3 ray; varying float glow;
      ${flameGlsl}
      void main() {
        if (mode.x > .5) {
          vec4 fire = flame(along, mode.y, mode.z, 1., vec3(0.), stage, cell) * color.a;
          if (fire.a < .01) discard;
          gl_FragColor = vec4(mix(fire.rgb, color.rgb * 2.4 * fire.a, .45), 0.);
          return;
        }
        vec4 texel = texture2D(cloud, at, 1.6);
        // 원본은 톤을 입힌 화면 위에 섞고, 지도는 톤을 입히기 전의 빛 위에 섞는다. 같은 농도로 보이도록 밝은 연기는 옅게, 어두운 연기는 짙게 한다.
        float tone = dot(color.rgb, vec3(.3, .59, .11)), a = pow(smoothstep(.05, .8, texel.a) * color.a, .62 + 1.25 * tone);
        if (a < .006) discard;
        float lit = glow;
        if (stage.y > 0.) { vec3 face = vec3(texel.rg * 2. - 1., 0.); face.z = sqrt(max(.05, 1. - dot(face.xy, face.xy))); lit = mix(glow, smoothstep(-.55, .95, dot(normalize(face), ray)), min(1., stage.y)); }
        gl_FragColor = vec4(color.rgb * mix(vec3(.42, .43, .47), vec3(1.3, 1.22, 1.08), lit) * mix(.55, 1.08, texel.b) * .8 * day * a, a);
      }`,
  });
  const mesh = seeRim(new T.Mesh(quad, material), () => material.uniforms.tall);
  mesh.name = 'Battle sprites';
  mesh.renderOrder = 2;
  mesh.layers.set(unitLayer);
  // 건카메라는 본 화면 밖의 그림도 그린다. 같은 버퍼를 끝까지 읽는다.
  const whole = new T.InstancedBufferGeometry().copy(quad), sight = new T.Mesh(whole, material), near = clusters();
  for (const name of ['place', 'tone', 'kind', 'go']) whole.setAttribute(name, quad.getAttribute(name));
  sight.name = 'Battle sprites'; sight.renderOrder = 2; sight.layers = mesh.layers;
  mesh.boundingSphere = quad.boundingSphere = new T.Sphere(); sight.boundingSphere = whole.boundingSphere = new T.Sphere();
  /** 줄 `i` 에 그림 하나를 적는다. */
  function write(i, { position: p, scale, material: m, seed, vel: v }) {
    place.setXYZW(i, p.x, p.y, p.z, scale.x);
    tone.setXYZW(i, m.color.r, m.color.g, m.color.b, m.opacity);
    kind.setXYZ(i, m.rotation, m.blending === T.AdditiveBlending ? 1 : 0, seed ?? 0);
    if (v) go.setXYZ(i, v.x, v.y, v.z); else go.setXYZ(i, 0, 0, 0);
  }
  const entries = [], registered = new Map(), drawn = [], scratch = [];
  const eye = new T.Vector3(), ahead = new T.Vector3();
  const uploads = [place, tone, kind, go].map(attribute => ({ attribute, range: { start: 0, count: 0 } }));
  let active = 0, order = 0;
  function stop(sprite) {
    const entry = registered.get(sprite);
    if (!entry?.active) return;
    entry.active = false;
    if (--active === 0) { quad.instanceCount = whole.instanceCount = 0; mesh.visible = sight.visible = false; }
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
    mesh, sight,
    add(sprite, ready = true) {
      if (registered.has(sprite)) return;
      const entry = { sprite, active: ready, order: ++order, depth: 0, slot: 0 };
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
    /** 살아 있는 그림의 수. 화면에 보내는 수는 `mesh.geometry.instanceCount` 다. */
    get count() { return whole.instanceCount; },
    sync(camera) {
      camera.getWorldDirection(ahead);
      eye.copy(camera.position);
      let count = 0;
      near.begin();
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i], sprite = entry.sprite;
        if (!entry.active || !sprite.visible || sprite.material.opacity <= .002) continue;
        const { position: p, scale, material: m } = sprite;
        entry.depth = (p.x - eye.x) * ahead.x + (p.y - eye.y) * ahead.y + (p.z - eye.z) * ahead.z;
        sprite.depth = entry.depth;
        if (!(entry.depth > -scale.x)) continue;
        // 불꽃은 날아가는 쪽으로 가장 길게 3.7배까지 늘어난다.
        entry.slot = near.put(p.x, p.y, p.z, scale.x * (m.blending === T.AdditiveBlending ? 1.9 : .7072), sprite.vel ? Math.hypot(sprite.vel.x, sprite.vel.y, sprite.vel.z) : 0);
        drawn[count++] = entry;
      }
      const sorted = byDepth(count), n = Math.min(most, count);
      near.choose(stages.blast.end, mesh.boundingSphere, sight.boundingSphere);
      let seen = 0;
      for (let i = 0; i < n; i++) if (near.shows(sorted[i].slot)) write(seen++, sorted[i].sprite);
      for (let i = 0, rest = seen; i < n; i++) if (!near.shows(sorted[i].slot)) write(rest++, sorted[i].sprite);
      drawn.fill(null, 0, count); scratch.fill(null, 0, count);
      quad.instanceCount = seen; whole.instanceCount = n;
      mesh.visible = seen > 0; sight.visible = n > 0;
      if (!n) return;
      for (let i = 0; i < uploads.length; i++) {
        const { attribute, range } = uploads[i];
        range.start = 0; range.count = n * attribute.itemSize;
        attribute.clearUpdateRanges();
        attribute.updateRanges.push(range);
        attribute.needsUpdate = true;
      }
    },
    /** 셰이더를 엮는 준비 그림. 보이지 않는 그림 하나를 `spot` 에 둔다. */
    rehearse(spot) {
      for (const each of [mesh, sight]) { each.boundingSphere.center.copy(spot); each.boundingSphere.radius = 1; each.geometry.instanceCount = 1; each.visible = true; }
    },
    /** 뭉게구름 그림·해 방향·잡음 그림과 구운 불길 그림을 먼지와 불길에서 받아 함께 쓴다. */
    share({ cloud, sun, day, rim }, noise, sheet = null) {
      const shared = { value: noise };
      Object.assign(material.uniforms, { cloud, sun, day, noise: shared, sheet: { value: sheet }, ...rim });
      return () => {
        if (material.uniforms.noise === shared) Object.assign(material.uniforms, unbound);
        shared.value = null;
      };
    },
  };
}
