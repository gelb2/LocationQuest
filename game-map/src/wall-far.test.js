// 정본: design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { partsMaterial } from './world-real/parts.js';
import { staged, stagesOf } from './world-real/stage-paint.js';
import { towerStandIn } from './world-real/street-buildings/namsan-tower.js';
import { synthesizeGrime } from './world-real/factory/texture-synth.js';
import { farColour, grimeMean } from './world-real/wall-far.js';

test('멀리서 곱하는 때의 평균은 가까운 벽이 읽는 때 그림의 평균과 같다', () => {
  const size = 256, picture = synthesizeGrime(size), found = { broad: 0, streak: 0, fine: 0, dust: 0 }, all = size * size;
  const smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < picture.length; i += 4) {
    const [broad, streak, fine, dust] = picture.subarray(i, i + 4).map(Number);
    found.broad += smooth(.35, .85, broad / 255) / all; found.streak += streak / 255 / all; found.fine += fine / 255 / all; found.dust += dust / 255 / all;
  }
  for (const [name, mean] of Object.entries(grimeMean)) assert.ok(Math.abs(found[name] - mean) < .01, `${name} ${found[name].toFixed(3)} ${mean}`);
});

test('밤 조명을 받는 남산타워와 요철이 있는 성벽은 세 단계의 셰이더가 모두 선언한 값만 쓴다', () => {
  const detail = new THREE.Texture(), tower = towerStandIn(detail).material, stone = staged(new THREE.MeshStandardMaterial({ bumpMap: new THREE.Texture() }), 'landmark', farColour());
  for (const [source, needs] of [[tower, [/\bpartFinish\b/, /\bvPart\b/, /\bshaftLight\b/]], [stone, []]]) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    for (const own of [source, ...stagesOf(source).all()]) {
      const shader = { uniforms: {}, vertexShader, fragmentShader, defines: {} };
      own.onBeforeCompile(shader, {});
      for (const name of needs) if (name.test(shader.vertexShader)) assert.match(shader.vertexShader, new RegExp('(?:varying|attribute) [^;]*' + name.source), own.name + ' ' + name);
      if (source !== stone) assert.match(shader.vertexShader, /(?:partFinish|vPart)\.z \+= shaftLight \* towerNight;/, '멀어져도 밤 조명을 받는다');
      // 요철의 함수를 넣지 않는 셰이더는 요철을 쓰지 않는다고 적어야 한다.
      if (!shader.fragmentShader.includes('#include <bumpmap_pars_fragment>')) assert.match(shader.fragmentShader, /#undef USE_BUMPMAP/);
    }
  }
  assert.notEqual(tower.customProgramCacheKey(), partsMaterial('Building parts', detail, [0, 0, 0]).customProgramCacheKey(), '다른 전용 모형의 셰이더를 받지 않는다');
});
