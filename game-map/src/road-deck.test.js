// 정본: [다리와 철길의 세 단계](../../design/RENDERING-STRATEGY-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { farAsphalt } from './world-real/far-spans.js';
import { roadDeck } from './world-real/materials.js';
import { readFileSync } from 'node:fs';

const detail = new THREE.Texture();
const surface = () => new THREE.MeshStandardMaterial({ map: detail, color: '#4b4c4d', roughness: .9 });

test('가까운 상판은 아스팔트 글로 칠하고, 콘크리트 사진을 읽는 길이 없다', () => {
  const material = roadDeck(surface(), detail, 'bridge');
  const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>\n#include <dithering_fragment>', vertexShader: '#include <common>\n#include <project_vertex>' };
  material.onBeforeCompile(shader, {});
  assert.match(shader.fragmentShader, /asphaltColor\(deckDetail/);
  assert.doesNotMatch(shader.fragmentShader, /#include <map_fragment>/);
  assert.ok(material.customProgramCacheKey().startsWith('road-deck'), material.customProgramCacheKey());
  assert.equal(material.map, detail);
  assert.equal(material.normalMap, null);
  assert.equal(material.roughnessMap, null);
  // 상판 재질을 만드는 줄에 콘크리트 그림을 펼치지 않는다.
  const source = readFileSync(new URL('world-real/materials.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source.match(/const asphalt = kind => .*/)[0], /\.\.\.concrete/);
});

test('가까운 상판과 LOD의 바탕색과 곱이 같다', () => {
  const near = readFileSync(new URL('world-real/street-surface.js', import.meta.url), 'utf8') + readFileSync(new URL('world-real/materials.js', import.meta.url), 'utf8');
  const far = farAsphalt.toString() + readFileSync(new URL('world-real/far-spans.js', import.meta.url), 'utf8');
  for (const part of ['vec3(.071', 'vec3(1., .95, .90)']) {
    assert.ok(near.replaceAll(' ', '').includes(part.replaceAll(' ', '')), 'near ' + part);
    assert.ok(far.replaceAll(' ', '').includes(part.replaceAll(' ', '')), 'far ' + part);
  }
});
