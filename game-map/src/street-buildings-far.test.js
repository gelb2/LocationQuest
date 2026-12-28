// 정본: design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { surfaceFields } from './mapped/surface-detail.js';
import { hospitalMaterials } from './world-real/street-buildings/chamjoeun-hospital.js';
import { weatherMean } from './world-real/street-buildings/far-finish.js';
import { gaTowerMaterials } from './world-real/street-buildings/ga-tower-materials.js';
import { terminalMaterials } from './world-real/street-buildings/terminal-materials.js';
import { stagesOf } from './world-real/stage-paint.js';

test('멀리서 곱하는 콘크리트 얼룩의 평균은 가까운 셰이더가 읽는 그림의 평균과 같다', () => {
  const picture = surfaceFields(128), count = picture.length / 4, smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
  let runs = 0, blot = 0, grain = 0;
  for (let i = 0; i < picture.length; i += 4) { grain += picture[i] / 255 / count; runs += smooth(.52, .86, picture[i + 1] / 255) / count; blot += smooth(.30, .75, picture[i + 2] / 255) / count; }
  const rest = (1 - .22 * runs) * (.94 + .12 * grain), all = (.86 + (1.05 - .86) * blot) * rest;
  assert.ok(Math.abs(rest - weatherMean.rest) < .002, `${rest}`);
  assert.ok(Math.abs(all - weatherMean.all) < .002, `${all}`);
});

test('광주의 세 건물은 재질마다 명소의 단계를 갖고, 임포스터는 그림을 한 장까지만 읽는다', t => {
  const { document } = globalThis;
  t.after(() => { globalThis.document = document; });
  const pen = new Proxy({}, { get: (_, name) => name === 'canvas' ? undefined : () => ({ data: new Uint8ClampedArray(4) }), set: () => true });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) };
  const map = new THREE.Texture(), normalMap = new THREE.Texture(), detail = new THREE.Texture();
  const all = { ...hospitalMaterials({ map, normalMap }), ...Object.fromEntries(Object.entries(gaTowerMaterials({ map, normalMap })).map(([key, each]) => ['tower ' + key, each])), ...Object.fromEntries(Object.entries(terminalMaterials({ concrete: map, detail })).map(([key, each]) => ['terminal ' + key, each])) };
  assert.equal(Object.keys(all).length, 9 + 9 + 17);
  for (const [name, material] of Object.entries(all)) {
    const stages = stagesOf(material);
    assert.equal(stages?.kind, 'landmark', name);
    stages.refresh(1);
    const picture = stages.pick(2, 0, false);
    assert.match(picture.name, /^Impostor landmark/, name);
    for (const [level, most] of [[1, 2], [2, 1]]) {
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      stages.pick(level, 0, false).onBeforeCompile(shader, {});
      const own = shader.fragmentShader.slice(shader.fragmentShader.indexOf('void main()')), reads = own.match(/texture2D\(|#include <map_fragment>/g)?.length ?? 0;
      assert.ok(reads <= most, `${name} ${level}: ${reads}`);
      assert.doesNotMatch(shader.fragmentShader, /#include <(normalmap|roughnessmap)/, name);
      for (const [, uniform] of own.matchAll(/\b(farPaint|wallDetail)\b/g)) assert.ok(shader.uniforms[uniform], `${name}: ${uniform}`);
    }
  }
  // 글자만 남기는 간판은 먼 단계에서도 바탕을 버린다.
  assert.ok(all['tower shopName'].alphaTest > 0);
});
