// 정본: [서울 건물의 벽과 창](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLibrary } from './world-real/factory/index.js';
import { classes, landmark } from './world-real/factory/models/landmark.js';
import { partsMaterial, unlitGlass } from './world-real/parts.js';

/** 셰이더가 창의 불빛으로 더하는 값. 재질이 만든 식을 그대로 계산한다. */
function shown(name) {
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <emissivemap_fragment>' };
  partsMaterial(name, undefined, [0, -1000, 0]).onBeforeCompile(shader);
  const [, line] = shader.fragmentShader.match(/partDusk \+ (.+?) \* vec3\(1\., \.70, \.36\) \* partDusk;/);
  const glow = new Function('z', 'partUnlit', 'step', 'max', 'return ' + line.replaceAll('partFinish.z', 'z'));
  return z => glow(z, shader.uniforms.partUnlit.value, (edge, x) => x < edge ? 0 : 1, Math.max);
}

test('전용 모형의 꺼진 유리는 밤에 빛을 내지 않고 켜진 창은 적힌 값 그대로 빛난다', () => {
  const lib = buildLibrary({ size: 16 }), ring = [[-30, -20], [30, -20], [30, 20], [-30, 20], [-30, -20]], values = new Set(), glow = shown('Building parts');
  for (const type of Object.keys(classes)) for (const window of [undefined, 'pair', 'curtain', 'grid', 'ribbon']) for (const floors of [3, 14]) {
    const { parts } = landmark(lib, { args: { type, name: '시험', facing: 180, seed: 5, skin: { finish: 'stone', wall: '#a7a59f', trim: '#8b8983', frame: '#33393b', window } }, building: { ring, height: floors * 3.6, floors } }), { array, itemSize } = parts.attributes.finish;
    for (let i = 2; i < array.length; i += itemSize) if (array[i] < 0) values.add(Math.round(array[i] * -1000) / 1000);
  }
  const unlit = [...values].filter(value => value < unlitGlass), lit = [...values].filter(value => value >= unlitGlass);
  assert.deepEqual(unlit, [.12]); assert.ok(lit.length && Math.min(...lit) >= .186, `가장 어두운 켜진 창 ${Math.min(...lit)}`);
  // 두 도서관·역 모형의 꺼진 유리는 0.15다.
  for (const value of [...unlit, .15]) assert.equal(glow(-value), 0);
  for (const value of lit) assert.equal(glow(-value), value);
  assert.equal(glow(0), 0); assert.equal(glow(.9), 0);
});

test('전용 모형이 아닌 부품은 약한 불빛도 적힌 값 그대로 빛난다', () => {
  const glow = shown('Seoul civic buildings'); for (const value of [.09, .12, .5, 1.2]) assert.equal(glow(-value), value); assert.equal(glow(0), 0);
});
