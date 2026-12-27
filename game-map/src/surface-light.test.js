import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

const before = { ...THREE.ShaderChunk };
const { plainSky, plainSun, skipDarkLamps } = await import('./world-real/surface-light.js');

test('꺼진 점조명은 모든 기기에서 표면의 빛 계산을 건너뛴다', () => {
  const now = THREE.ShaderChunk.lights_fragment_begin, points = now.slice(now.indexOf('NUM_POINT_LIGHTS > 0 ) && defined'), now.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined'));
  assert.match(points, /if \( directLight\.visible \) RE_Direct\(/);
  assert.equal(now.split('if ( directLight.visible ) ').length, 2, '햇빛과 다른 조명은 그대로 계산한다');
  // 꺼진 점조명은 거리와 감쇠를 셈하기 앞서 건너뛴다. 탐색에서는 점조명 다섯이 모두 꺼져 있다.
  const gate = /if \( pointLight\.color != vec3\( 0\.0 \) \) \{\s*(getPointLightInfo\([\s\S]*?RE_Direct\([^;]*;)\s*\}/;
  assert.match(points, gate);
  const bare = text => text.replace(/\s+/g, ' ');
  assert.equal(bare(now.replace(gate, '$1').replace('if ( directLight.visible ) ', '')), bare(before.lights_fragment_begin));
});

test('데스크톱은 표면의 반짝임과 하늘 반사를 원래 식으로 계산한다', () => {
  assert.equal(THREE.ShaderChunk.lights_physical_pars_fragment, before.lights_physical_pars_fragment);
  assert.equal(THREE.ShaderChunk.lights_fragment_maps, before.lights_fragment_maps);
});

test('터치 기기의 가벼운 식은 거친 비금속 면에만 쓴다', () => {
  const open = text => text.split('{').length - text.split('}').length;
  for (const [text, original] of [[plainSun(before.lights_physical_pars_fragment), before.lights_physical_pars_fragment], [plainSky(before.lights_fragment_maps), before.lights_fragment_maps]]) {
    assert.equal(open(text), open(original));
    assert.equal(text.split('material.roughness > 0.45 && material.metalness < 0.1').length, 2);
  }
  assert.throws(() => plainSun(''), /찾지 못했습니다/);
  assert.throws(() => skipDarkLamps(''), /점조명/);
});

test('그림의 빈 곳을 오려 내는 표면은 셰이더의 맨 끝에서만 버린다', async () => {
  const { cutLast, markCut } = await import('./world-real/cut-away.js');
  const chunk = THREE.ShaderChunk.alphatest_fragment, surface = chunk.replace(/#ifdef STANDARD([\s\S]*?)#else[\s\S]*?#endif/g, '$1');
  assert.doesNotMatch(surface, /discard/);
  assert.equal(surface.split('cutAway = true; return;').length, 3);
  // 그림자는 이 재질을 쓰지 않으므로 전처럼 바로 버린다.
  assert.equal(chunk.replace(/#ifdef STANDARD[\s\S]*?#else([\s\S]*?)#endif/g, '$1').split('discard;').length, 3);
  for (const name of ['standard', 'physical']) {
    const text = THREE.ShaderLib[name].fragmentShader;
    assert.match(text, /void main\(\) \{ drawSurface\(\); if \( cutAway \) discard; \}\s*#endif\s*$/);
    assert.ok(text.indexOf('void main() {') < text.indexOf('#undef main'), '다른 처리가 덧붙는 곳은 원래의 본문이다');
  }
  assert.throws(() => markCut(''), /찾지 못했습니다/);
  assert.match(cutLast('본문'), /본문/);
});
