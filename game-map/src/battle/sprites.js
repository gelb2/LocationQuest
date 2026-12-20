// 연기와 불꽃(원본의 Sprite)을 드로우콜 하나로 그린다. 크기·회전·색·불투명도는 원본이 프레임마다 적는 값을 그대로 읽는다.
import * as T from 'three';
import { Color } from './three.js';
import { unitLayer } from './host.js';

const most = 400;
export function makeSprites() {
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), tone = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), kind = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  for (const each of [place, tone, kind]) each.setUsage(T.DynamicDrawUsage);
  quad.setAttribute('place', place); quad.setAttribute('tone', tone); quad.setAttribute('kind', kind);
  // 보통 섞기와 더하기 섞기를 한 번에 그린다: 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { soft: { value: null }, cloud: { value: null } },
    vertexShader: `attribute vec4 place, tone; attribute vec3 kind; varying vec2 at; varying vec4 color; varying vec2 mode;
      void main() {
        at = position.xy + .5; color = tone; mode = kind.yz;
        vec4 p = viewMatrix * vec4(place.xyz, 1.);
        float c = cos(kind.x), s = sin(kind.x);
        p.xy += mat2(c, s, -s, c) * position.xy * place.w;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform sampler2D soft, cloud; varying vec2 at; varying vec4 color; varying vec2 mode;
      void main() {
        vec4 texel = mode.y > .5 ? texture2D(cloud, at) : texture2D(soft, at);
        // 원본은 톤을 입힌 화면 위에 섞고, 지도는 톤을 입히기 전의 빛 위에 섞는다. 같은 농도로 보이도록 밝은 연기는 옅게, 어두운 연기는 짙게 한다.
        float a = texel.a * color.a, tone = dot(color.rgb, vec3(.3, .59, .11));
        if (mode.x < .5) a = pow(a, .62 + 1.25 * tone);
        gl_FragColor = vec4(texel.rgb * color.rgb * a * (mode.x > .5 ? 1. : .72), mode.x > .5 ? 0. : a);
      }`,
  });
  const mesh = new T.Mesh(quad, material);
  mesh.name = 'Battle sprites';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.layers.set(unitLayer);
  const live = new Set(), free = [], drawn = [], eye = new T.Vector3(), ahead = new T.Vector3();
  let softTex;
  return {
    mesh,
    add(sprite) { live.add(sprite); },
    remove(sprite) { const had = live.delete(sprite); if (had && sprite.light) free.push(sprite); return had; },
    /** 장면 나무에 들지 않는 가벼운 연기 하나. 쓰고 난 것을 다시 준다. */
    take(map, color, opacity, additive) {
      const sprite = free.pop() ?? { isSprite: true, light: true, position: new T.Vector3(), scale: new T.Vector3(1, 1, 1), material: { color: new Color(), dispose() {} }, userData: {} };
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
        kind.setXYZ(i, m.rotation, m.blending === T.AdditiveBlending ? 1 : 0, m.map.userData.cloud ? 1 : 0);
        if (m.map.userData.cloud) material.uniforms.cloud.value = m.map; else softTex = m.map;
      }
      if (softTex) material.uniforms.soft.value = softTex;
      quad.instanceCount = n;
      mesh.visible = n > 0;
      if (!n) return;
      for (const each of [place, tone, kind]) { each.clearUpdateRanges(); each.addUpdateRange(0, n * each.itemSize); each.needsUpdate = true; }
    },
    textures(soft, cloud) { cloud.userData.cloud = true; softTex = soft; material.uniforms.soft.value = soft; material.uniforms.cloud.value = cloud; },
  };
}
